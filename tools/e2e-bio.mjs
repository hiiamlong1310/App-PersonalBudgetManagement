// E2E mở khoá bằng sinh trắc học (thiết bị xác thực ảo của Chromium qua CDP). Cần: serve-out (4173) + `node tools/mock-supabase.mjs` (8788).
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = process.env.MOCK_URL ?? 'http://localhost:8788';
const Q = '?today=2026-12-14';
let fails = 0;
const logger = (title) => {
  const lines = [`\n── ${title} ──`];
  return { ok: (c, msg) => { lines.push(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; }, flush: () => console.log(lines.join('\n')) };
};
/** Chạy một kịch bản; lỗi giữa chừng tính là FAIL, không làm hỏng kịch bản khác. */
const scenario = async (title, fn) => {
  const l = logger(title);
  try { await fn(l.ok); } catch (e) { l.ok(false, `Dừng giữa chừng: ${String(e.message).split('\n')[0]} @ ${/e2e-bio\.mjs:\d+/.exec(e.stack)?.[0] ?? '?'}`); }
  l.flush();
};
const admin = (p) => fetch(`${API}/__admin/${p}`, { method: p === 'reset' ? 'POST' : 'GET' });
const otp = async (email) => (await (await admin(`otp?email=${encodeURIComponent(email)}`)).json())?.code;

await admin('reset'); // một lần: các kịch bản dùng email khác nhau nên chạy song song được
const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function session(email, hasPrf) {
  const ctx = await browser.newContext({ viewport: { width: 330, height: 670 } });
  await ctx.addInitScript(([url]) => { window.__noTour = true; window.__veilMs = 0; try { localStorage.setItem('dev.cloud', JSON.stringify({ url, key: 'anon' })); } catch {} }, [API]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails++; });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: hasPrf },
  });
  // đăng ký + đặt PIN 1234 + tạo sổ
  await page.goto(`${BASE}/${Q}`);
  await page.getByRole('tab', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByLabel('Nhập lại mật khẩu').fill('matkhau123');
  await page.getByLabel('Mã mời').fill('MA-MOI');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
  await page.waitForSelector('text=Nhập mã từ email');
  await page.getByLabel('Mã xác nhận').fill(await otp(email));
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await page.waitForSelector('text=Đặt PIN cho thiết bị này');
  await page.getByLabel('PIN mới (≥ 4 ký tự)').fill('1234');
  await page.getByLabel('Nhập lại PIN').fill('1234');
  await page.getByRole('button', { name: 'Vào app', exact: true }).click();
  await page.waitForSelector('text=Bắt đầu sổ mới');
  await page.getByRole('button', { name: 'Tạo sổ mới', exact: true }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
  return { ctx, page, cdp, authenticatorId };
}

const bioMode = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('keyval-store');
  r.onsuccess = () => { const g = r.result.transaction('keyval').objectStore('keyval').get('fin.bio.v1'); g.onsuccess = () => res(g.result ? g.result.mode : null); };
}));

