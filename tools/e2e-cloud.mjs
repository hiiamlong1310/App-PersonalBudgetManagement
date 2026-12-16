// E2E cho tài khoản email + mật khẩu (Supabase giả lập). Cần: serve-out (4173) + `node tools/mock-supabase.mjs` (8788). Khởi động lại mock trước mỗi lần chạy.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = 'http://localhost:8788';
const Q = '?today=2026-12-14';
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const admin = async (p) => (await fetch(`${API}/__admin/${p}`, { method: p.startsWith('ttl') || p === 'reset' ? 'POST' : 'GET' }));
const otp = async (email) => (await (await admin(`otp?email=${encodeURIComponent(email)}`)).json())?.code;
const fileOf = async (email, path) => (await admin(`file?email=${encodeURIComponent(email)}&path=${encodeURIComponent(path)}`)).text();
const paths = async (email) => (await admin(`paths?email=${encodeURIComponent(email)}`)).json();
const noBom = (s) => s.replace(/^﻿/, '');

const ageSession = (pg, ms) => pg.evaluate((ms) => new Promise((res, rej) => {
  const r = indexedDB.open('keyval-store');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const db = r.result, tx = db.transaction('keyval', 'readwrite'), st = tx.objectStore('keyval');
    const g = st.get('fin.session.v1');
    g.onsuccess = () => { const v = g.result; if (v) { v.at -= ms; st.put(v, 'fin.session.v1'); } };
    tx.oncomplete = () => { db.close(); res(true); };
    tx.onerror = () => rej(tx.error);
  };
}), ms);

await admin('reset');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const mk = async (w = 390, h = 844) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
  await ctx.addInitScript(([url]) => { window.__noTour = true; window.__veilMs = 0; try { localStorage.setItem('dev.cloud', JSON.stringify({ url, key: 'anon' })); } catch {} }, [API]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails++; });
  return { ctx, page };
};
const { ctx, page } = await mk();
process.on('uncaughtException', async (e) => {
  try { await page.screenshot({ path: 'shots/e2e-cloud-fail.png' }); console.log('DIAG url', page.url()); console.log('DIAG body', (await page.locator('body').innerText()).slice(0, 400).replace(/\n+/g, ' | ')); } catch (x) { console.log('DIAG fail', x.message); }
  console.error(e.message); process.exit(1);
});
const body = () => page.locator('body').innerText();
const alertText = async () => { await page.waitForSelector('p[role=alert]'); return page.locator('p[role=alert]').first().innerText(); };
const tab = (n) => page.getByRole('tab', { name: n, exact: true });
const hasScrollX = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

// 1. Màn hình đầu: đăng nhập / tạo tài khoản, chưa lộ dữ liệu
await page.goto(`${BASE}/${Q}`);
await page.waitForSelector('[role=tab]');
ok(await tab('Đăng nhập').getAttribute('aria-selected') === 'true' && await tab('Tạo tài khoản').count() === 1, 'Màn hình đầu có 2 tab Đăng nhập / Tạo tài khoản');
ok(!(await body()).includes('Còn được chi hôm nay'), 'Chưa đăng nhập: không thấy dữ liệu');
ok(await page.getByLabel('Email').count() === 1 && await page.getByLabel('Mật khẩu', { exact: true }).count() === 1, 'Form đăng nhập: email + mật khẩu');

// 2. Đăng nhập sai
await page.getByLabel('Email').fill('a@x.vn');
await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
ok(/không đúng/.test(await alertText()), 'Tài khoản chưa tồn tại: báo sai email/mật khẩu');
// nút hiện/ẩn mật khẩu
ok(await page.getByLabel('Mật khẩu', { exact: true }).getAttribute('type') === 'password', 'Mật khẩu mặc định bị ẩn');
await page.getByRole('button', { name: 'Hiện mật khẩu' }).click();
ok(await page.getByLabel('Mật khẩu', { exact: true }).getAttribute('type') === 'text', 'Bấm mắt: hiện mật khẩu');

// 3. Tạo tài khoản: kiểm tra từng lỗi
await tab('Tạo tài khoản').click();
await page.getByLabel('Email').fill('a@x.vn');
await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
await page.getByLabel('Nhập lại mật khẩu').fill('khac-hoan-toan');
await page.getByLabel('Mã mời').fill('SAI');
await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
ok(/chưa giống/.test(await alertText()), 'Hai mật khẩu khác nhau bị chặn');
await page.getByLabel('Nhập lại mật khẩu').fill('matkhau123');
await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
await page.waitForFunction(() => /Mã mời không đúng/.test(document.body.innerText));
ok((await (await admin('sent')).json()).length === 0, 'Mã mời sai: bị từ chối, không gửi email');
ok(!(await hasScrollX(page)), '390px: tab Tạo tài khoản không cuộn ngang');
await page.getByLabel('Mã mời').fill('MA-MOI');
await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
await page.waitForSelector('text=Nhập mã từ email');
ok((await body()).includes('a@x.vn'), 'Đã gửi mã: hiện email nhận mã');
ok(await page.getByRole('button', { name: /Gửi lại mã sau/ }).isDisabled(), 'Gửi lại mã bị khoá 60 giây');
await page.getByLabel('Mã xác nhận').fill('000000');
await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
ok(/hết hạn|không đúng/.test(await alertText()), 'Mã sai bị từ chối');
await page.getByLabel('Mã xác nhận').fill(await otp('a@x.vn'));
await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
await page.waitForSelector('text=Đặt PIN cho thiết bị này');
ok(true, 'Mã đúng: sang bước đặt PIN');

// 4. Đặt PIN
await page.getByLabel('PIN mới (≥ 4 ký tự)').fill('1234');
await page.getByLabel('Nhập lại PIN').fill('9999');
await page.getByRole('button', { name: 'Vào app', exact: true }).click();
ok(/PIN chưa giống/.test(await alertText()), 'Hai PIN khác nhau bị chặn');
await page.getByLabel('Nhập lại PIN').fill('1234');
await page.getByRole('button', { name: 'Vào app', exact: true }).click();
await page.waitForSelector('text=Bắt đầu sổ mới');
ok(true, 'Tài khoản mới chưa có dữ liệu: hiện bước Bắt đầu');
ok(!(await body()).includes('Còn được chi hôm nay'), 'Bước Bắt đầu chưa lộ trang chính');

// 5. Tạo sổ mới
await page.getByLabel('Số dư hiện có (không bắt buộc)').fill('1500000');
await page.getByRole('button', { name: 'Tạo sổ mới', exact: true }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
const ps = await paths('a@x.vn');
ok(ps.includes('settings.json') && ps.includes('categories.csv'), 'Sổ mới: đã ghi settings.json + categories.csv lên máy chủ');
ok(JSON.parse(noBom(await fileOf('a@x.vn', 'settings.json'))).opening_balance === 1500000, 'Số dư đầu kỳ ghi đúng 1.500.000');

// 6. Nhập 1 khoản chi → lên máy chủ
const waitSynced = async (ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const txt = await page.locator('[data-sync]:visible').first().innerText();
    if (!/Chưa đồng bộ|Offline|Đang đồng bộ/.test(txt)) return true;
    await page.waitForTimeout(150);
  }
  return false;
};
const addTx = async (amount, cat, note) => {
  await page.locator('nav button[aria-label="Nhập nhanh"]').click();
  await page.getByLabel('Số tiền', { exact: true }).fill(amount);
  await page.getByRole('button', { name: cat, exact: true }).click();
  if (note) {
    await page.getByLabel('Ghi chú', { exact: true }).fill(note);
    const done = page.locator('[data-note-done]');
    if (await done.isVisible()) await done.click();
  }
  await page.getByRole('button', { name: 'Nhập khoản chi', exact: true }).click();
};
await addTx('50000', 'Ăn uống', 'phở cloud');
ok(await waitSynced(), 'Nhập khoản chi: đồng bộ xong');
ok((await fileOf('a@x.vn', 'transactions/2026-11.csv')).includes('phở cloud'), 'Khoản chi nằm trong tài khoản trên máy chủ');