const jobs = [];
for (const [name, hasPrf, expect] of [['PRF', true, 'prf'], ['không PRF (gate)', false, 'gate']]) jobs.push(scenario(`Thiết bị xác thực ${name}`, async (ok) => {
  const { ctx, page, cdp, authenticatorId } = await session(`bio-${expect}@x.vn`, hasPrf);
  await page.goto(`${BASE}/cai-dat/${Q}`);
  const sw = page.getByRole('switch', { name: 'Mở khoá bằng vân tay / khuôn mặt' });
  await sw.waitFor();
  ok(await sw.getAttribute('aria-checked') === 'false', 'Cài đặt: công tắc sinh trắc học đang tắt');
  ok(await bioMode(page) === null, 'Chưa bật: chưa lưu gì');

  await sw.click();
  if (process.env.SHOT && hasPrf) await page.screenshot({ path: 'shots/bio-settings.png' });
  await page.locator('[data-bio-pin]').fill('0000');
  await page.locator('[data-bio-enable]').click();
  await page.waitForSelector('p[role=alert]');
  ok(/Sai PIN/.test(await page.locator('p[role=alert]').innerText()), 'Bật với PIN sai: bị từ chối');
  ok(await bioMode(page) === null, 'PIN sai: không lưu gì');
  await page.locator('[data-bio-pin]').fill('1234');
  await page.locator('[data-bio-enable]').click();
  await page.waitForSelector('p[role=status]');
  ok(/Đã bật/.test(await page.locator('p[role=status]').innerText()), 'Bật với PIN đúng: báo đã bật');
  ok(await sw.getAttribute('aria-checked') === 'true', 'Công tắc chuyển sang bật');
  ok(await bioMode(page) === expect, `Chế độ bảo vệ = ${expect}`);

  // Khoá ngay → màn hình khoá tự hỏi sinh trắc → vào lại app
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-bio-switch]'));
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });
  ok(true, 'Khoá ngay rồi tự mở lại bằng sinh trắc (không nhập PIN)');

  // Tải lại trang khi đang khoá (như tắt/mở app): vẫn mở được
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForSelector('[data-bio-unlock]');
  await page.reload();
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });
  ok(true, 'Tải lại trang khi đang khoá: vẫn mở bằng sinh trắc');
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), '330px: không cuộn ngang');

  // Huỷ một lần rồi bấm nút: phải mở được (lần huỷ là giả lập, lần bấm lại là xác thực thật của thiết bị ảo)
  await page.evaluate(() => {
    const real = navigator.credentials.get.bind(navigator.credentials); let n = 0;
    navigator.credentials.get = (o) => (n++ === 0 ? Promise.reject(new DOMException('cancelled', 'NotAllowedError')) : real(o));
  });
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.getByLabel('Nhập PIN để mở').waitFor();
  await page.locator('[data-bio-unlock]').click();
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });
  ok(true, 'Huỷ rồi bấm lại nút vân tay: mở được');

  // Hộp hỏi đang treo mà bấm lại nút: huỷ yêu cầu cũ, yêu cầu mới mở được
  await page.reload();
  await page.waitForSelector('[data-bio-switch]');
  await page.evaluate(() => {
    const real = navigator.credentials.get.bind(navigator.credentials); let n = 0;
    navigator.credentials.get = (o) => (n++ === 0 ? new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))) : real(o));
  });
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.locator('[data-bio-usepin]').waitFor();
  await page.locator('[data-bio-unlock]').click();
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });
  ok(true, 'Hộp hỏi bị treo, bấm lại nút: mở được');
  await page.reload();
  await page.waitForSelector('[data-bio-switch]');

  // Khoá lần nữa: tự mở lại được
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-bio-switch]'));
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });

  // Tắt → màn hình khoá chỉ còn PIN
  await page.getByRole('switch', { name: 'Mở khoá bằng vân tay / khuôn mặt' }).click();
  ok(await bioMode(page) === null, 'Tắt: xoá bản ghi sinh trắc');
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForSelector('text=Nhập PIN để mở');
  await page.waitForTimeout(500);
  ok(await page.locator('[data-bio-unlock]').count() === 0, 'Đã tắt: màn hình khoá không còn nút sinh trắc');
  await page.getByLabel('Nhập PIN để mở').fill('1234');
  await page.getByRole('button', { name: 'Mở', exact: true }).click();
  await page.waitForSelector('[data-bio-switch]');

  // Bật lại rồi đăng xuất → xoá sạch
  await page.getByRole('switch', { name: 'Mở khoá bằng vân tay / khuôn mặt' }).click();
  await page.locator('[data-bio-pin]').fill('1234');
  await page.locator('[data-bio-enable]').click();
  await page.waitForSelector('p[role=status]');
  // Huỷ xác thực (không nhận diện được) → ở lại màn hình khoá, không báo lỗi đỏ, nhập PIN vẫn được
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForSelector('[data-bio-unlock]');
  await page.waitForTimeout(1500);
  if (process.env.SHOT && hasPrf) await page.screenshot({ path: 'shots/bio-lock.png' });
  ok(await page.locator('[data-bio-unlock]').count() === 1 && await page.locator('p[role=alert]').count() === 0, 'Xác thực thất bại: ở lại màn hình khoá, không báo lỗi đỏ');
  ok(await page.getByLabel('Nhập PIN để mở').isVisible(), 'Sinh trắc thất bại: lúc này mới hiện ô nhập PIN');
  await page.getByLabel('Nhập PIN để mở').fill('1234');
  await page.getByRole('button', { name: 'Mở', exact: true }).click();
  await page.waitForSelector('[data-bio-switch]');
  ok(true, 'Vẫn mở được bằng PIN');

  // Đang chờ vân tay (chưa xong): chưa hiện ô PIN; bấm "hoặc nhập PIN" mới hiện
  await page.evaluate(() => { navigator.credentials.get = () => new Promise(() => {}); });
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForSelector('[data-bio-usepin]');
  ok(await page.getByLabel('Nhập PIN để mở').count() === 0, 'Đang chờ vân tay: chưa hiện ô nhập PIN');
  await page.locator('[data-bio-usepin]').click();
  ok(await page.getByLabel('Nhập PIN để mở').isVisible(), 'Bấm "hoặc nhập PIN": hiện ô nhập PIN');
  await page.getByLabel('Nhập PIN để mở').fill('1234');
  await page.getByRole('button', { name: 'Mở', exact: true }).click();
  await page.waitForSelector('[data-bio-switch]');
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.waitForSelector('[role=tab]');
  ok(await bioMode(page) === null, 'Đăng xuất: xoá cả dữ liệu sinh trắc trên máy');
  await ctx.close();
}));