// 7. Tải lại: ≤10 phút vào thẳng; >10 phút hỏi PIN (hiện email)
await page.goto(`${BASE}/${Q}`);
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(await page.locator('input[type=password]').count() === 0, 'Tải lại trong 10 phút: vào thẳng, không hỏi PIN');
await page.goto(`${BASE}/icon-192.png`);
await ageSession(page, 11 * 60_000);
await page.goto(`${BASE}/${Q}`);
await page.waitForSelector('text=Nhập PIN để mở');
ok((await body()).includes('Tài khoản: a@x.vn'), 'Màn hình PIN hiện email tài khoản');
ok(!(await body()).includes('Còn được chi hôm nay'), 'Quá 10 phút: chưa lộ dữ liệu');
await page.getByLabel(/Nhập PIN/).fill('0000');
await page.getByRole('button', { name: 'Mở', exact: true }).click();
await page.waitForSelector('text=Sai PIN');
ok(true, 'Sai PIN bị từ chối');
await page.getByLabel(/Nhập PIN/).fill('1234');
await page.getByRole('button', { name: 'Mở', exact: true }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Đúng PIN: mở lại app');

// 8. Token hết hạn → tự làm mới, vẫn lưu được
await admin('ttl?sec=30');
await page.goto(`${BASE}/icon-192.png`);
await page.goto(`${BASE}/${Q}`);
await page.waitForSelector('h1:has-text("Hôm nay")');
await page.waitForTimeout(500);
await addTx('20000', 'Ăn uống', 'sau khi refresh');
ok(await waitSynced(), 'Token sắp hết hạn: tự làm mới và đồng bộ');
ok((await fileOf('a@x.vn', 'transactions/2026-11.csv')).includes('sau khi refresh'), 'Khoản sau khi làm mới token đã lên máy chủ');
await page.goto(`${BASE}/icon-192.png`);
await ageSession(page, 11 * 60_000);
await page.goto(`${BASE}/${Q}`);
await page.waitForSelector('text=Nhập PIN để mở');
await page.getByLabel(/Nhập PIN/).fill('1234');
await page.getByRole('button', { name: 'Mở', exact: true }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Phiên đã làm mới được lưu lại: mở bằng PIN vẫn vào được');
await admin('ttl?sec=3600');

// 9. Cài đặt: tài khoản, đổi mật khẩu, tải .zip
await page.goto(`${BASE}/cai-dat/${Q}`);
await page.waitForSelector('h1:has-text("Cài đặt"), main');
await page.waitForSelector('[data-change-pw]');
ok((await body()).includes('a@x.vn') && !(await body()).includes('Kết nối GitHub'), 'Cài đặt: thẻ Tài khoản hiện email (không còn thẻ GitHub)');
await page.locator('[data-conn-toggle]').click(); // chi tiết tài khoản mặc định ẩn
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
await page.getByLabel('Mật khẩu mới').fill('ngan');
await page.getByRole('button', { name: 'Lưu mật khẩu', exact: true }).click();
ok(/ít nhất 8/.test(await alertText()), 'Đổi mật khẩu: quá ngắn bị chặn');
await page.getByLabel('Mật khẩu mới').fill('matkhau-moi-456');
await page.getByLabel('Nhập lại mật khẩu').fill('matkhau-moi-456');
await page.getByRole('button', { name: 'Lưu mật khẩu', exact: true }).click();
await page.waitForSelector('text=Đã đổi mật khẩu.');
ok(true, 'Đổi mật khẩu thành công');
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sao lưu', exact: true }).click()]);
const zipPath = 'shots/_cloud-backup.zip';
await dl.saveAs(zipPath);
ok(fs.statSync(zipPath).size > 200, 'Tải được bản sao lưu .zip');

// 10. Đăng xuất → đăng nhập bằng mật khẩu MỚI → dữ liệu còn nguyên (không hỏi Bắt đầu)
page.once('dialog', (d) => d.accept());
await page.getByRole('button', { name: 'Đăng xuất', exact: true }).first().click();
await page.waitForSelector('[role=tab]');
await page.getByLabel('Email').fill('a@x.vn');
await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
ok(/không đúng/.test(await alertText()), 'Mật khẩu cũ không còn dùng được');
await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau-moi-456');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
await page.waitForSelector('text=Đặt PIN cho thiết bị này');
await page.getByLabel('PIN mới (≥ 4 ký tự)').fill('4321');
await page.getByLabel('Nhập lại PIN').fill('4321');
await page.getByRole('button', { name: 'Vào app', exact: true }).click();
await page.waitForSelector('[data-change-pw]'); // vẫn ở trang Cài đặt nơi vừa đăng xuất
ok(!(await body()).includes('Bắt đầu sổ mới'), 'Đăng nhập lại: vào thẳng dữ liệu cũ');
await page.goto(`${BASE}/nhat-ky/${Q}`);
await page.waitForSelector('text=phở cloud');
ok(true, 'Dữ liệu cũ (phở cloud) còn nguyên sau khi đăng nhập lại');

// 11. Quên mật khẩu
page.once('dialog', (d) => d.accept());
await page.goto(`${BASE}/cai-dat/${Q}`);
await page.waitForSelector('[data-change-pw]');
await page.getByRole('button', { name: 'Đăng xuất', exact: true }).first().click();
await page.waitForSelector('[role=tab]');
await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
await page.getByLabel('Email').fill('a@x.vn');
await page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
await page.waitForSelector('text=Nhập mã từ email');
await page.getByLabel('Mã xác nhận').fill(await otp('a@x.vn'));
await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
await page.waitForSelector('text=Đặt mật khẩu mới');
await page.getByLabel('Mật khẩu mới').fill('quen-roi-789');
await page.getByLabel('Nhập lại mật khẩu').fill('quen-roi-789');
await page.getByRole('button', { name: 'Lưu mật khẩu', exact: true }).click();
await page.waitForSelector('text=Đặt PIN cho thiết bị này');
await page.getByLabel('PIN mới (≥ 4 ký tự)').fill('1111');
await page.getByLabel('Nhập lại PIN').fill('1111');
await page.getByRole('button', { name: 'Vào app', exact: true }).click();
await page.waitForSelector('[data-change-pw]');
ok(true, 'Quên mật khẩu: nhận mã → đặt mật khẩu mới → vào app');
// email lạ cũng chạy được (không lộ email có tồn tại hay không) nhưng không có mã nào được gửi
const sentBefore = (await (await admin('sent')).json()).length;
const ghost = await mk();
await ghost.page.goto(`${BASE}/${Q}`);
await ghost.page.waitForSelector('[role=tab]');
await ghost.page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
await ghost.page.getByLabel('Email').fill('khong-co@x.vn');
await ghost.page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
await ghost.page.waitForSelector('text=Nhập mã từ email');
ok((await (await admin('sent')).json()).length === sentBefore, 'Email chưa đăng ký: giao diện giống nhau nhưng không gửi mã');
await ghost.ctx.close();

// 12. Người thứ hai: dữ liệu tách riêng + khôi phục từ .zip của người thứ nhất
const B = await mk();
await B.page.goto(`${BASE}/${Q}`);
await B.page.waitForSelector('[role=tab]');
await B.page.getByRole('tab', { name: 'Tạo tài khoản', exact: true }).click();
await B.page.getByLabel('Email').fill('b@x.vn');
await B.page.getByLabel('Mật khẩu', { exact: true }).fill('banbe-12345');
await B.page.getByLabel('Nhập lại mật khẩu').fill('banbe-12345');
await B.page.getByLabel('Mã mời').fill('MA-MOI');
await B.page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).last().click();
await B.page.waitForSelector('text=Nhập mã từ email');
await B.page.getByLabel('Mã xác nhận').fill(await otp('b@x.vn'));
await B.page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
await B.page.getByLabel('PIN mới (≥ 4 ký tự)').fill('2222');
await B.page.getByLabel('Nhập lại PIN').fill('2222');
await B.page.getByRole('button', { name: 'Vào app', exact: true }).click();
await B.page.waitForSelector('text=Bắt đầu sổ mới');
ok(!(await B.page.locator('body').innerText()).includes('phở cloud') && (await paths('b@x.vn')).length === 0, 'Người thứ hai: không thấy dữ liệu của người thứ nhất');
await B.page.locator('[data-restore] input[type=file]').setInputFiles('shots/_cloud-backup.zip');
await B.page.waitForSelector('[data-restore-preview]');
ok(/giao dịch/.test(await B.page.locator('[data-restore-preview]').innerText()), 'Chọn .zip: xem trước số file + giao dịch');
await B.page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
await B.page.waitForSelector('h1:has-text("Hôm nay")');
const pa = await paths('a@x.vn'), pb = await paths('b@x.vn');
ok(JSON.stringify(pa) === JSON.stringify(pb) && pa.length >= 2, 'Khôi phục: người thứ hai có đủ các file như bản sao lưu');
let same = true;
for (const p of pa) if (noBom(await fileOf('a@x.vn', p)) !== noBom(await fileOf('b@x.vn', p))) same = false;
ok(same, 'Khôi phục: từng file giống hệt bản gốc');
await B.page.goto(`${BASE}/nhat-ky/${Q}`);
await B.page.waitForSelector('text=phở cloud');
ok(true, 'Người thứ hai thấy giao dịch đã khôi phục');
// Khôi phục trong Cài đặt: thay toàn bộ (có hỏi lại)
await B.page.goto(`${BASE}/cai-dat/${Q}`);
await B.page.waitForSelector('[data-restore]');
await B.page.locator('[data-restore] input[type=file]').setInputFiles('shots/_cloud-backup.zip');
await B.page.waitForSelector('[data-restore-preview]');
ok((await B.page.locator('[data-restore-preview]').innerText()).includes('sẽ bị thay thế'), 'Khôi phục trong Cài đặt: cảnh báo sẽ thay thế dữ liệu');
let asked = false;
B.page.once('dialog', (d) => { asked = true; void d.accept(); });
await B.page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
await B.page.waitForSelector('text=Đã khôi phục dữ liệu từ bản sao lưu.');
ok(asked, 'Khôi phục trong Cài đặt: có hỏi xác nhận rồi mới thay');
// file rác
await B.page.locator('[data-restore] input[type=file]').setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('không phải zip') });
ok(/Không đọc được file/.test(await B.page.locator('[data-restore] p[role=alert]').innerText()), 'File không phải zip: báo lỗi, không thay dữ liệu');
await B.ctx.close();