// Máy từ chối ngay kiểu khoá gắn với máy ('discouraged') → app tự thử kiểu passkey ('required')
jobs.push(scenario('Máy từ chối kiểu khoá thứ nhất', async (ok) => {
  const { ctx, page } = await session('bio-fallback@x.vn', true);
  await page.goto(`${BASE}/cai-dat/${Q}`);
  await page.waitForSelector('[data-bio-switch]');
  await page.evaluate(() => {
    const real = navigator.credentials.create.bind(navigator.credentials); window.__rk = [];
    navigator.credentials.create = (o) => { const rk = o.publicKey.authenticatorSelection.residentKey; window.__rk.push(rk); return rk === 'discouraged' ? Promise.reject(new DOMException('refused', 'NotAllowedError')) : real(o); };
  });
  await page.locator('[data-bio-switch]').click();
  await page.locator('[data-bio-pin]').fill('1234');
  await page.locator('[data-bio-enable]').click();
  await page.waitForSelector('p[role=status]');
  ok((await page.evaluate(() => window.__rk.join())) === 'discouraged,required', 'Thử lần lượt 2 kiểu khoá');
  await page.getByRole('button', { name: 'Khoá ngay' }).click();
  await page.waitForFunction(() => !document.querySelector('[data-bio-switch]'));
  await page.waitForSelector('[data-bio-switch]', { timeout: 15000 });
  ok(true, 'Bật bằng kiểu thứ hai: khoá rồi mở lại được');
  await ctx.close();
}));

// Người dùng tự bấm huỷ (chậm hơn 1 giây, máy có vân tay) → không hỏi lần hai
jobs.push(scenario('Người dùng huỷ lúc bật', async (ok) => {
  const { ctx, page } = await session('bio-cancel@x.vn', true);
  await page.goto(`${BASE}/cai-dat/${Q}`);
  await page.waitForSelector('[data-bio-switch]');
  await page.evaluate(() => { window.__n = 0; navigator.credentials.create = () => { window.__n++; return new Promise((_, rej) => setTimeout(() => rej(new DOMException('user cancelled', 'NotAllowedError')), 1300)); }; });
  await page.locator('[data-bio-switch]').click();
  await page.locator('[data-bio-pin]').fill('1234');
  await page.locator('[data-bio-enable]').click();
  await page.waitForSelector('p[role=alert]');
  ok((await page.evaluate(() => window.__n)) === 1, 'Chỉ hỏi một lần, không làm phiền lần hai');
  ok(/bạn đã huỷ/.test(await page.locator('p[role=alert]').innerText()) && await bioMode(page) === null, 'Báo đã huỷ, không lưu gì');
  await ctx.close();
}));