// 13. Điện thoại ~330px: các bước đăng nhập không cuộn ngang
for (const w of [330, 320]) {
  const S = await mk(w, 670);
  await S.page.goto(`${BASE}/${Q}`);
  await S.page.waitForSelector('[role=tab]');
  const bad = [];
  if (await hasScrollX(S.page)) bad.push('đăng nhập');
  await S.page.getByRole('tab', { name: 'Tạo tài khoản', exact: true }).click();
  if (await hasScrollX(S.page)) bad.push('tạo tài khoản');
  await S.page.getByRole('tab', { name: 'Đăng nhập', exact: true }).click();
  await S.page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  if (await hasScrollX(S.page)) bad.push('quên mật khẩu');
  await S.page.getByLabel('Email').fill('a@x.vn');
  await S.page.getByRole('button', { name: 'Gửi mã', exact: true }).click();
  await S.page.waitForSelector('text=Nhập mã từ email');
  if (await hasScrollX(S.page)) bad.push('nhập mã');
  await S.page.screenshot({ path: `shots/cloud-${w}.png` });
  ok(bad.length === 0, `${w}px: không cuộn ngang (${bad.join(', ') || 'đạt'})`);
  await S.ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} lỗi` : '\nTẤT CẢ ĐẠT');
process.exit(fails ? 1 : 0);