// Máy không hỗ trợ: (a) trình duyệt không có WebAuthn → báo không hỗ trợ; (b) có WebAuthn nhưng báo "chưa có trình xác thực" và không có thiết bị → vẫn cho thử, lỗi thì báo rõ
for (const [name, initJs, email] of [
  ['(a) không có WebAuthn', 'try { delete window.PublicKeyCredential; } catch {}', 'none-a@x.vn'],
  ['(b) trình duyệt báo chưa có trình xác thực', 'try { PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; navigator.credentials.create = async () => { throw new DOMException("no authenticator", "NotAllowedError"); }; } catch {}', 'none-b@x.vn'],
]) jobs.push(scenario(name, async (ok) => {
  const ctx = await browser.newContext({ viewport: { width: 330, height: 670 } });
  await ctx.addInitScript(([url, js]) => { window.__noTour = true; window.__veilMs = 0; try { localStorage.setItem('dev.cloud', JSON.stringify({ url, key: 'anon' })); } catch {} new Function(js)(); }, [API, initJs]);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/${Q}`);
  await page.getByRole('tab', { name: 'Tạo tài khoản', exact: true }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByLabel('Nhập lại mật khẩu').fill('matkhau123');
  await page.getByLabel('Mã mời').fill('MA-MOI');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
  await page.waitForSelector('text=Nhập mã từ email');
  await page.getByLabel('Mã xác nhận').fill(await otp(email));
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await page.waitForSelector('text=Đặt PIN cho thiết bị này');
  await page.getByLabel('PIN mới (≥ 4 ký tự)').fill('1234');
  await page.getByLabel('Nhập lại PIN').fill('1234');
  await page.getByRole('button', { name: 'Vào app', exact: true }).click();
  await page.getByRole('button', { name: 'Tạo sổ mới', exact: true }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
  await page.goto(`${BASE}/cai-dat/${Q}`);
  const sw = page.getByRole('switch', { name: 'Mở khoá bằng vân tay / khuôn mặt' });
  if (name.startsWith('(a)')) {
    await page.waitForSelector('[data-bio-unsupported]');
    ok(await sw.count() === 0, 'Không có WebAuthn: báo không hỗ trợ, không có công tắc');
    ok(/webauthn=false.*Edg\//.test(await page.locator('[data-bio-diag]').innerText()), 'Thông tin kỹ thuật ghi đúng tên trình duyệt (Edge, không ghi nhầm thành Chrome)');
  } else {
    await sw.waitFor();
    ok(await page.locator('[data-bio-unsupported]').count() === 0, 'Có WebAuthn: vẫn cho thử bật dù trình duyệt báo chưa có trình xác thực');
    await sw.click();
    await page.locator('[data-bio-pin]').fill('1234');
    await page.locator('[data-bio-enable]').click();
    await page.waitForSelector('p[role=alert]');
    const m = await page.locator('p[role=alert]').innerText();
    ok(/Chưa bật được/.test(m) && /platform=false/.test(m) && /1\) NotAllowedError.*2\) NotAllowedError/.test(m), 'Bật không được: hiện lỗi gốc của cả 2 lần thử');
    ok(await bioMode(page) === null, 'Bật lỗi: không lưu gì');
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), '330px: khung báo lỗi không làm trang cuộn ngang');
    if (process.env.SHOT) { await page.locator('p[role=alert]').scrollIntoViewIfNeeded(); await page.waitForTimeout(700); await page.screenshot({ path: 'shots/bio-error.png' }); }
  }
  await ctx.close();
}));

await Promise.all(jobs);

await browser.close();
console.log(fails ? `\n${fails} LỖI` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
