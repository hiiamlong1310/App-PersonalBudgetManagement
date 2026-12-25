// Kiểm thử đầu-cuối trên trình duyệt thật (Edge) + máy chủ giả lập GitHub. Khởi động lại mock trước khi chạy.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = process.env.API ?? 'http://localhost:8787'; // đổi cổng để chạy song song nhiều bộ kiểm thử, mỗi bộ một máy giả lập
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const adminLog = async () => (await fetch(`${API}/__admin/log`)).json();
const fileText = async (p) => (await fetch(`${API}/__admin/file?path=${encodeURIComponent(p)}`)).text();
const put = (path, content) => fetch(`${API}/__admin/put`, { method: 'POST', body: JSON.stringify({ path, content }) });

/** Lùi thời điểm dùng gần nhất của phiên mở khoá (giả lập đã rời app `ms` mili giây). Chạy trên trang cùng origin không phải app. */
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

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { window.__noTour = true; });
await ctx.addInitScript(() => { window.__veilMs = 0; }); // test: bỏ màn hình chờ 1s (có bài kiểm riêng)
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const bad = [];
page.on('response', (r) => { if (r.status() >= 400 || /\.txt/.test(r.url())) bad.push(r.status() + ' ' + r.url().split('/').slice(-2).join('/') + ' sw=' + (r.fromServiceWorker() ? 1 : 0)); });
page.on('requestfailed', (r) => bad.push('FAILED ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
// Khi một bước lỗi: chụp màn hình + in địa chỉ, h1, lỗi JS và các yêu cầu mạng gần nhất để dễ tìm nguyên nhân
process.on('uncaughtException', async (e) => { try { await page.screenshot({ path: 'shots/e2e-fail.png' }); console.log('DIAG bad', JSON.stringify(bad.slice(-14))); console.log('DIAG env', JSON.stringify(await page.evaluate(() => ({ nav: performance.getEntriesByType('navigation')[0]?.type, hist: history.length, sw: !!navigator.serviceWorker?.controller, body: document.body.innerText.slice(0, 120) })))); console.log('DIAG url', page.url(), 'h1', JSON.stringify(await page.locator('h1').allInnerTexts()), 'errs', JSON.stringify(errs)); console.log('DIAG main', (await page.locator('main').innerHTML()).slice(0, 300)); } catch (x) { console.log('DIAG fail', x.message); } console.error(e.message); process.exit(1); });

async function setup() {
  await page.goto(`${BASE}/?today=2026-12-14`);
  ok(!(await page.locator('body').innerText()).includes('Còn được chi hôm nay'), 'Chưa có token: không thấy dữ liệu');
  await page.getByLabel(/Tài khoản GitHub/).fill('me');
  await page.getByLabel(/Fine-grained token/).fill('test-token');
  await page.getByLabel(/PIN mới/).fill('1234');
  await page.getByRole('button', { name: 'Nâng cao' }).click();
  await page.getByLabel(/API URL/).fill(API);
  await page.getByRole('button', { name: 'Kết nối' }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
}
// Điện thoại: gõ ghi chú vào chế độ ghi chú (ẩn nút lưu) → bấm Xong để quay lại form
const fillNote = async (text) => {
  await page.getByLabel('Ghi chú', { exact: true }).fill(text);
  const done = page.locator('[data-note-done]');
  if (await done.isVisible()) await done.click();
};
const addTx = async (amount, cat, note) => {
  await page.locator('nav button[aria-label="Nhập nhanh"]').click();
  await page.getByLabel('Số tiền', { exact: true }).fill(amount);
  await page.getByRole('button', { name: cat, exact: true }).click();
  if (note) await fillNote(note);
  await page.getByRole('button', { name: 'Nhập khoản chi', exact: true }).click();
};
const waitPending = async (n, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const txt = await page.locator('[data-sync]:visible').first().innerText();
    if (n === 0 ? !/Chưa đồng bộ|Offline/.test(txt) : txt.includes(`(${n})`)) return txt;
    await page.waitForTimeout(150);
  }
  return page.locator('[data-sync]:visible').first().innerText();
};

// 1. Kết nối sai token
await page.goto(`${BASE}/?today=2026-12-14`);
await page.getByLabel(/Tài khoản GitHub/).fill('me');
await page.getByLabel(/Fine-grained token/).fill('sai-token');
await page.getByLabel(/PIN mới/).fill('1234');
await page.getByRole('button', { name: 'Nâng cao' }).click();
await page.getByLabel(/API URL/).fill(API);
await page.getByRole('button', { name: 'Kết nối' }).click();
await page.waitForSelector('p[role=alert]');
ok(/Token|không hợp lệ/i.test(await page.locator('p[role=alert]').innerText()), 'Token sai báo lỗi, không vào app');

// 2. Kết nối đúng, thêm giao dịch bằng "35k"
await setup();
const before = (await fileText('transactions/2026-11.csv')).trim().split('\n').length;
await addTx('35k', 'Ăn uống', 'E2E cà phê');
const fxSeen = (dir) => page.locator(`.fx.fx-${dir}`).first().waitFor({ state: 'attached', timeout: 1500 }).then(() => true, () => false);
ok(await fxSeen('out'), 'Chi tiền: hiệu ứng đỏ chạy');
await waitPending(0);
let f = await fileText('transactions/2026-11.csv');
ok(f.includes('E2E cà phê') && f.includes(',35000,'), 'Thêm "35k" → ghi 35000 vào CSV trên GitHub');
ok(f.trim().split('\n').length === before + 1, 'Thêm đúng 1 dòng');

// 2b. Bấm mệnh giá cộng dồn + hoàn tác, và nhập khoản thu
await page.locator('nav button[aria-label="Nhập nhanh"]').click();
for (const k of ['50k', '50k', '20k', '2k']) await page.getByRole('button', { name: `Cộng ${k}`, exact: true }).click();
const amt = page.getByLabel('Số tiền', { exact: true });
ok(await amt.inputValue() === '122,000', `Bấm 50k+50k+20k+2k → "${await amt.inputValue()}"`);
await page.getByRole('button', { name: 'Hoàn tác lần cộng gần nhất' }).click();
ok(await amt.inputValue() === '120,000', `Hoàn tác → "${await amt.inputValue()}"`);
await page.getByRole('button', { name: 'Ăn uống', exact: true }).click();
await fillNote('E2E mệnh giá');
await page.getByRole('button', { name: 'Nhập khoản chi', exact: true }).click();
await page.locator('nav button[aria-label="Nhập nhanh"]').click();
await page.getByRole('button', { name: 'Tiền thu', exact: true }).click();
ok(await page.getByRole('button', { name: 'Ăn uống', exact: true }).count() === 0, 'Tab Tiền thu: chỉ hiện danh mục thu');
await amt.fill('1500000');
ok(await amt.inputValue() === '1,500,000', `Gõ số tự thêm dấu phẩy → "${await amt.inputValue()}"`);
await page.getByRole('button', { name: 'Thu khác', exact: true }).click();
await fillNote('E2E khoản thu');
await page.getByRole('button', { name: 'Nhập khoản thu', exact: true }).click();
ok(await fxSeen('in'), 'Thu tiền: hiệu ứng xanh chạy');
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(/E2E mệnh giá/.test(f) && f.includes(',120000,'), 'Mệnh giá cộng dồn → ghi 120000');
ok(/Thu khác,1500000,E2E khoản thu/.test(f), 'Khoản thu ghi đúng danh mục thu');

// 3. Xung đột: thiết bị khác ghi trước
const cur = await fileText('transactions/2026-11.csv');
await put('transactions/2026-11.csv', cur.replace(/\r?\n$/, '\n') + 'otherdev1,2026-12-14,Khác,1000,từ thiết bị khác,t,t\n');
await addTx('2k', 'Khác', 'E2E xung đột');
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(f.includes('từ thiết bị khác') && f.includes('E2E xung đột'), 'Xung đột 409/422: không mất dòng của thiết bị nào');

// 4. Offline: nhập 3 khoản rồi bật mạng
await ctx.setOffline(true);
await addTx('10k', 'Khác', 'off1'); await addTx('20k', 'Khác', 'off2'); await addTx('30k', 'Khác', 'off3');
const badge = await waitPending(3);
ok(/Chưa đồng bộ \(3\)|Offline/.test(badge), `Offline: huy hiệu "${badge}"`);
await ctx.setOffline(false);
await page.evaluate(() => window.dispatchEvent(new Event('online')));
await waitPending(0, 12000);
f = await fileText('transactions/2026-11.csv');
ok(['off1', 'off2', 'off3'].every((x) => f.includes(x)), 'Bật mạng: 3 khoản tự đẩy lên');

// 5. Tải lại trong 10 phút: vào thẳng. Quá 10 phút: khoá PIN, sai PIN, đúng PIN
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(await page.locator('input[type=password]').count() === 0, 'Tải lại trong vòng 10 phút: vào thẳng, không hỏi PIN');
await page.goto(`${BASE}/icon-192.png`); // rời app
await ageSession(page, 9 * 60_000);
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Quay lại sau 9 phút: vẫn không hỏi PIN');
await page.goto(`${BASE}/icon-192.png`);
await ageSession(page, 11 * 60_000);
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('text=Nhập PIN');
ok(!(await page.locator('body').innerText()).includes('Còn được chi hôm nay'), 'Quay lại sau 11 phút: bị khoá bởi PIN, chưa lộ dữ liệu');
await page.getByLabel(/Nhập PIN/).fill('0000');
await page.getByRole('button', { name: 'Mở', exact: true }).click();
await page.waitForSelector('text=Sai PIN');
ok(true, 'Sai PIN bị từ chối');
await page.getByLabel(/Nhập PIN/).fill('1234');
await page.getByRole('button', { name: 'Mở', exact: true }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Đúng PIN: mở lại app');

// 6. Sửa & xoá giao dịch
await page.locator('a[href="/App-PersonalBudgetManagement/nhat-ky/"]:visible').first().click();
await page.locator('main').getByText('E2E cà phê').first().click();
await page.getByLabel('Số tiền', { exact: true }).fill('50k');
await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(f.includes('E2E cà phê') && f.includes(',50000,'), 'Sửa giao dịch → 50000');
page.once('dialog', (d) => d.accept());
await page.locator('main').getByText('E2E xung đột').first().click();
await page.getByRole('button', { name: 'Xoá', exact: true }).click();
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(!f.includes('E2E xung đột'), 'Xoá giao dịch');

// 7. Đổi tên danh mục = 1 commit
const logBefore = (await adminLog()).filter((l) => l.startsWith('COMMIT')).length;
await page.locator('nav a[aria-label="Cài đặt"]').click();
await page.locator('[data-guide-link]').click();
const name = page.getByLabel('Tên danh mục Khác', { exact: true });
// Điện thoại: danh mục là danh sách gọn, chạm vào dòng để mở ô sửa.
const catRow = page.locator('li:has(input[aria-label="Tên danh mục Khác"]) button[aria-expanded]');
await catRow.click();
ok(await catRow.getAttribute('aria-expanded') === 'true', 'Điện thoại: chạm dòng danh mục → mở ô sửa');
await name.fill('Khác (đã đổi)');
page.once('dialog', (d) => d.accept());
await page.getByRole('button', { name: 'Đổi tên' }).click();
await page.waitForTimeout(2500);
const commits = (await adminLog()).filter((l) => l.startsWith('COMMIT'));
ok(commits.length === logBefore + 1, `Đổi tên danh mục = đúng 1 commit (${commits.at(-1)})`);
f = await fileText('transactions/2026-11.csv');
ok(f.includes('Khác (đã đổi)') && !/,Khác,/.test(f), 'Giao dịch đã đổi tên danh mục');
ok((await fileText('budgets.csv')).includes('Khác (đã đổi)'), 'Ngân sách đã đổi tên danh mục');

// 7b. Giao diện & ngôn ngữ: nút bảng màu ở thanh trên (mọi tab) mở cửa sổ nổi; chọn xong tải lại vẫn giữ
const unlock = async (h1) => {
  await page.waitForSelector('input[type=password]');
  await page.locator('input[type=password]').fill('1234');
  await page.locator('form button[type=submit]').click();
  await page.waitForSelector(`h1:has-text("${h1}")`);
};
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'Mặc định: theme Light');
await page.locator('nav a[aria-label="Hôm nay"]').click();
await page.waitForSelector('h1:has-text("Hôm nay")');
const lookBtn = page.locator('header.sticky button[data-look-btn]');
const lookPanel = page.locator('[data-look-panel]');
const lookBox = await lookBtn.boundingBox();
const bellBox0 = await page.locator('header.sticky button[data-notice-bell]').boundingBox();
ok(await lookBtn.count() === 1 && lookBox && bellBox0 && lookBox.width >= 44 && lookBox.height >= 44 && lookBox.x + lookBox.width <= bellBox0.x + 1 && !/\p{L}/u.test(await lookBtn.innerText()), `Màn hình chính: có nút bảng màu “Giao diện & ngôn ngữ” chỉ có biểu tượng, nằm cạnh chuông (${lookBox && Math.round(lookBox.width)}px)`);
ok(await lookPanel.count() === 0 && await lookBtn.getAttribute('aria-expanded') === 'false', 'Giao diện & ngôn ngữ: mặc định đang ẩn');
await lookBtn.click();
await lookPanel.waitFor();
await page.waitForTimeout(350);
const lbox = await lookPanel.boundingBox();
ok(await page.locator('h1:has-text("Hôm nay")').count() === 1 && lbox && lbox.x >= 0 && lbox.x + lbox.width <= 390 && lbox.y + lbox.height <= 844 && await lookBtn.getAttribute('aria-expanded') === 'true', `Giao diện & ngôn ngữ: bấm nút → cửa sổ nổi trên tab đang xem, nằm gọn trong màn hình (${lbox && Math.round(lbox.width)}×${lbox && Math.round(lbox.height)}px)`);
ok(await lookPanel.getByRole('radio').count() === 6, 'Giao diện & ngôn ngữ: có 2 theme + 4 ngôn ngữ (không còn lựa chọn tên danh mục)');
await lookBtn.click();
await page.waitForTimeout(300);
ok(await lookPanel.count() === 0 && await page.locator('h1:has-text("Hôm nay")').count() === 1, 'Giao diện & ngôn ngữ: bấm nút lần nữa → ẩn, tiếp tục xem tab đang xem');
await lookBtn.click();
await lookPanel.waitFor();
await page.mouse.click(4, 500);
await page.waitForTimeout(300);
ok(await lookPanel.count() === 0, 'Giao diện & ngôn ngữ: chạm ra ngoài cũng ẩn');
await lookBtn.click();
await lookPanel.waitFor();
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
ok(await lookPanel.count() === 0, 'Giao diện & ngôn ngữ: Esc cũng ẩn');
// Cửa sổ Thông báo và Giao diện không mở cùng lúc
await page.locator('header.sticky button[data-notice-bell]').click();
await page.locator('[data-notice-panel]').waitFor();
await lookBtn.click();
await lookPanel.waitFor();
ok(await page.locator('[data-notice-panel]').count() === 0, 'Mở Giao diện & ngôn ngữ → cửa sổ Thông báo tự ẩn');
await page.locator('header.sticky button[data-notice-bell]').click();
await page.locator('[data-notice-panel]').waitFor();
ok(await lookPanel.count() === 0, 'Mở Thông báo → cửa sổ Giao diện & ngôn ngữ tự ẩn');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await lookBtn.click();
await lookPanel.waitFor();
await page.locator('nav a[aria-label="Cài đặt"]').click();
await page.waitForSelector('h1:has-text("Cài đặt")');
ok(await lookPanel.count() === 0, 'Giao diện & ngôn ngữ: chuyển tab → cửa sổ tự ẩn');
ok(!(await page.locator('main').innerText()).includes('Giao diện & ngôn ngữ'), 'Cài đặt: không còn mục Giao diện & ngôn ngữ (đã đưa ra thanh trên)');
await lookBtn.click();
await lookPanel.waitFor();
await lookPanel.getByRole('radio', { name: /Purple/ }).click();
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'purple', 'Chọn Purple: đổi theme ngay');
await lookPanel.locator('[data-lang-group]').getByRole('radio', { name: /English/ }).click();
await page.waitForSelector('h1:has-text("Settings")');
ok(await page.evaluate(() => document.documentElement.lang) === 'en', 'Chọn English: giao diện đổi sang tiếng Anh');
await page.keyboard.press('Escape');
await page.goto(`${BASE}/?today=2026-12-14`);
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'purple', 'Tải lại: vẫn giữ theme Purple (trước khi mở khoá)');
await page.waitForSelector('h1:has-text("Today")');
ok(true, 'Tải lại: vào thẳng, giao diện tiếng Anh');
ok((await page.locator('nav a[aria-label="Report"]').count()) === 1, 'Mở khoá: điều hướng tiếng Anh');
ok(await page.locator('header.sticky button[data-look-btn]').getAttribute('aria-label') === 'Appearance & language', 'Tiếng Anh: nút bảng màu có tên “Appearance & language”');
await page.locator('nav a[aria-label="Settings"]').click();
await lookBtn.click();
await lookPanel.waitFor();
await lookPanel.getByRole('radio', { name: /Light/ }).click();
await lookPanel.locator('[data-lang-group]').getByRole('radio', { name: /Tiếng Việt/ }).click();
await page.waitForSelector('h1:has-text("Cài đặt")');
ok(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.lang].join()) === 'light,vi', 'Đổi lại Light + Tiếng Việt');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
// Tiếng Hàn / tiếng Trung + ngôn ngữ riêng cho tên danh mục
{
  const openLook = async () => { if (!(await lookPanel.count())) { await lookBtn.click(); await lookPanel.waitFor(); } };
  const langRadio = (re) => lookPanel.locator('[data-lang-group]').getByRole('radio', { name: re });
  const main = async () => page.locator('main').innerText();
  const home = async (h1) => { await page.goto(`${BASE}/?today=2026-12-14`); await page.waitForSelector(`h1:has-text("${h1}")`); };
  await openLook();
  ok(await lookPanel.locator('[data-lang-group] [role=radio]').count() === 4, 'Giao diện & ngôn ngữ: có 4 ngôn ngữ (Việt, Anh, Hàn, Trung)');
  ok(await lookPanel.locator('[data-cat-lang]').count() === 0, 'Giao diện & ngôn ngữ: không còn mục chọn ngôn ngữ riêng cho tên danh mục (luôn theo app)');
  await langRadio(/한국어/).click();
  await page.waitForSelector('h1:has-text("설정")');
  ok(await page.evaluate(() => document.documentElement.lang) === 'ko', 'Chọn 한국어: giao diện đổi sang tiếng Hàn (lang=ko)');
  ok((await page.locator('nav a[aria-label="리포트"]').count()) === 1, 'Tiếng Hàn: thanh điều hướng đã dịch');
  await page.locator('nav a[aria-label="오늘"]').click();
  await page.waitForSelector('h1:has-text("오늘")');
  await page.waitForTimeout(500);
  let m = await main();
  ok(m.includes('식비') && !m.includes('Ăn uống'), 'Tiếng Hàn: tên danh mục tự đổi theo (Ăn uống → 식비)');
  await openLook();
  await langRadio(/中文/).click();
  await page.waitForSelector('h1:has-text("今天")');
  ok(await page.evaluate(() => document.documentElement.lang) === 'zh-CN', 'Chọn 中文: giao diện đổi sang tiếng Trung (lang=zh-CN)');
  await page.waitForTimeout(500);
  m = await main();
  ok(m.includes('餐饮') && !m.includes('Ăn uống'), 'Tiếng Trung: tên danh mục tự đổi theo (Ăn uống → 餐饮)');
  await openLook();
  await langRadio(/Tiếng Việt/).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
  await page.keyboard.press('Escape');
  await page.locator('nav a[aria-label="Cài đặt"]').click();
  await page.waitForSelector('h1:has-text("Cài đặt")');
  await page.waitForTimeout(300);
}
// Sửa tên danh mục theo từng ngôn ngữ (Cài đặt): tên mặc định cứng trong code, tên tự sửa lưu ở thiết bị
{
  const card = page.locator('[data-catnames-card]');
  const foldBtn = page.locator('#catnames > h2 > button');
  const openFold = async () => { if ((await foldBtn.getAttribute('aria-expanded')) !== 'true') await foldBtn.click(); await card.waitFor(); await page.waitForTimeout(400); };
  const openLook = async () => { if (!(await lookPanel.count())) { await lookBtn.click(); await lookPanel.waitFor(); } };
  const langRadio = (re) => lookPanel.locator('[data-lang-group]').getByRole('radio', { name: re });
  const main = async () => page.locator('main').innerText();
  ok(await foldBtn.getAttribute('aria-expanded') === 'false' && await card.count() === 0, 'Tên danh mục theo ngôn ngữ: mặc định thu gọn, chưa hiện danh sách');
  await openFold();
  await card.scrollIntoViewIfNeeded();
  ok(await foldBtn.getAttribute('aria-expanded') === 'true' && await card.count() === 1 && await card.getByRole('radio').count() === 4, 'Cài đặt: bấm vào thì xổ ra mục sửa tên danh mục theo 4 ngôn ngữ');
  ok(await card.locator('[data-catname-en="6"]').innerText() === 'EN · Food & drink', 'Tên danh mục (Tiếng Việt): có dòng tiếng Anh “EN · Food & drink” để đối chiếu');
  ok(await card.evaluate((c) => { const g = c.querySelector('[role=radiogroup]').getBoundingClientRect(), u = c.querySelector('ul').getBoundingClientRect(); return Math.abs(g.right - u.right) <= 2; }), 'Tên danh mục: nhóm nút ngôn ngữ nằm sát lề phải');
  ok(await card.locator('[data-catname="6"]').inputValue() === 'Ăn uống', 'Sửa tên danh mục: tab Tiếng Việt hiện tên gốc trong dữ liệu');
  await card.getByRole('radio', { name: 'English' }).click();
  await page.waitForTimeout(700);
  ok(await card.evaluate((c) => { const t = c.querySelector('[data-seg-thumb]'), b = c.querySelector('[aria-checked="true"]'); return !!t && !!b && Math.abs(new DOMMatrix(getComputedStyle(t).transform).m41 - b.offsetLeft) < 1.5 && Math.abs(t.offsetWidth - b.offsetWidth) < 1.5; }), 'Nhóm nút chọn: viên trắng trượt đúng tới nút đang chọn');
  ok(await card.locator('[data-catname-en]').count() === 0, 'Tên danh mục: đang sửa English thì không lặp lại dòng EN');
  ok(await card.locator('[data-catname="6"]').inputValue() === 'Food & drink' && await card.locator('[data-catname-reset]').count() === 0, 'Sửa tên danh mục: English hiện tên mặc định (cứng trong code), chưa có nút đặt lại');
  await card.locator('[data-catname="6"]').fill('Meals');
  await card.locator('[data-catname-save]').click();
  await page.waitForTimeout(500);
  ok(await card.locator('[data-catname="6"]').inputValue() === 'Meals' && await card.locator('[data-catname-reset="6"]').count() === 1, 'Sửa tên danh mục: lưu “Meals”, hiện nút đặt lại');
  await openLook();
  await langRadio(/English/).click();
  await page.waitForTimeout(400);
  await page.locator('nav a[aria-label="Today"]').click();
  await page.waitForSelector('h1:has-text("Today")');
  await page.waitForTimeout(500);
  let m = await main();
  ok(m.includes('Meals') && !m.includes('Food & drink') && !m.includes('Ăn uống'), 'Tên tự sửa được dùng trên giao diện (app English → Meals)');
  await page.goto(`${BASE}/?today=2026-12-14`);
  await page.waitForSelector('h1:has-text("Today")');
  await page.waitForTimeout(500);
  ok((await main()).includes('Meals'), 'Tải lại: tên tự sửa vẫn còn (lưu ở thiết bị)');
  await page.locator('nav a[aria-label="Settings"]').click();
  await page.waitForSelector('h1:has-text("Settings")');
  await openFold();
  ok(await card.getByRole('radio', { name: 'English', checked: true }).count() === 1, 'Sửa tên danh mục: mở lại tự chọn ngôn ngữ đang dùng cho tên danh mục');
  await card.locator('[data-catname-reset="6"]').click();
  await page.waitForTimeout(400);
  ok(await card.locator('[data-catname="6"]').inputValue() === 'Food & drink' && await card.locator('[data-catname-reset]').count() === 0, 'Đặt lại tên mặc định: về “Food & drink”');
  await card.getByRole('radio', { name: '한국어' }).click();
  ok(await card.locator('[data-catname="6"]').inputValue() === '식비', 'Sửa tên danh mục: 한국어 hiện tên mặc định 식비');
  ok(await card.locator('[data-catname-en="6"]').innerText() === 'EN · Food & drink', 'Tên danh mục (한국어): dòng EN dùng tên English hiện hành (đã đặt lại → Food & drink)');
  await card.locator('[data-catname="6"]').fill('밥');
  await card.locator('[data-catname="6"]').press('Enter');
  await page.waitForTimeout(500);
  ok(await card.locator('[data-catname="6"]').inputValue() === '밥' && await page.locator('[data-catname-reset-all]').isEnabled(), 'Sửa tên danh mục: Enter để lưu (밥), nút đặt lại tất cả bật');
  ok(await card.getByRole('radio', { name: 'English' }).click().then(() => card.locator('[data-catname="6"]').inputValue()) === 'Food & drink', 'Tên tự sửa của 한국어 không ảnh hưởng English');
  await card.getByRole('radio', { name: '한국어' }).click();
  await page.locator('[data-catname-reset-all]').click();
  await page.waitForTimeout(400);
  ok(await card.locator('[data-catname="6"]').inputValue() === '식비', 'Đặt lại tất cả: 한국어 về mặc định');
  await openLook();
  await langRadio(/Tiếng Việt/).click();
  await page.waitForSelector('h1:has-text("Cài đặt")');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
}
// Cài đặt: thẻ kết nối nằm cuối, ẩn chi tiết (chỉ Khoá PIN + Đăng xuất); Sao lưu / Nhập dữ liệu gọn; bỏ Số liệu gốc và Tải từng file
{
  const txt = await page.locator('main').innerText();
  ok(!/Số liệu gốc|Tải từng file|Xuất dữ liệu/.test(txt), 'Cài đặt: đã bỏ mục Số liệu gốc, Tải từng file, Xuất dữ liệu');
  const heads = await page.locator('main h2').allInnerTexts();
  ok(/Kết nối GitHub/.test(heads.at(-1)) && heads.some((h) => /Sao lưu \/ Nhập dữ liệu/.test(h)), `Cài đặt: thẻ Kết nối GitHub nằm cuối cùng (${heads.join(' | ')})`);
  const tg = page.locator('[data-conn-toggle]');
  ok(await tg.getAttribute('aria-expanded') === 'false' && await page.locator('[data-conn-toggle] + div[inert]').count() === 1, 'Kết nối GitHub: mặc định ẩn chi tiết (repo, nhánh, token)');
  ok(await page.getByRole('button', { name: 'Khoá ngay' }).isVisible() && await page.getByRole('button', { name: /Đăng xuất/ }).isVisible(), 'Kết nối GitHub: mặc định chỉ thấy nút Khoá PIN và Đăng xuất');
  await tg.click();
  await page.waitForTimeout(500);
  ok(await page.locator('[data-conn-toggle] + div[inert]').count() === 0 && await page.getByText('Repo dữ liệu').isVisible(), 'Kết nối GitHub: bấm “Xem chi tiết” thì hiện repo, nhánh, token');
  await tg.click();
  const bk = page.getByRole('button', { name: 'Sao lưu', exact: true }), im = page.getByRole('button', { name: 'Nhập dữ liệu', exact: true });
  const bb = await bk.boundingBox(), ib = await im.boundingBox(), cb = await page.locator('main section:has(h2:has-text("Sao lưu / Nhập dữ liệu"))').boundingBox();
  ok(bb && ib && ib.x > bb.x && Math.abs(ib.x + ib.width - (cb.x + cb.width)) <= 16 && bb.height >= 40, `Sao lưu / Nhập dữ liệu: hai nút cùng hàng, nút Nhập ở lề phải (${Math.round(bb.width)}px + ${Math.round(ib.width)}px)`);
  const [dl] = await Promise.all([page.waitForEvent('download'), bk.click()]);
  ok(/^finance-data-.*\.zip$/.test(dl.suggestedFilename()), 'Sao lưu: tải được file .zip');
}
await page.getByRole('button', { name: 'Khoá ngay' }).click();
await page.waitForSelector('text=Nhập PIN');
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('text=Nhập PIN');
ok(true, 'Khoá ngay: tải lại vẫn phải nhập PIN');
ok(await page.locator('[role=radiogroup] [role=radio][lang="ko"]').count() === 1 && await page.locator('[role=radiogroup] [role=radio][lang="zh-CN"]').count() === 1, 'Màn hình khoá: chọn được cả Hàn và Trung');
await unlock('Hôm nay');

// 7c. Điện thoại đứng: không trang nào phải cuộn ngang; bảng nhiều cột thành danh sách chạm-để-xem
const PAGES = ['', 'nhat-ky/', 'bao-cao/', 'ngan-sach/', 'huong-dan/', 'cai-dat/'];
const overflow = (pg) => pg.evaluate(() => {
  const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const inner = [...document.querySelectorAll('.tbl-wrap')].filter((e) => e.scrollWidth - e.clientWidth > 1).length;
  return { doc, inner };
});
const checkPages = async (pg, tag) => {
  const bad = [];
  for (const path of PAGES) {
    await pg.goto(`${BASE}/${path}?today=2026-12-14`);
    await pg.waitForSelector('h1');
    await pg.waitForTimeout(400);
    const o = await overflow(pg);
    if (o.doc > 1 || o.inner > 0) bad.push(`${path || '/'} (trang ${o.doc}px, bảng ${o.inner})`);
  }
  ok(bad.length === 0, `${tag}: không trang nào phải cuộn ngang${bad.length ? ' → ' + bad.join(', ') : ''}`);
};
await checkPages(page, 'Điện thoại đứng 390px');
// 7c1. Ngân sách: ô chọn kỳ (mặc định kỳ hiện tại), bảng giống “Chi tiết từng danh mục”, 4 kỳ trước, trung bình, Take Average
await page.goto(`${BASE}/ngan-sach/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Kế hoạch ngân sách")');
const planSel = page.locator('[data-plan-select]');
ok(await planSel.inputValue() === '2026-11', `Ngân sách: ô chọn kỳ mặc định là kỳ của hôm nay (${await planSel.inputValue()})`);
const budgetTxt = await page.locator('main').innerText();
ok(!/Mục tiêu năm|Mục tiêu tiết kiệm|Lộ trình mục tiêu|Chênh lệch so với mục tiêu|Tiết kiệm kế hoạch cộng dồn|Kế hoạch mỗi kỳ|Tổng 12 kỳ/.test(budgetTxt), 'Ngân sách: đã bỏ Mục tiêu năm, lộ trình, tiết kiệm cộng dồn, kế hoạch mỗi kỳ');
const nRows = await page.locator('[data-plan-table] tbody tr[data-row]').count(), nIn = await page.locator('[data-plan-table] tbody input[inputmode=numeric]').count();
ok(nRows >= 20 && nIn > 10, `Ngân sách: một bảng theo kỳ, ô kế hoạch sửa ngay trong bảng (${nRows} dòng, ${nIn} ô nhập)`);
// Dư chuyển sang: kỳ nào cũng nhập được; từ kỳ thứ hai, chưa nhập thì tự tính
{
  const carryRow = page.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: 'chuyển sang' }).first();
  const carryIn = carryRow.locator('input[inputmode=numeric]');
  const was = await carryIn.inputValue();
  const srcRow = page.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: 'Tổng nguồn tiền' }).first().locator('td').nth(1);
  const srcBefore = (await srcRow.innerText()).trim();
  await carryIn.click();
  await page.waitForTimeout(150);
  await page.keyboard.type('12345000'); // chạm vào ô là chọn hết: gõ số mới thay số cũ
  await carryIn.press('Enter');
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === '12,345,000' && (await srcRow.innerText()).trim() !== srcBefore, `Ngân sách: nhập Dư chuyển sang của kỳ đầu tiên (${was} → 12,345,000), Tổng nguồn tiền cập nhật theo`);
  await carryIn.click();
  await page.waitForTimeout(150);
  await page.keyboard.type(was.replace(/,/g, ''));
  await carryIn.press('Enter');
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === was, 'Ngân sách: trả lại số dư chuyển sang ban đầu');
  // Đổi kỳ khi con trỏ còn trong một ô: ô chưa gõ thì không ghi gì, ô đang gõ dở thì lưu vào đúng kỳ cũ
  const pay = page.locator('[data-plan-table] input[data-plan-in]').nth(1);
  const budgetsOf = async () => (await fileText('budgets.csv')).replace(/\r/g, '').trim();
  const pay11 = await pay.inputValue(), file0 = await budgetsOf();
  await pay.click();
  await page.waitForTimeout(150);
  await planSel.selectOption('2026-12');
  await page.waitForTimeout(400);
  const pay12 = await pay.inputValue();
  await pay.click();
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(3500);
  ok(pay12 !== pay11 && await pay.inputValue() === pay12 && await budgetsOf() === file0, `Ngân sách: đổi kỳ khi con trỏ ở ô Lương → không ghi đè số kỳ cũ (${pay11}) sang kỳ mới (${pay12})`);
  await planSel.selectOption('2026-11');
  await page.waitForTimeout(300);
  await pay.click();
  await page.waitForTimeout(150);
  await page.keyboard.type('19000000');
  await planSel.selectOption('2026-12');
  await page.waitForTimeout(400);
  const after12 = await pay.inputValue();
  await planSel.selectOption('2026-11');
  await page.waitForTimeout(400);
  ok(after12 === pay12 && await pay.inputValue() === '19,000,000', 'Ngân sách: đang gõ dở mà đổi kỳ → số vừa gõ lưu vào đúng kỳ cũ, kỳ mới không đổi');
  await pay.click();
  await page.waitForTimeout(150);
  await page.keyboard.type(pay11.replace(/,/g, ''));
  await pay.press('Enter');
  await page.waitForTimeout(500);
  await planSel.selectOption('2026-12');
  await page.waitForTimeout(400);
  const note = page.locator('[data-carry-note]'), srcNum = async () => Number((await srcRow.innerText()).replace(/[^\d]/g, '') || 0);
  const closings = async () => (await fileText('closings.csv')).replace(/\r/g, '').trim().split('\n').slice(1).join(';');
  const src0 = await srcNum();
  ok(await carryIn.inputValue() === '0' && await note.count() === 0, 'Ngân sách: kỳ sau chưa nhập → Dư chuyển sang tự tính (kỳ trước chưa kết thúc = 0)');
  await carryIn.click();
  await page.waitForTimeout(150);
  await page.keyboard.type('4321000');
  await carryIn.press('Enter');
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === '4,321,000' && await srcNum() === src0 + 4321000 && /dự kiến/.test(await note.innerText()), `Ngân sách: kỳ sau nhập được Dư chuyển sang, Tổng nguồn tiền cộng theo (${src0} + 4321000 = ${await srcNum()}), báo là số dự kiến`);
  await page.setViewportSize({ width: 330, height: 670 });
  await page.waitForTimeout(400);
  const nb = await note.boundingBox(), o = await overflow(page), ab = await note.locator('[data-carry-auto]').boundingBox();
  ok(o.doc <= 1 && o.inner === 0 && nb.height <= 70 && ab.height >= 40, `Ngân sách (330px): dòng nhắc số tự nhập gọn (cao ${Math.round(nb.height)}px), nút đủ lớn (${Math.round(ab.height)}px), không tràn ngang`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await note.locator('[data-carry-auto]').click();
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === '0' && await note.count() === 0, 'Ngân sách: “Dùng số tự tính” → Dư chuyển sang về số app tự tính');
  await page.locator('[data-avg-undo] button').click();
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === '4,321,000', 'Ngân sách: Hoàn tác → trả lại số dư chuyển sang tự nhập');
  await page.waitForTimeout(4000);
  ok(/^2026-11,4321000$/.test(await closings()), `Ngân sách: số tự nhập lưu đúng một dòng trong closings.csv (${await closings()})`);
  await page.goto(`${BASE}/ngan-sach/?today=2026-12-26`);
  await page.waitForSelector('[data-plan-table]');
  await page.waitForTimeout(600);
  ok(await planSel.inputValue() === '2026-12' && await carryIn.inputValue() === '4,321,000' && /Sổ kỳ trước còn [\d,]+, lệch [+−][\d,]+/.test(await note.innerText()), `Ngân sách: kỳ trước đã kết thúc → so số tự nhập với sổ (${(await note.innerText()).split('\n')[0]})`);
  const book = (await note.innerText()).match(/còn ([\d,]*\d)/)?.[1];
  await carryIn.click();
  await page.waitForTimeout(150);
  await page.keyboard.press('Delete'); // xoá trống ô = để app tự tính
  await carryIn.press('Enter');
  await page.waitForTimeout(500);
  ok(await carryIn.inputValue() === book && await note.count() === 0, `Ngân sách: xoá trống ô → về đúng số cuối kỳ trước theo sổ (${book})`);
  await page.waitForTimeout(4000);
  ok(await closings() === '', 'Ngân sách: về số tự tính → closings.csv không còn dòng nào');
  // D. Tiết kiệm: chưa nhập thì tự lấy cả phần có thể tiết kiệm; nhập thì phần còn lại chuyển sang cuối kỳ
  const line = (s) => page.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: s }).first();
  const planCellNum = async (s) => { const x = (await line(s).locator('td').nth(1).innerText()).trim(); return x === '–' ? 0 : Number(x.replace(/[^\d]/g, '')) * (/^[-−]/.test(x) ? -1 : 1); };
  const saveIn = page.locator('[data-plan-table] tr[data-row="c15"] input[data-plan-in]'), saveNote = page.locator('[data-save-note]');
  const saveRows = async () => (await fileText('budgets.csv')).split(/\r?\n/).filter((l) => l.includes('Gửi tiết kiệm')).join(';');
  const typeSave = async (s) => { await saveIn.click(); await page.waitForTimeout(150); await (s ? page.keyboard.type(s) : page.keyboard.press('Delete')); await saveIn.press('Enter'); await page.waitForTimeout(500); };
  const can = await planCellNum('Có thể tiết kiệm');
  const auto = await saveIn.inputValue(), autoRest = await planCellNum('Còn lại cuối kỳ');
  ok(Number(auto.replace(/,/g, '')) === Math.max(0, can) && autoRest === Math.min(0, can), `Ngân sách: chưa nhập Gửi tiết kiệm → tự lấy cả phần có thể tiết kiệm (${can}), còn lại ${autoRest}`);
  await typeSave('1000000');
  ok(await saveIn.inputValue() === '1,000,000' && await planCellNum('Còn lại cuối kỳ') === can - 1000000, `Ngân sách: nhập Gửi tiết kiệm 1,000,000 → Còn lại cuối kỳ = ${can} − 1000000 (${await planCellNum('Còn lại cuối kỳ')})`);
  await page.setViewportSize({ width: 330, height: 670 });
  await page.waitForTimeout(400);
  const so = await overflow(page);
  const oneRow = await page.locator('[data-plan-table] td.sticky-col button > span').evaluateAll((es) => es.filter((x) => ['Có thể tiết kiệm', 'Gửi tiết kiệm', 'Còn lại cuối kỳ'].includes(x.textContent.trim())).map((x) => x.getBoundingClientRect().height < 20));
  ok(so.doc <= 1 && so.inner === 0 && oneRow.length === 3 && oneRow.every(Boolean), `Ngân sách (330px): 3 dòng tiết kiệm mỗi tên một hàng, không tràn ngang (${so.doc}/${so.inner}, ${oneRow})`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(3500);
  ok(/^2026-12,Gửi tiết kiệm,1000000$/.test(await saveRows()), `Ngân sách: kế hoạch tiết kiệm lưu đúng một dòng trong budgets.csv (${await saveRows()})`);
  await page.goto(`${BASE}/bao-cao/?today=2026-12-26`);
  await page.waitForSelector('[data-own-card]');
  await page.waitForTimeout(500);
  await page.locator('[data-own-card]').locator('xpath=ancestor::section').getByRole('button', { name: 'Giải thích' }).click();
  await page.waitForSelector('[data-own-steps]');
  ok(/Tiết kiệm còn phải gửi\s*1,000,000/.test(await page.locator('[data-own-steps]').innerText()), 'Báo cáo: tiền tiêu được mỗi ngày đã để riêng 1,000,000 tiết kiệm chưa gửi');
  await page.goto(`${BASE}/ngan-sach/?today=2026-12-26`);
  await page.waitForSelector('[data-plan-table]');
  await page.waitForTimeout(500);
  await typeSave('90000000');
  ok(await saveNote.count() === 1 && /Vượt [\d,]+ so với số có thể tiết kiệm/.test(await saveNote.innerText()) && await planCellNum('Còn lại cuối kỳ') < 0, `Ngân sách: tiết kiệm nhiều hơn khả năng → báo ngay dưới ô (${(await saveNote.innerText()).split('\n')[0]})`);
  await saveNote.locator('[data-save-auto]').click();
  await page.waitForTimeout(500);
  const backAuto = await saveIn.inputValue();
  await page.locator('[data-avg-undo] button').click();
  await page.waitForTimeout(500);
  ok(backAuto === auto && await saveNote.count() === 1 && await saveIn.inputValue() === '90,000,000', 'Ngân sách: “Dùng số tự tính” trả về số tự tính, Hoàn tác trả lại số đã nhập');
  await typeSave('');
  await page.waitForTimeout(3500);
  ok(await saveIn.inputValue() === auto && await saveRows() === '', 'Ngân sách: xoá trống ô Gửi tiết kiệm → về số tự tính, budgets.csv không còn dòng đó');
  await page.goto(`${BASE}/ngan-sach/?today=2026-12-14`);
  await page.waitForSelector('[data-plan-table]');
  await page.waitForTimeout(400);
  await planSel.selectOption('2026-11');
  await page.waitForTimeout(300);
}
for (const [w, h] of [[390, 844], [360, 740], [330, 700], [320, 680]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(400);
  const heads = await page.locator('[data-plan-table] thead th').allInnerTexts();
  const o = await overflow(page);
  ok(heads.length === 3 && /Thực tế/.test(heads[2]) && o.doc <= 1 && o.inner === 0, `Ngân sách (${w}px): 3 cột gọn (${heads.join(' | ').replace(/\s+/g, ' ')}), không phải cuộn ngang (${o.doc}/${o.inner})`);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
const planRow = page.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: 'Ăn uống' }).first();
await planRow.locator('button[aria-expanded]').click();
const planDet = page.locator('[data-plan-table] [data-detail]').first();
ok(await planDet.isVisible() && (await planDet.locator('.amt').count()) === 5 && /Ghi chú/.test(await planDet.innerText()), 'Ngân sách (điện thoại): chạm dòng → hiện 4 kỳ trước + Trung bình 4 kỳ + ghi chú');
await planRow.locator('button[aria-expanded]').click();
// Đã bỏ "Số dư thực tế khi chốt" (chính là số dư chuyển sang); thêm cột Thực tế của kỳ đang nhập + nhập nhanh vào kế hoạch
ok(await page.locator('[data-plan-table] tr[data-row^="Số dư thực tế"]').count() === 0 && !/CHỐT KỲ|khi chốt/.test(await page.locator('main').innerText()), 'Ngân sách: đã bỏ dòng “Số dư thực tế khi chốt” và nhóm CHỐT KỲ (đã là Số dư chuyển sang)');
{
  const planIn = planRow.locator('input[data-plan-in]');
  const actBtn = planRow.locator('[data-fill-actual]');
  const actTxt = (await planRow.locator('[data-actual]').innerText()).replace(/[^\d]/g, '');
  const planWas = await planIn.inputValue();
  ok(actTxt.length > 0 && await page.locator('[data-actual-head]').isVisible(), `Ngân sách: cột Thực tế của kỳ đang nhập hiện số đã chi (Ăn uống ${actTxt})`);
  ok(await actBtn.count() === 1, 'Ngân sách: số Thực tế khác kế hoạch là nút chạm được');
  await actBtn.click();
  await page.waitForTimeout(500);
  ok((await planIn.inputValue()).replace(/[^\d]/g, '') === actTxt && await page.locator('[data-avg-undo]').isVisible(), 'Ngân sách: chạm số Thực tế → kế hoạch danh mục = đúng số đó, hiện thanh Hoàn tác');
  const tb = await page.locator('[data-avg-undo]').boundingBox();
  ok(tb && tb.y + tb.height <= 844 && tb.y > 300, `Ngân sách: thanh Hoàn tác nổi sát đáy màn hình, không phải cuộn lên đầu trang (y=${Math.round(tb?.y ?? 0)})`);
  await page.locator('[data-avg-undo] button').click();
  await page.waitForTimeout(500);
  ok(await planIn.inputValue() === planWas, 'Ngân sách: Hoàn tác trả lại kế hoạch cũ');
  // Enter lưu ô này và nhảy sang ô kế hoạch kế tiếp
  const ins = page.locator('[data-plan-table] input[data-plan-in]');
  const firstLabel = await ins.nth(0).getAttribute('aria-label');
  await ins.nth(0).click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  const nextLabel = await page.evaluate(() => (document.activeElement?.matches('input[data-plan-in]') ? document.activeElement.getAttribute('aria-label') : null));
  ok(nextLabel !== null && nextLabel !== firstLabel, `Ngân sách: Enter → nhảy sang ô kế hoạch kế tiếp (${firstLabel} → ${nextLabel})`);
  await page.evaluate(() => document.activeElement?.blur());
  // Lấy số chi thực tế cho cả kỳ
  await page.locator('[data-take-actual]').click();
  await page.locator('[role=dialog] [data-actual-preview]').waitFor();
  ok(await page.locator('[data-actual-preview] li').count() === 10, 'Ngân sách: “Lấy số chi thực tế” xem trước đủ 10 danh mục chi');
  await page.locator('[data-actual-apply]').click();
  await page.waitForTimeout(700);
  ok(await page.locator('[data-fill-actual=""]').count() === 0, 'Ngân sách: áp dụng → mọi kế hoạch chi bằng số thực tế (không còn ô nào lệch)');
  await page.locator('[data-avg-undo] button').click();
  await page.waitForTimeout(700);
  ok(await page.locator('[data-fill-actual=""]').count() > 0 && await planIn.inputValue() === planWas, 'Ngân sách: Hoàn tác “Lấy số chi thực tế” trả lại kế hoạch cũ');
}
await page.locator('[data-plan-picker] button[aria-label="Kỳ sau"]').click();
ok(await planSel.inputValue() === '2026-12', 'Ngân sách: nút › sang kỳ sau');
ok(/25\/12\s*–\s*24\/01/.test(await page.locator('[data-plan-table]').locator('xpath=ancestor::section').innerText()), 'Ngân sách: chọn kỳ khác → bảng chỉ hiện kế hoạch của kỳ đó (tiêu đề đổi sang 25/12 – 24/01; điện thoại chỉ hiện ngày)');
const iconOnly = async (sel) => { const l = page.locator(sel).first(); return (await l.count()) === 1 && !/\p{L}/u.test(await l.innerText()) && !!(await l.getAttribute('aria-label')) && !!(await l.getAttribute('title')); };
ok(await iconOnly('[data-plan-picker] button[aria-label="Kỳ này"]'), 'Ngân sách: nút “Kỳ này” chỉ có biểu tượng');
await page.locator('[data-plan-picker]').getByRole('button', { name: 'Kỳ này' }).click();
ok(await planSel.inputValue() === '2026-11', 'Ngân sách: nút “Kỳ này” về kỳ hiện tại');
// Điện thoại hẹp 330px: cột Khoản mục chỉ rộng vừa đủ (không chiếm nửa màn hình), tên dài tự xuống dòng, không tràn ngang
await page.setViewportSize({ width: 330, height: 700 });
await page.waitForTimeout(500);
const pw = await page.locator('[data-plan-table]').evaluate((b) => ({ box: b.clientWidth, scroll: b.scrollWidth, name: b.querySelector('[data-col-name]').getBoundingClientRect().width }));
ok(pw.name <= pw.box * 0.46 && pw.scroll <= pw.box + 1, `Ngân sách (330px): cột Khoản mục rộng ${Math.round(pw.name)}px trên ${pw.box}px (${Math.round((pw.name / pw.box) * 100)}%, không chiếm nửa màn hình), bảng không cuộn ngang`);
const longRow = await page.locator('[data-plan-table] tbody tr[data-row] td.sticky-col').filter({ hasText: 'Sinh hoạt' }).first().evaluate((td) => td.getBoundingClientRect().height);
ok(longRow <= 54, `Ngân sách (330px): tên dài như “Sinh hoạt & cá nhân” gói gọn, dòng không thừa khoảng trống (cao ${Math.round(longRow)}px)`);
const oneLine = await page.locator('[data-plan-table] tbody tr[data-row] td.sticky-col button span').evaluateAll((es) => es.filter((e) => ['Lương', 'Nhà & điện nước', 'Tổng nguồn tiền', 'Tổng chi cố định', 'Tỷ lệ tiết kiệm'].includes(e.textContent.trim())).map((e) => [e.textContent.trim(), e.getClientRects().length === 1 && e.getBoundingClientRect().height < 20]));
ok(oneLine.length === 5 && oneLine.every(([, x]) => x), `Ngân sách (330px): tên vừa cột nằm trên một dòng (${oneLine.map(([n, x]) => `${n}:${x ? '1 dòng' : 'xuống dòng'}`).join(', ')})`);
const clipped = await page.locator('[data-plan-table] input').evaluateAll((es) => es.filter((e) => e.value && e.scrollWidth > e.clientWidth + 1).map((e) => e.value));
ok(clipped.length === 0, `Ngân sách (330px): ô số không bị cắt chữ (${clipped.join(', ') || 'ok'})`);
const sig = await page.evaluate(() => { const b = document.querySelector('[data-take-avg]').getBoundingClientRect(); const h = document.querySelector('[data-take-avg]').closest('section').querySelector('h2').getBoundingClientRect(); return Math.abs((b.top + b.height / 2) - (h.top + h.height / 2)); });
ok(sig <= 4, `Ngân sách (330px): nút Σ nằm cùng hàng với tiêu đề thẻ (lệch ${Math.round(sig)}px)`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
ok(await page.locator('[data-take-avg]').isDisabled(), 'Ngân sách: chưa có kỳ nào kết thúc trong dữ liệu → Take Average bị khoá');
ok(await iconOnly('[data-take-avg]'), 'Ngân sách: nút Take Average chỉ có biểu tượng (có tên đọc và gợi ý khi rê chuột)');

// Take Average (giả lập hôm nay = 10/02/2027: kỳ 11/2026 và 12/2026 đã kết thúc, kỳ 01/2027 đang chạy)
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/ngan-sach/?today=2027-02-10`);
await page.waitForSelector('h1:has-text("Kế hoạch ngân sách")');
await page.waitForTimeout(400);
ok(await planSel.inputValue() === '2027-01', 'Ngân sách (máy tính): mặc định kỳ 01/2027');
const priorHeads = (await page.locator('[data-plan-table] th[data-prior]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
ok(priorHeads.length === 4 && priorHeads.join(',') === '09/26,10/26,11/26,12/26' && await page.locator('[data-avg-head]').isVisible(), `Ngân sách (máy tính): có 4 cột kỳ trước + cột Trung bình (${priorHeads.join(' · ')})`);
const eatRow = page.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: 'Ăn uống' }).first();
const eatAvg = Number(await eatRow.locator('[data-avg]').getAttribute('data-avg'));
const eatCells = (await eatRow.locator('td.num').allInnerTexts()).map((x) => x.replace(/[^\d]/g, ''));
ok(eatAvg > 0 && eatCells[5] !== '' && Math.abs(eatAvg - Number(eatCells[5]) / 2) <= 1, `Ngân sách (máy tính): trung bình Ăn uống = (kỳ 11/26 + kỳ 12/26) ÷ 2 (${eatAvg})`);
const wasEat = (await fileText('budgets.csv')).match(/^2027-01,Ăn uống,(\d+)/m)?.[1];
const wasSalary = (await fileText('budgets.csv')).match(/^2027-01,Lương,(\d+)/m)?.[1];
const budgetPuts = async () => (await adminLog()).filter((l) => l.startsWith('PUT budgets.csv'));
const putsBeforeAvg = (await budgetPuts()).length;
await page.locator('[data-take-avg]').click();
await page.locator('[role=dialog] [data-avg-preview]').waitFor();
ok((await page.locator('[data-avg-preview] li').count()) === 10, 'Take Average: xem trước đủ 10 danh mục chi (cố định, linh động, trả nợ) trước khi áp dụng');
ok(await fileText('budgets.csv').then((x) => new RegExp(`^2027-01,Ăn uống,${wasEat}`, 'm').test(x)), 'Take Average: chưa bấm Áp dụng thì chưa ghi gì');
await page.locator('[data-avg-apply]').click();
await waitPending(0);
const afterAvg = await fileText('budgets.csv');
const newEat = Number(afterAvg.match(/^2027-01,Ăn uống,(\d+)/m)?.[1]);
ok(newEat === Math.round(eatAvg / 10000) * 10000 && newEat % 10000 === 0, `Take Average: Ăn uống kỳ 01/2027 ${wasEat} → ${newEat} (làm tròn 10,000đ)`);
ok((afterAvg.match(/^2027-01,Lương,(\d+)/m)?.[1]) === wasSalary, 'Take Average: không đụng đến Nguồn tiền (Lương giữ nguyên)');
const putsAfterAvg = await budgetPuts();
ok(putsAfterAvg.length === putsBeforeAvg + 1 && /\(10 thao tác\)/.test(putsAfterAvg.at(-1)), `Take Average: cả kỳ ghi trong 1 lần lưu duy nhất (${putsAfterAvg.length - putsBeforeAvg} lần: ${putsAfterAvg.at(-1)})`);
ok(await page.locator('[data-avg-undo]').isVisible(), 'Take Average: hiện thông báo đã áp dụng + nút Hoàn tác');
await page.locator('[data-avg-undo] button').click();
await waitPending(0);
ok(new RegExp(`^2027-01,Ăn uống,${wasEat}\\b`, 'm').test(await fileText('budgets.csv')), `Take Average: Hoàn tác → Ăn uống về lại ${wasEat}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
// 7c'. Giao diện gọn: phần quan trọng nằm trong màn hình đầu (844px trừ thanh điều hướng dưới ~90px), phần phụ thu gọn
const FOLD = 844 - 90;
const bottomOf = async (loc) => { const b = await loc.first().boundingBox(); return b ? Math.round(b.y + b.height) : 9999; };
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1');
await page.waitForTimeout(600);
const todayChart = await bottomOf(page.locator('main section:has(h2:has-text("Theo danh mục"))'));
ok(await page.getByText('Còn được chi hôm nay').first().isVisible() && todayChart <= FOLD, `Hôm nay: còn được chi + biểu đồ nằm trong màn hình đầu (đáy ${todayChart}px)`);
const todayTxt = await page.locator('main').innerText();
ok(!todayTxt.includes('Tiết kiệm & quỹ') && !todayTxt.includes('Khoản theo lịch'), 'Hôm nay: đã bỏ “Tiết kiệm & quỹ” và “Khoản theo lịch”');
// Time-Line: gộp Lịch chi sắp tới + Nhắc việc, nằm trên bảng Chi tiết từng danh mục
ok(await page.getByRole('heading', { name: 'Lịch chi sắp tới' }).count() === 0 && await page.getByRole('heading', { name: 'Nhắc việc 14 ngày tới' }).count() === 0, 'Hôm nay: không còn thẻ Lịch chi sắp tới / Nhắc việc 14 ngày tới');
const tlY = await page.getByRole('heading', { name: 'Time-Line' }).boundingBox();
const tbY = await page.getByRole('heading', { name: 'Chi tiết từng danh mục' }).boundingBox();
ok(tlY && tbY && tlY.y < tbY.y, `Hôm nay: Time-Line nằm trên Chi tiết từng danh mục (${tlY && Math.round(tlY.y)} < ${tbY && Math.round(tbY.y)})`);
// Hôm nay: chạm bất kỳ thành phần nào (thẻ chính, cột biểu đồ, tên khoản ở Time-Line, dòng của bảng) → lịch sử theo ngày
{
  const hd = page.getByRole('dialog', { name: /Lịch sử theo ngày/ });
  const shut = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(450); };
  const histOf = async () => {
    await hd.waitFor();
    await page.waitForTimeout(800);
    const b = await hd.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
    return { txt: await hd.innerText(), inView: b.top >= -1 && b.bottom <= b.vh + 1, key: await hd.locator('[data-hist]').getAttribute('data-hist') };
  };
  await page.locator('[data-hist-open="flex"]').first().click();
  let h = await histOf();
  ok(h.key === 'flex' && /Chi linh động/.test(h.txt) && h.inView, 'Hôm nay: chạm “Đã chi” trên thẻ chính → lịch sử theo ngày của Chi linh động, nằm gọn trong màn hình');
  await shut();
  const barEl = page.locator('main .recharts-bar-rectangle path').first();
  await barEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  const bb = await barEl.boundingBox();
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  h = await histOf();
  ok(/^c\d+$/.test(h.key ?? '') && h.inView, `Hôm nay: chạm cột biểu đồ “Theo danh mục” → lịch sử theo ngày của riêng danh mục đó (${h.key})`);
  await shut();
  const tlDays = page.locator('[data-tl-day]');
  for (let i = 0, n = await tlDays.count(); i < n && await page.locator('[data-tl-hist]').count() === 0; i++) { await tlDays.nth(i).click(); await page.waitForTimeout(100); }
  const tlBtn = page.locator('[data-tl-hist]').first();
  await tlBtn.scrollIntoViewIfNeeded();
  await tlBtn.click();
  h = await histOf();
  ok(/^c\d+$/.test(h.key ?? '') && h.inView, 'Hôm nay: chạm tên khoản trong Lịch chi của Time-Line → lịch sử theo ngày của danh mục đó');
  await shut();
  const trow = page.locator('main table tbody tr.clickable').first();
  await trow.scrollIntoViewIfNeeded();
  const trName = (await trow.locator('td').first().innerText()).split('\n')[0].trim();
  await trow.click();
  h = await histOf();
  ok(/^c\d+$/.test(h.key ?? '') && h.inView && h.txt.includes(trName), `Hôm nay: chạm dòng “${trName}” trong Chi tiết từng danh mục → lịch sử theo ngày của danh mục đó`);
  await shut();
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
}
// Điện thoại (thuận tay phải): nút nằm sát lề phải thẻ, chú thích số dưới tên đã bỏ
if (await page.evaluate(() => window.innerWidth < 768)) {
  const edge = async (sel) => page.locator(sel).first().evaluate((el) => { const c = el.closest('section').getBoundingClientRect(), r = el.getBoundingClientRect(); return Math.round(c.right - r.right); });
  const gTl = await edge('[data-tl-today]'), gSeg = await edge('[role=radiogroup][aria-label="Nhóm danh mục"]'), gCat = await edge('[role=radiogroup][aria-label="Hạng mục hiển thị"]');
  ok(gTl <= 24 && gSeg <= 24 && gCat <= 24, `Điện thoại: nút Về hôm nay / bộ lọc nằm sát lề phải (${gTl}, ${gSeg}, ${gCat}px)`);
  ok(!(await page.locator('main').innerText()).includes('Số dưới tên'), 'Điện thoại: đã bỏ chú thích “Số dưới tên…” ở Theo danh mục');
  // Đổi nhóm ở "Chi tiết từng danh mục" khi đang ở ĐÁY trang (số dòng đổi 11 → 8 → 3 → 2…): nút lọc đứng yên dưới ngón tay, cột không xê dịch, đệm tự bỏ khi cuộn lên
  {
    const GRP = '[role=radiogroup][aria-label="Nhóm danh mục"]';
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const sample = () => page.evaluate((g) => { const s = document.querySelector(g); const tb = s.closest('section').querySelector('table'); return { top: s.getBoundingClientRect().top, docH: document.documentElement.scrollHeight, rows: tb.querySelectorAll('tbody tr').length, ths: [...tb.querySelectorAll('thead th')].map((x) => Math.round(x.getBoundingClientRect().width)) }; }, GRP);
    const base = await sample();
    const bad = [], rowsSeen = new Set([base.rows]);
    for (const name of ['Linh động', 'Cố định', 'Trả nợ', 'Tất cả', 'Cố định', 'Tất cả']) {
      await page.locator(`${GRP} [role=radio]`, { hasText: name }).click();
      await page.waitForTimeout(70); // đang trong hiệu ứng
      const mid = await sample();
      await page.waitForTimeout(500);
      const end = await sample();
      rowsSeen.add(end.rows);
      for (const [when, s] of [['giữa', mid], ['sau', end]]) {
        if (Math.abs(s.top - base.top) > 1) bad.push(`${name}/${when}: nút lọc lệch ${Math.round(s.top - base.top)}px`);
        if (s.docH < base.docH - 1) bad.push(`${name}/${when}: trang ngắn đi ${base.docH - s.docH}px`);
        if (s.ths.some((w, i) => Math.abs(w - base.ths[i]) > 1)) bad.push(`${name}/${when}: cột ${s.ths} ≠ ${base.ths}`);
      }
    }
    ok(rowsSeen.size >= 3, `Điện thoại: các nhóm có số dòng khác nhau (${[...rowsSeen].join(', ')}) — bài thử có ý nghĩa`);
    ok(bad.length === 0, `Điện thoại: đổi nhóm ở đáy trang → nút lọc đứng yên, trang không ngắn lại, cột không xê dịch (${bad.slice(0, 3).join(' | ') || 'ok'})`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    const padH = await page.locator('[data-hold-pad]').evaluate((e) => e.offsetHeight);
    ok(padH === 0, `Điện thoại: cuộn lên khỏi vùng cần đệm → đệm tự bỏ (${padH}px)`);
  }
  // Chuyển tab bằng thanh dưới rồi mở cửa sổ nổi: hiệu ứng trượt trang không được giữ trang làm "khung chứa" của phần tử fixed (cửa sổ bị lệch xuống đáy trang dài, chỉ thấy một dải)
  {
    await page.locator('nav[aria-label].fixed a[title="Báo cáo"]').click();
    await page.waitForSelector('h1:has-text("Báo cáo")');
    await page.waitForTimeout(1200);
    await page.locator('[data-flow-table-btn]').click();
    await page.waitForTimeout(900);
    const dr = await page.getByRole('dialog', { name: /Dòng tiền/ }).evaluate((d) => { const r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: window.innerHeight }; });
    ok(dr.top >= -1 && dr.top < dr.vh * 0.4 && dr.bottom <= dr.vh + 1, `Điện thoại: sau khi chuyển tab, cửa sổ nổi nằm trọn trong màn hình (đỉnh ${Math.round(dr.top)}, đáy ${Math.round(dr.bottom)} / ${dr.vh})`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('nav[aria-label].fixed a[title="Hôm nay"]').click();
    await page.waitForSelector('h1:has-text("Hôm nay")');
    await page.waitForTimeout(800);
  }
}
const strip = page.locator('[data-tl-scroll]');
const inView = () => strip.evaluate((el) => {
  const r = el.getBoundingClientRect();
  return [...el.querySelectorAll('[data-tl-day]')].filter((b) => { const x = b.getBoundingClientRect(); return x.left >= r.left - 2 && x.right <= r.right + 2; }).map((b) => b.getAttribute('data-tl-day'));
});
let vis = await inView();
ok(vis.length === 7 && vis[0] === '2026-12-14', `Time-Line: mở sẵn từ hôm nay, thấy 7 ngày (${vis[0]} → ${vis[vis.length - 1]})`);
const dots = (d) => page.locator(`[data-tl-day="${d}"]`).getAttribute('data-dots');
ok(await dots('2026-12-17') === '10' && await dots('2026-12-20') === '11' && await dots('2026-12-11') === '01' && await dots('2026-12-18') === '00', 'Time-Line: chấm xanh = chi, chấm cam = nhắc việc, có cả hai thì 2 chấm');
await page.locator('[data-tl-day="2026-12-20"]').click();
const det = await page.locator('[data-tl-detail]').innerText();
ok(det.includes('Hẹn hò') && det.includes('Avengers Doom Day') && /152k\/lần/.test(det), 'Time-Line: chạm 20/12 → hiện khoản chi theo lịch và nhắc việc');
await strip.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
await page.waitForTimeout(300);
vis = await inView();
ok(!vis.includes('2026-12-14'), `Time-Line: cuộn ngang xem các ngày khác trong kỳ (${vis[0]} → ${vis[vis.length - 1]})`);
await page.locator('[data-tl-today]').click();
await page.waitForTimeout(700);
vis = await inView();
ok(vis[0] === '2026-12-14' && (await page.locator('[data-tl-detail]').getAttribute('data-tl-detail')) === '2026-12-14', 'Time-Line: nút Về hôm nay → quay lại hôm nay và chọn hôm nay');
// Bảng "Chi tiết từng danh mục": mặc định Tất cả; cột Đã chi cộng cả kỳ đến ngày cuối kỳ (gồm khoản đã ghi trước cho ngày sau), xem ngày khác trong kỳ vẫn cùng số
{
  const card = page.locator('main section:has(h2:has-text("Chi tiết từng danh mục"))');
  const on = await card.locator('[role=radio][aria-checked=true]').innerText();
  const n = await card.locator('tbody tr:not(.total)').count();
  ok(on.trim() === 'Tất cả' && n === 10, `Hôm nay: bảng chi tiết mở sẵn ở “${on.trim()}” (${n} danh mục)`);
  const tx = (await fileText('transactions/2026-11.csv')).split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((c) => c[1] >= '2026-11-25' && c[1] <= '2026-12-24');
  const sumOf = (name, from = '') => tx.filter((c) => c[2] === name && c[1] >= from).reduce((s, c) => s + Number(c[3]), 0);
  const read = () => card.locator('tbody tr:not(.total)').evaluateAll((es) => es.map((e) => [e.querySelector('td').innerText.split('\n')[0].trim(), Number(e.querySelector('[data-used] .amt').textContent.replace(/[^\d]/g, ''))]));
  const rows = await read();
  const wrong = rows.filter(([name, v]) => v !== sumOf(name));
  const head = (await card.locator('thead th').nth(2).innerText()).trim();
  const all = rows.reduce((s, r) => s + sumOf(r[0]), 0), later = rows.reduce((s, r) => s + sumOf(r[0], '2026-12-15'), 0);
  ok(head === 'Đã chi' && wrong.length === 0 && later > 0, `Hôm nay: cột “${head}” = mọi khoản đã ghi trong cả kỳ 25/11 → 24/12 (${all}, trong đó ghi trước cho ngày sau ${later}) ${wrong.join(' | ')}`);
  const total = Number((await card.locator('tr.total [data-used] .amt').textContent()).replace(/[^\d]/g, ''));
  ok(total === rows.reduce((s, r) => s + r[1], 0), `Hôm nay: dòng Tổng cộng đúng các danh mục (${total})`);
  await page.locator('[data-day-prev]').click();
  await page.waitForTimeout(400);
  const prevDay = await read();
  await page.locator('[data-back-today]').click();
  await page.waitForTimeout(400);
  ok(JSON.stringify(prevDay) === JSON.stringify(rows), 'Hôm nay: xem ngày khác trong kỳ → cột Đã chi không đổi');
}
// Bảng "Chi tiết từng danh mục" luôn mở, gọn (3 cột), không phải cuộn ngang/dọc
for (const [w, h] of [[390, 844], [360, 740], [330, 700], [320, 680], [1440, 900], [1280, 720], [1024, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(500);
  const card = page.locator('main section:has(h2:has-text("Chi tiết từng danh mục"))');
  const heads = await card.locator('thead th').allInnerTexts();
  const scr = await card.locator('.tbl-wrap').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ch: e.clientHeight }));
  const foldBtn = await page.locator('main h2 > button[aria-expanded]').filter({ hasText: 'Chi tiết từng danh mục' }).count();
  const used = await card.locator('[data-used]').count();
  ok(foldBtn === 0 && heads.length === 3 && !heads.some((x) => /Còn lại đầu ngày|Mức mỗi ngày|Trạng thái|Hôm nay được chi|Đã chi hôm nay|Còn được chi|Lần chi tới/.test(x)), `Hôm nay (${w}px): bảng luôn mở, chỉ 3 cột (${heads.join(' | ')})`);
  ok(scr.sw <= scr.cw + 1 && scr.sh <= scr.ch + 1, `Hôm nay (${w}px): bảng không phải cuộn (${scr.sw}/${scr.cw} × ${scr.sh}/${scr.ch})`);
  const segOut = await card.locator('[role=radiogroup]').evaluate((e) => { const c = e.closest('section').getBoundingClientRect(), r = e.getBoundingClientRect(); return Math.round(Math.max(0, r.right - c.right, c.left - r.left)); });
  ok(segOut === 0, `Hôm nay (${w}px): bộ lọc nhóm không tràn khỏi thẻ (${segOut}px)`);
  ok(used >= 6, `Hôm nay (${w}px): mỗi danh mục có thanh đã dùng (${used})`);
  const budgets = await card.locator('tbody tr:not(.total) td:nth-child(2)').allInnerTexts();
  const bn = budgets.map((x) => Number(x.replace(/[^\d]/g, '')));
  ok(bn.length >= 6 && bn.every((v, i) => i === 0 || bn[i - 1] >= v), `Hôm nay (${w}px): xếp theo ngân sách kỳ từ lớn đến nhỏ (${bn.join(' ≥ ')})`);
  const names = await card.locator('tbody tr:not(.total) td:first-child').allInnerTexts();
  ok(names.some((x) => x.includes('Dịp đặc biệt')), `Hôm nay (${w}px): bảng có “Dịp đặc biệt” (${names.length} dòng)`);
  // Hai cột đầu vừa nội dung, cột "đã chi" giãn hết phần còn lại
  const cw = await card.locator('thead th').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().width)));
  const nameMax = await card.locator('tbody tr:not(.total) td:first-child').evaluateAll((es) => Math.max(...es.map((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().width); })));
  ok((w < 768 ? cw[2] >= 70 : cw[2] > cw[0] && cw[2] > cw[1]) && cw[0] <= nameMax + 26 && cw[1] <= 120, `Hôm nay (${w}px): cột Danh mục ${cw[0]}px và Ngân sách kỳ ${cw[1]}px vừa nội dung, cột đã chi giãn ${cw[2]}px`);
  if (w === 1440 || w === 390) {
    const pick = async (label) => { await card.getByRole('radio', { name: label, exact: true }).click(); await page.waitForTimeout(250); return card.locator('tbody tr:not(.total) td:first-child').allInnerTexts(); };
    const fixed = await pick('Cố định');
    ok(fixed.length === 2 && fixed.some((x) => x.includes('Nhà & điện nước')), `Hôm nay: nút Cố định → ${fixed.length} dòng`);
    const repay = await pick('Trả nợ');
    ok(repay.length === 1 && repay[0].includes('Trả nợ'), `Hôm nay: nút Trả nợ → ${repay.length} dòng`);
    const flex = await pick('Linh động');
    ok(flex.length === 7, `Hôm nay: nút Linh động → ${flex.length} dòng`);
    const all = await pick('Tất cả');
    ok(all.length === 10, `Hôm nay: nút Tất cả → ${all.length} dòng`);
    const sc2 = await card.locator('.tbl-wrap').evaluate((e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1);
    ok(sc2, 'Hôm nay: Tất cả vẫn không phải cuộn trong bảng');
  }
}
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);

await page.goto(`${BASE}/nhat-ky/?today=2026-12-14`);
await page.waitForSelector('h1');
const dayF = page.getByLabel('Lọc theo ngày');
const catF = page.getByLabel('Lọc danh mục');
ok(await bottomOf(page.getByLabel('Tìm', { exact: true })) <= FOLD && await bottomOf(dayF) <= FOLD && await bottomOf(catF) <= FOLD, 'Nhật ký: tìm kiếm + lọc ngày + lọc danh mục nằm ngay đầu trang');
const seen = async (txt) => { await page.waitForTimeout(250); return page.locator('main').getByText(txt).count(); };
await dayF.fill('2026-12-14');
ok(await seen('E2E cà phê') > 0, 'Nhật ký: lọc ngày 14/12 → thấy giao dịch của ngày đó');
await dayF.fill('2026-12-13');
ok(await seen('E2E cà phê') === 0, 'Nhật ký: lọc ngày khác → không thấy');
await page.getByRole('button', { name: 'Bỏ lọc ngày' }).click();
await catF.selectOption('g:Thu nhập');
ok(await seen('E2E cà phê') === 0 && await seen('E2E khoản thu') > 0, 'Nhật ký: lọc cả nhóm Thu nhập');
await catF.selectOption('c:Ăn uống');
ok(await seen('E2E cà phê') > 0 && await seen('E2E khoản thu') === 0, 'Nhật ký: lọc một danh mục');
await catF.selectOption('');

await page.goto(`${BASE}/bao-cao/?today=2026-12-14`);
await page.waitForSelector('h1');
await page.waitForTimeout(600);
ok(await page.getByRole('radio', { name: '7 ngày' }).getAttribute('aria-checked') === 'true', 'Báo cáo: biểu đồ chi theo ngày mặc định 7 ngày gần nhất');
// Bố cục: Tiền của bạn → Đường hết nợ → Dòng tiền → Chi theo ngày; đã bỏ Thu – Chi kỳ, Chi theo danh mục, Quỹ đã dùng, bảng Số liệu theo ngày (chỉ còn nút)
const flowBox = await page.getByRole('heading', { name: 'Dòng tiền: thực tế và kế hoạch' }).boundingBox();
const paretoBox = await page.getByRole('heading', { name: 'Chi theo ngày' }).boundingBox();
const ownBox = await page.getByRole('heading', { name: 'Tiền của bạn đến ngày lương' }).boundingBox();
const debtBox = await page.getByRole('heading', { name: 'Đường hết nợ' }).boundingBox();
const orderY = [ownBox, debtBox, flowBox, paretoBox].map((b) => Math.round(b?.y ?? -1));
ok(orderY[0] > 0 && orderY[0] < 260 && orderY.every((y, i) => i === 0 || y > orderY[i - 1]), `Báo cáo: Tiền của bạn ở trên cùng, rồi Đường hết nợ, Dòng tiền, Chi theo ngày (${orderY.join(' < ')})`);
const bodyTxt = await page.locator('main').innerText();
ok(!/Thu – Chi kỳ|Chi theo danh mục|Quỹ đã dùng|Các con số chính|Sự kiện trong kỳ/.test(bodyTxt) && await page.getByRole('heading', { name: 'Số liệu theo ngày' }).count() === 0 && await page.locator('main table').count() === 0, 'Báo cáo: đã bỏ Thu – Chi kỳ, Chi theo danh mục, Quỹ đã dùng và bảng số liệu theo ngày (không còn bảng nào trên trang)');
// Dòng tiền kỳ: tên ở hàng trên, số tiền hàng dưới; chạm dòng → lịch sử theo ngày của riêng hạng mục
const flowNum = async (k) => Number((await page.locator(`[data-flow-amount="${k}"]`).innerText()).replace(/[^\d]/g, '') || 0);
const stepBox = await page.locator('[data-flow-step="flex"]').boundingBox();
const nameBox = await page.locator('[data-flow-step="flex"] span.truncate').boundingBox();
const amtBox = await page.locator('[data-flow-amount="flex"]').boundingBox();
ok(await page.locator('[data-flow-step]').count() === 9 && nameBox.y + nameBox.height <= amtBox.y + 1 && stepBox.height >= 44, `Dòng tiền kỳ: 9 bước, tên ở hàng trên – số tiền hàng dưới, mỗi dòng cao ≥ 44px (${Math.round(stepBox.height)}px)`);
const hnm = async (loc) => Number((await loc.innerText()).replace(/[^\d−-]/g, '').replace('−', '-') || 0);
const hdlg = page.getByRole('dialog', { name: 'Lịch sử theo ngày' });
const flexTotal = await flowNum('flex'), incomeTotal = await flowNum('income');
ok(await page.locator('[data-flow-step="open"] button').count() === 0 && await page.locator('[data-flow-step="close"] button').count() === 0, 'Dòng tiền kỳ: Đầu kỳ / Cuối kỳ không bấm được');
await page.locator('[data-flow-step="flex"] button').click();
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(/Chi linh động/.test(await hdlg.innerText()) && await hdlg.locator('[data-hist-tab]').count() === 0, 'Lịch sử: chạm “− Chi linh động” → chỉ hiện riêng hạng mục đó (không còn nhóm chuyển)');
ok(await hnm(hdlg.locator('[data-k="hist-total"]')) === flexTotal, `Lịch sử: tổng kỳ = ${flexTotal}`);
const hdayN = await hdlg.locator('[data-hist-day]').count();
const hrowSum = await hdlg.locator('[data-hist-day]').evaluateAll((els) => els.reduce((a, e) => a + Number((e.querySelector('span.amt')?.textContent ?? '0').replace(/[^\d]/g, '')), 0));
ok(hdayN > 0 && hrowSum === flexTotal, `Lịch sử: ${hdayN} ngày, tổng các ngày = tổng kỳ (${hrowSum})`);
const hdays = await hdlg.locator('[data-hist-day]').evaluateAll((els) => els.map((e) => e.getAttribute('data-hist-day')));
ok(hdays.every((d, i) => i === 0 || hdays[i - 1] > d), 'Lịch sử: ngày mới nhất ở trên');
// Tiêu đề dài xuống dòng (màn hẹp 260px): nút đóng vẫn nằm bên phải, cùng hàng tiêu đề
await page.setViewportSize({ width: 260, height: 640 });
await page.waitForTimeout(300);
{
  const db = await hdlg.boundingBox();
  const cb = await hdlg.getByRole('button', { name: 'Đóng' }).boundingBox();
  const tb = await hdlg.locator('h2').boundingBox();
  ok(tb.height > 28 && cb.x + cb.width >= db.x + db.width - 24 && cb.y < tb.y + tb.height, `Cửa sổ pop-up: tiêu đề dài xuống dòng (${Math.round(tb.height)}px) mà nút đóng vẫn ở góc phải, không rơi xuống hàng riêng`);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
ok(await hdlg.count() === 0 || !(await hdlg.isVisible()), 'Lịch sử: Esc đóng cửa sổ');
await page.locator('[data-flow-step="income"] button').click();
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(await hnm(hdlg.locator('[data-k="hist-total"]')) === incomeTotal && /Thu nhập/.test(await hdlg.innerText()), `Lịch sử: chạm “+ Thu nhập” → tổng = ${incomeTotal}`);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
// Màu chữ: Vay cam, Gửi tiết kiệm xanh nước biển (toàn app dùng chung lớp amt-loan / amt-save)
const toneColors = await page.evaluate(() => ['amt-loan', 'amt-save'].map((c) => { const e = document.createElement('span'); e.className = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; }));
ok(toneColors[0] === 'rgb(196, 85, 0)' && toneColors[1] === 'rgb(11, 95, 176)', `Màu số tiền: Vay cam, Gửi tiết kiệm xanh nước biển (${toneColors.join(' | ')})`);
const depColor = await page.locator('[data-flow-amount="deposit"]').evaluate((e) => getComputedStyle(e).color);
ok(await flowNum('deposit') === 0 || depColor === 'rgb(11, 95, 176)', `Dòng tiền kỳ: số Gửi tiết kiệm màu xanh nước biển (${depColor})`);
// Bảng thực tế vs kế hoạch (có cột Gap) chỉ hiện khi bấm nút
ok(await page.locator('[data-flow-table]').count() === 0, 'Báo cáo: bảng Thực tế – Kế hoạch ẩn cho tới khi bấm nút');
ok(await iconOnly('[data-flow-table-btn]') && await iconOnly('[data-daily-table-btn]'), 'Báo cáo: nút xem bảng (Thực tế–Kế hoạch, Số liệu theo ngày) chỉ có biểu tượng');
await page.locator('[data-flow-table-btn]').click();
await page.locator('[data-flow-table]').waitFor();
await page.waitForTimeout(350);
const fheads = (await page.locator('[data-flow-table] thead th').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
ok(fheads.join('|') === 'Khoản|Thực tế / Kế hoạch|Gap' && await page.locator('[data-flow-table] tbody tr').count() === 10, `Bảng Thực tế – Kế hoạch (điện thoại): cột ${fheads.join(' | ')} — Thực tế và Kế hoạch xếp chồng, có cột Gap, 10 dòng`);
const incCells = (await page.locator('[data-flow-table] tbody tr').filter({ hasText: 'Thu nhập' }).locator('td').allInnerTexts()).map((x) => x.split('\n').map((y) => Number(y.replace(/[^\d−-]/g, '').replace('−', '-') || 0)));
ok(incCells[1][0] - incCells[1][1] === incCells[2][0], `Bảng Thực tế – Kế hoạch: Gap Thu nhập = thực tế − kế hoạch (${incCells[1].join('/')} → ${incCells[2][0]})`);
const ftw = await page.locator('[data-flow-table] .tbl-wrap').evaluate((e) => [e.scrollWidth, e.clientWidth]);
ok(ftw[0] <= ftw[1] + 1, `Bảng Thực tế – Kế hoạch: vừa khung, không cuộn ngang (${ftw.join('/')})`);
// Chạm một dòng của bảng → lịch sử theo ngày của hạng mục đó, hiện chồng lên bảng (Đầu kỳ / Số dư cuối kỳ / Kết quả kỳ không bấm được)
ok(await page.locator('[data-flow-table] tbody tr.clickable').count() === 7, 'Bảng Thực tế – Kế hoạch: 7 dòng chạm được (trừ Đầu kỳ, Số dư cuối kỳ, Kết quả kỳ)');
await page.locator('[data-flow-table] tbody tr').filter({ hasText: 'Chi cố định' }).click();
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(/Chi cố định/.test(await hdlg.innerText()) && await page.locator('[data-flow-table]').count() === 1, 'Bảng Thực tế – Kế hoạch: chạm dòng “− Chi cố định” → lịch sử theo ngày hiện chồng lên, bảng vẫn còn bên dưới');
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
ok(await hdlg.count() === 0 && await page.locator('[data-flow-table]').count() === 1, 'Nhấn Esc khi hai cửa sổ chồng nhau → chỉ đóng cửa sổ trên cùng');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
// Chi theo ngày: ô chọn Danh mục + nút bảng Số liệu theo ngày
const dailyCard = page.locator('main section:has([data-daily-cat])');
ok(await dailyCard.locator('.recharts-bar').count() > 1, 'Chi theo ngày: mặc định cả nhóm Linh động (nhiều cột chồng)');
await page.locator('[data-daily-cat]').selectOption('c6');
await page.waitForTimeout(600);
ok(await dailyCard.locator('.recharts-bar').count() === 1 && /Ăn uống/.test(await dailyCard.innerText()), 'Chi theo ngày: chọn Danh mục “Ăn uống” → biểu đồ chỉ còn Ăn uống');
await page.locator('[data-daily-cat]').selectOption('flex');
await page.waitForTimeout(400);
await page.locator('[data-daily-table-btn]').click();
const ddlg = page.getByRole('dialog', { name: /Số liệu theo ngày/ });
await ddlg.waitFor();
await page.waitForTimeout(350);
const dtxt = await ddlg.innerText();
ok(!/% LĐ|% CĐ|luỹ kế|Linh động/.test(dtxt) && await ddlg.locator('[data-day-table]').count() === 1, 'Số liệu theo ngày: bấm nút mới hiện, đã bỏ cột % LĐ luỹ kế, % CĐ luỹ kế, Linh động');
// Mở một ngày → chạm tên danh mục → lịch sử theo ngày của danh mục đó (hiện chồng lên)
await ddlg.locator('li button[aria-expanded]').first().click();
await page.waitForTimeout(250);
const dayCat = ddlg.locator('[data-day-cat]').first();
const dayCatName = (await dayCat.innerText()).trim();
await dayCat.click();
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(dayCatName.length > 0 && (await hdlg.innerText()).includes(dayCatName), `Số liệu theo ngày: chạm “${dayCatName}” → lịch sử theo ngày của riêng danh mục đó`);
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
// Chú thích ngày: chỉ hiện khi nhấn vào cột, rê chuột / lướt qua thì không
const dTip = () => dailyCard.locator('.recharts-default-tooltip');
await dailyCard.locator('[data-week-scroll]').evaluate((e) => e.scrollIntoView({ block: 'center' })); // các bước dưới bấm theo toạ độ: biểu đồ phải nằm giữa màn hình
await page.waitForTimeout(300);
const barPoint = await dailyCard.locator('[data-week-scroll]').evaluate((box) => {
  const r = box.getBoundingClientRect();
  const hits = [...box.querySelectorAll('.recharts-bar-rectangle path')].map((p) => p.getBoundingClientRect()).filter((b) => b.height > 6 && b.width > 6 && b.left > r.left + 4 && b.right < r.right - 4 && b.top > r.top && b.bottom < r.bottom);
  const b = hits.sort((x, y) => y.height - x.height)[0];
  const s = [...hits].sort((x, y) => x.height - y.height)[0];
  return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2, tipX: s.left + s.width / 2, tipY: r.top + 30, top: r.top + 20, bottom: r.bottom - 20, left: r.left + 10, right: r.right - 10 } : null;
});
ok(barPoint !== null, 'Chi theo ngày: có cột để thử chú thích');
await page.mouse.move(barPoint.left, barPoint.y);
for (let i = 0; i <= 10; i++) { await page.mouse.move(barPoint.left + ((barPoint.right - barPoint.left) * i) / 10, barPoint.y, { steps: 3 }); }
await page.mouse.move(barPoint.x, barPoint.y);
await page.waitForTimeout(500);
ok(await dTip().count() === 0 || !(await dTip().first().isVisible()), 'Chi theo ngày: rê chuột / lướt qua biểu đồ → KHÔNG hiện chú thích');
// Chú thích ngày: chạm chỗ trống phía trên cột (chạm khối màu thì mở lịch sử)
await page.mouse.click(barPoint.tipX, barPoint.tipY);
await page.waitForTimeout(500);
const tipTxt = await dTip().first().innerText().catch(() => '');
ok(await dTip().count() === 1 && await dTip().first().isVisible() && /Tổng/.test(tipTxt) && /\d{1,3}(,\d{3})+/.test(tipTxt), `Chi theo ngày: nhấn vào cột → hiện chú thích của ngày đó (${tipTxt.replace(/\n/g, ' · ').slice(0, 90)})`);
ok(!/: 0\b|\b0$/m.test(tipTxt.split('\n').filter((l) => !/%/.test(l)).join('\n')), 'Chú thích ngày: không liệt kê danh mục bằng 0');
await page.mouse.move(barPoint.left, barPoint.top);
await page.waitForTimeout(300);
await page.mouse.click(5, 300);
await page.waitForTimeout(400);
ok(await dTip().count() === 0 || !(await dTip().first().isVisible()), 'Chi theo ngày: nhấn ra ngoài biểu đồ → ẩn chú thích');
// Chạm vào khối màu của cột → lịch sử theo ngày của danh mục đó (không hiện chú thích); nút “Đã dùng … ›” → lịch sử của cả nhóm đang xem
await page.mouse.click(barPoint.x, barPoint.y);
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(await hdlg.locator('[data-hist^="c"]').count() === 1 && (await dTip().count() === 0 || !(await dTip().first().isVisible())), 'Chi theo ngày: chạm khối màu của cột → lịch sử theo ngày của danh mục đó, không hiện chú thích');
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
await page.locator('[data-daily-hist]').click();
await hdlg.waitFor();
await page.waitForTimeout(350);
ok(/Chi linh động/.test(await hdlg.innerText()) && await hnm(hdlg.locator('[data-k="hist-total"]')) === flexTotal, 'Chi theo ngày: chạm dòng “Đã dùng … Nhịp đều …” → lịch sử theo ngày của cả nhóm Chi linh động');
await page.keyboard.press('Escape');
await page.waitForTimeout(450);
const ticks = () => page.locator('main .recharts-xAxis .recharts-cartesian-axis-tick').count();
const scrollBox = page.locator('main [data-week-scroll]').first();
const visibleTicks = () => scrollBox.evaluate((el) => {
  const r = el.getBoundingClientRect();
  return [...el.querySelectorAll('svg tspan')].filter((t) => { if (!/^\d\d\/\d\d$/.test(t.textContent ?? '')) return false; const b = t.getBoundingClientRect(), c = (b.left + b.right) / 2; return c > r.left && c < r.right; }).length;
});
const sc = await scrollBox.evaluate((el) => ({ w: el.scrollWidth, c: el.clientWidth, l: el.scrollLeft }));
const vt = await visibleTicks();
ok(vt === 7 && sc.w > sc.c + 50 && sc.l > 0, `Báo cáo: 7 ngày thấy ${vt} nhãn, cuộn ngang được (l=${sc.l}, rộng ${sc.w}/${sc.c}), mở sẵn ở ngày mới nhất`);
await scrollBox.evaluate((el) => { el.scrollLeft = 0; });
await page.waitForTimeout(200);
ok(await visibleTicks() === 7, 'Báo cáo: cuộn về đầu kỳ vẫn thấy 7 ngày');
await page.getByRole('radio', { name: 'Cả kỳ' }).click();
await page.waitForTimeout(400);
ok(await scrollBox.count() === 0 && await ticks() > 7, `Báo cáo: bấm “Cả kỳ” → cả kỳ, không cuộn (${await ticks()} nhãn)`);
await page.getByRole('radio', { name: '7 ngày' }).click();
// Điện thoại hẹp 330px: không tràn ngang, bảng trong cửa sổ vừa khung
await page.setViewportSize({ width: 330, height: 700 });
await page.waitForTimeout(500);
const o330 = await overflow(page);
ok(o330.doc <= 1, `Báo cáo (330px): trang không tràn ngang (${o330.doc}px)`);
const h330 = await page.locator('header.sticky').evaluate((h) => {
  const rb = (q) => { const e = h.querySelector(q); return e ? e.getBoundingClientRect() : null; };
  return { over: h.scrollWidth - h.clientWidth, look: rb('[data-look-btn]'), bell: rb('[data-notice-bell]'), sync: rb('[data-sync]'), title: rb('.font-display') };
});
ok(h330.over <= 1 && h330.look && h330.bell && h330.look.width >= 44 && h330.bell.right <= 330 && h330.look.right <= h330.bell.left + 1 && h330.sync.right <= h330.look.left + 1 && h330.title.right <= h330.sync.left + 1, `Thanh trên (330px): tiêu đề · đồng bộ · bảng màu · chuông xếp đủ chỗ, không chồng nhau (bảng màu ${Math.round(h330.look?.x ?? 0)}–${Math.round(h330.look?.right ?? 0)}, chuông ${Math.round(h330.bell?.x ?? 0)}–${Math.round(h330.bell?.right ?? 0)})`);
await page.locator('header.sticky button[data-look-btn]').click();
await page.locator('[data-look-panel]').waitFor();
await page.waitForTimeout(350);
const lb330 = await page.locator('[data-look-panel]').boundingBox();
const lo330 = await page.locator('[data-look-panel]').evaluate((e) => e.scrollWidth - e.clientWidth);
ok(lb330 && lb330.x >= 0 && lb330.x + lb330.width <= 330 && lb330.y + lb330.height <= 700 && lo330 <= 1, `Giao diện & ngôn ngữ (330px): cửa sổ vừa khung, không tràn ngang (${lb330 && Math.round(lb330.width)}×${lb330 && Math.round(lb330.height)}px)`);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.locator('[data-flow-table-btn]').click();
await page.locator('[data-flow-table]').waitFor();
await page.waitForTimeout(350);
const ftw330 = await page.locator('[data-flow-table] .tbl-wrap').evaluate((e) => [e.scrollWidth, e.clientWidth]);
ok(ftw330[0] <= ftw330[1] + 1, `Bảng Thực tế – Kế hoạch (330px): 4 cột vừa khung, không cuộn ngang (${ftw330.join('/')})`);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);

// 7e. Điều hướng: chỉ biểu tượng (Hôm nay · Báo cáo · [Nhập nhanh ở giữa] · Ngân sách · Cài đặt); Thông báo = chuông ở góc trên bên phải; Nhật ký = kính lúp trong Hôm nay
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
const dockNav = page.locator('nav[aria-label="Điều hướng chính"]');
ok(!/\p{L}/u.test(await dockNav.innerText()), 'Thanh dưới: chỉ có biểu tượng (và số đỏ), không còn chữ ghi chú');
const dockLabels = await dockNav.locator('a').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label')));
ok(dockLabels.join('|') === 'Hôm nay|Báo cáo|Ngân sách|Cài đặt' && await dockNav.locator('button').count() === 1, `Thanh dưới: Hôm nay · Báo cáo · Nhập nhanh · Ngân sách · Cài đặt, mỗi nút có tên đọc cho trình đọc màn hình (${dockLabels.join(' · ')})`);
const barBox = await dockNav.locator(':scope > div').first().boundingBox();
const fabBox = await dockNav.locator('button[aria-label="Nhập nhanh"]').boundingBox();
ok(barBox && fabBox && barBox.height <= 60 && Math.abs((fabBox.x + fabBox.width / 2) - (barBox.x + barBox.width / 2)) <= 4 && fabBox.y >= barBox.y && fabBox.y + fabBox.height <= barBox.y + barBox.height && fabBox.width >= 44,
  `Nhập nhanh nằm ngay giữa thanh dưới, đủ to để chạm; thanh thuôn (cao ${barBox && Math.round(barBox.height)}px, nút ${fabBox && Math.round(fabBox.width)}px, lệch tâm ${barBox && fabBox && Math.round(Math.abs((fabBox.x + fabBox.width / 2) - (barBox.x + barBox.width / 2)))}px)`);
const bell = page.locator('header button[data-notice-bell]');
const bellBox = await bell.boundingBox();
const syncBox = await page.locator('header.sticky').boundingBox();
ok(bellBox && syncBox && bellBox.y < 60 && bellBox.width >= 44 && bellBox.height >= 44 && bellBox.x + bellBox.width >= 390 - 20 && bellBox.x + bellBox.width <= 390, `Thông báo: nút chuông riêng ở góc trên bên phải, đủ to để chạm (${bellBox && Math.round(bellBox.x)}–${bellBox && Math.round(bellBox.x + bellBox.width)}px, cao ${bellBox && Math.round(bellBox.height)}px)`);
ok(await page.locator('header.sticky').evaluate((h) => h.scrollWidth <= h.clientWidth + 1), 'Thanh trên: chuông không làm tràn ngang');
ok(await page.locator('button[data-open-calendar]').count() === 0, 'Không còn nút Lịch chi nổi riêng');
const iconBoxes = await dockNav.locator('a').evaluateAll((es) => es.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
ok(iconBoxes.every(([w, h]) => w >= 44 && h >= 44), `Thanh dưới: mỗi biểu tượng đủ vùng chạm ≥44px (${iconBoxes.map((x) => x.join('×')).join(' ')})`);
// Màn hình chờ khi chuyển tab: ít nhất 1 giây rồi mới hiện trang
await page.evaluate(() => { window.__veilMs = undefined; window.__noReload = 1; });
const tVeil = Date.now();
await dockNav.locator('a[aria-label="Báo cáo"]').click();
await page.waitForSelector('[data-route-veil]', { timeout: 500 });
ok(await page.locator('h1:has-text("Báo cáo"), main h2').count() === 0, 'Chuyển tab: có màn hình chờ, trang mới chưa hiện');
const quoteTxt = (await page.locator('[data-veil-text]').innerText()).trim();
const quoteId = await page.locator('[data-veil-quote]').getAttribute('data-quote-id');
ok(quoteTxt.length > 5 && /^\d+$/.test(quoteId ?? '') && Number(await page.locator('[data-veil-count]').innerText()) === 2, `Màn hình chờ: hiện một câu trích dẫn về tiền bạc và đếm ngược từ 2 (mặc định) — “${quoteTxt.slice(0, 40)}…”`);
await page.waitForSelector('[data-route-veil]', { state: 'detached', timeout: 7000 });
const vMs = Date.now() - tVeil;
await page.waitForSelector('main h2');
ok(vMs >= 1900 && vMs < 3500, `Chuyển tab: màn hình chờ mặc định ≈2 giây rồi hiện trang (${vMs}ms)`);
// Cài đặt: chỉnh 1–5 giây
await dockNav.locator('a[aria-label="Cài đặt"]').click();
await page.waitForSelector('[data-veil-setting]', { timeout: 8000 });
const vs = page.locator('[data-veil-setting] [role=radio]');
ok(await vs.count() === 5 && await vs.nth(1).getAttribute('aria-checked') === 'true', 'Cài đặt: chọn thời gian chờ từ 1 đến 5 giây, mặc định 2');
await vs.nth(0).click();
const t1 = Date.now();
await dockNav.locator('a[aria-label="Hôm nay"]').click();
await page.waitForSelector('[data-route-veil]', { timeout: 500 });
await page.waitForSelector('[data-route-veil]', { state: 'detached', timeout: 5000 });
const v1 = Date.now() - t1;
ok(v1 >= 900 && v1 < 1900, `Cài đặt 1 giây → màn hình chờ ≈1 giây (${v1}ms)`);
await dockNav.locator('a[aria-label="Cài đặt"]').click();
await page.waitForSelector('[data-veil-setting]', { timeout: 5000 });
await page.locator('[data-veil-setting] [role=radio]').nth(1).click();
{
  const sw = page.locator('[data-veil-switch]');
  ok(await sw.getAttribute('role') === 'switch' && await sw.getAttribute('aria-checked') === 'true', 'Cài đặt: màn hình chờ là nút gạt, mặc định bật');
  const thumbX = () => page.locator('[data-veil-switch] .sw-thumb').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  await page.waitForTimeout(600);
  ok(Math.abs(await thumbX() - 20) < 1, 'Nút gạt: viên tròn nằm bên phải khi bật');
  await sw.click();
  await page.waitForTimeout(700);
  ok(await sw.getAttribute('aria-checked') === 'false' && await page.locator('[data-veil-setting]').count() === 0, 'Tắt nút gạt: ẩn phần chọn số giây');
  ok(Math.abs(await thumbX()) < 1, 'Nút gạt: viên tròn trượt về bên trái khi tắt');
  await dockNav.locator('a[aria-label="Hôm nay"]').click();
  await page.waitForSelector('h1:has-text("Hôm nay")', { timeout: 1200 });
  ok(await page.locator('.page.page-l').count() === 1, 'Tắt màn hình chờ: trang mới trượt vào từ bên trái khi sang tab bên trái');
  ok(await page.locator('[data-route-veil]').count() === 0, 'Tắt màn hình chờ: đổi tab vào thẳng trang, không chờ');
  await dockNav.locator('a[aria-label="Cài đặt"]').click();
  await page.waitForSelector('[data-veil-switch]', { timeout: 3000 });
  ok(await page.locator('[data-veil-switch]').getAttribute('aria-checked') === 'false', 'Tải lại / quay lại: nút gạt vẫn tắt');
  await page.locator('[data-veil-switch]').click();
  ok(await page.locator('[data-veil-switch]').getAttribute('aria-checked') === 'true' && await page.locator('[data-veil-setting] [role=radio]').nth(1).getAttribute('aria-checked') === 'true', 'Bật lại: hiện lại phần chọn giây, vẫn giữ 2 giây');
}
ok(await page.evaluate(() => window.__noReload === 1), 'Chuyển tab không tải lại cả trang (không hiện “Đang tải…” của màn hình khoá)');
await page.evaluate(() => { window.__veilMs = 0; });
await dockNav.locator('a[aria-label="Hôm nay"]').click();
await page.waitForSelector('h1:has-text("Hôm nay")');

// Lướt ngang đổi tab bằng cảm ứng thật (CDP): Hôm nay → Báo cáo → Ngân sách → Cài đặt
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const swipe = async (x0, y0, x1, y1) => {
  const pt = (x, y) => ({ x, y, id: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x0, y0)] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const route = () => new URL(page.url()).pathname.replace('/App-PersonalBudgetManagement', '') || '/';
const swipeGo = async (a, to) => { await swipe(...a); const t0 = Date.now(); while (Date.now() - t0 < 3000 && route() !== to) await page.waitForTimeout(100); return route(); };
const swipeStay = async (a) => { const before = route(); await swipe(...a); await page.waitForTimeout(700); return route() === before; };
const SL = [260, 28, 100, 32], SR = [100, 28, 260, 32]; // lướt trên thanh tiêu đề: sang trái / sang phải
ok(await swipeStay(SR), 'Lướt đổi tab: ở tab đầu (Hôm nay) lướt sang phải không làm gì');
ok(await swipeGo(SL, '/bao-cao/') === '/bao-cao/', 'Lướt sang trái: Hôm nay → Báo cáo');
await page.waitForSelector('h1:has-text("Báo cáo")');
ok(await swipeGo([300, 420, 100, 430], '/ngan-sach/') === '/ngan-sach/', 'Lướt sang trái ngay trên nội dung trang: Báo cáo → Ngân sách');
await page.waitForSelector('h1:has-text("Ngân sách")');
ok(await swipeGo(SL, '/cai-dat/') === '/cai-dat/', 'Lướt sang trái: Ngân sách → Cài đặt');
ok(await swipeStay(SL), 'Lướt đổi tab: ở tab cuối (Cài đặt) lướt sang trái không làm gì');
ok(await swipeGo(SR, '/ngan-sach/') === '/ngan-sach/', 'Lướt sang phải: Cài đặt → Ngân sách');
ok(await swipeGo(SR, '/bao-cao/') === '/bao-cao/', 'Lướt sang phải: Ngân sách → Báo cáo');
ok(await swipeGo(SR, '/') === '/', 'Lướt sang phải: Báo cáo → Hôm nay');
ok(await swipeStay([200, 300, 150, 600]), 'Lướt gần như dọc (cuộn trang) không đổi tab');
ok(await swipeStay([260, 28, 220, 30]), 'Lướt quá ngắn (40px) không đổi tab');
// (Mép trái là cử chỉ “quay lại” của chính trình duyệt nên thử mép phải: trình duyệt không có trang để “tiến”, chỉ còn mã của app có thể đổi tab)
ok(await swipeStay([384, 300, 190, 305]), 'Lướt bắt đầu sát mép màn hình (vùng dành cho cử chỉ của Android) không đổi tab');
// Thẻ chính ở Hôm nay tự xử lý lướt (đổi ngày), không đổi tab
const hero = await page.locator('main section[data-no-swipe]').boundingBox();
await swipe(hero.x + hero.width - 30, hero.y + hero.height - 22, hero.x + 30, hero.y + hero.height - 18);
await page.waitForTimeout(700);
ok(route() === '/' && (await page.locator('[data-back-today]').count()) === 1, 'Lướt trên thẻ “Còn được chi hôm nay”: đổi ngày (hiện nút Về hôm nay), không đổi tab');
await page.locator('[data-back-today]').click();
// Cửa sổ đang mở, ô nhập, vùng cuộn ngang: để yên cho chúng
await page.locator('nav button[aria-label="Nhập nhanh"]').click();
await page.locator('[role=dialog]').waitFor();
ok(await swipeStay([300, 500, 100, 505]), 'Đang mở cửa sổ Nhập nhanh: lướt không đổi tab');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const s = document.createElement('div');
  s.id = '__swScroll'; s.style.cssText = 'position:fixed;left:0;right:0;top:300px;height:60px;overflow-x:auto;background:#ddd;z-index:60';
  s.innerHTML = '<div style="width:900px;height:40px">cuộn ngang</div>';
  const i = document.createElement('input');
  i.id = '__swInput'; i.style.cssText = 'position:fixed;left:10px;top:400px;width:370px;height:40px;z-index:60';
  document.body.append(s, i);
});
ok(await swipeStay([300, 330, 100, 335]), 'Lướt trên vùng cuộn ngang được (bảng, dải chọn): cuộn vùng đó, không đổi tab');
ok(await swipeStay([300, 420, 100, 425]), 'Lướt bắt đầu trên ô nhập liệu: không đổi tab');
await page.evaluate(() => { document.getElementById('__swScroll')?.remove(); document.getElementById('__swInput')?.remove(); });
// Màn hình chờ hiện đúng chiều và mỗi lần một câu khác nhau
await page.evaluate(() => { window.__veilMs = 1000; });
const veilIds = [], dirs = [], centers = [];
let veilOk = true;
for (const [a, to] of [[SL, '/bao-cao/'], [SL, '/ngan-sach/'], [SL, '/cai-dat/'], [SR, '/ngan-sach/'], [SR, '/bao-cao/'], [SR, '/']]) {
  await swipe(...a);
  await page.waitForSelector('[data-route-veil]', { timeout: 2500 });
  const fig = page.locator('[data-veil-quote]');
  veilIds.push(await fig.getAttribute('data-quote-id', { timeout: 300 }));
  dirs.push(await fig.getAttribute('data-dir', { timeout: 300 }));
  if (!(await page.locator('[data-veil-text]').innerText({ timeout: 300 })).trim()) veilOk = false;
  await page.waitForTimeout(550); // hiệu ứng trượt vào đã xong
  const fb = await fig.boundingBox();
  centers.push(fb ? Math.round(fb.x + fb.width / 2) : -1);
  await page.waitForSelector('[data-route-veil]', { state: 'detached', timeout: 4000 });
  if (route() !== to) veilOk = false;
}
ok(veilOk && dirs.join() === '1,1,1,-1,-1,-1', `Màn hình chờ khi lướt: thẻ câu trượt vào đúng phía (${dirs.join(' ')}) và về đúng tab`);
ok(centers.every((c) => Math.abs(c - 195) <= 2), `Màn hình chờ: sau khi trượt vào, thẻ câu nằm đúng giữa màn hình (${centers.join(', ')} / 195)`);
ok(new Set(veilIds).size === veilIds.length, `Màn hình chờ: mỗi lần đổi tab một câu khác nhau (${veilIds.join(', ')})`);
// Tiếng Anh: câu và nguồn đều là tiếng Anh
await lookBtn.click();
await lookPanel.waitFor();
await lookPanel.locator('[data-lang-group]').getByRole('radio', { name: /English/ }).click();
await page.waitForSelector('h1:has-text("Today")');
await page.keyboard.press('Escape');
await swipe(...SL);
await page.waitForSelector('[data-route-veil]', { timeout: 2500 });
const enTxt = await page.locator('[data-veil-text]').innerText({ timeout: 300 });
const enBy = (await page.locator('[data-veil-by]').count()) ? await page.locator('[data-veil-by]').innerText() : '';
const VIL = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;
ok(enTxt.trim().length > 5 && !VIL.test(enTxt) && !VIL.test(enBy), `Tiếng Anh: câu trích dẫn hiện bằng tiếng Anh — “${enTxt.slice(0, 40)}…” ${enBy}`);
await page.waitForSelector('[data-route-veil]', { state: 'detached', timeout: 4000 });
await page.evaluate(() => { window.__veilMs = 0; });
await lookBtn.click();
await lookPanel.waitFor();
await lookPanel.locator('[data-lang-group]').getByRole('radio', { name: /Tiếng Việt/ }).click();
await page.waitForSelector('h1:has-text("Báo cáo")');
await page.keyboard.press('Escape');
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
await cdp.detach();
await dockNav.locator('a[aria-label="Hôm nay"]').click();
await page.waitForSelector('h1:has-text("Hôm nay")');
// Máy tính: thanh bên không còn Tổng hợp năm / Hướng dẫn; một nút Nhập nhanh duy nhất
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(300);
const sideTxt = (await page.locator('aside').innerText()).replace(/\s+/g, ' ');
ok(!/Tổng hợp|Hướng dẫn|Lịch chi|Thông báo/.test(sideTxt) && /Nhập nhanh/.test(sideTxt) && /Cài đặt/.test(sideTxt), `Máy tính: thanh bên chỉ còn Hôm nay · Báo cáo · Ngân sách · Cài đặt + Nhập nhanh, chuông Thông báo ở thanh trên (${sideTxt})`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
ok(await page.locator('ul[aria-label="Cảnh báo chi tiêu"]').count() === 0, 'Hôm nay: không có cảnh báo (nằm trong cửa sổ Thông báo)');
await page.getByRole('link', { name: 'Nhật ký giao dịch' }).click();
await page.waitForSelector('h1:has-text("Nhật ký")');
ok(true, 'Hôm nay: nút kính lúp mở Nhật ký');
await page.getByRole('link', { name: 'Quay lại' }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Nhật ký: nút quay lại về Hôm nay');

// Thông báo: cửa sổ nổi bật/tắt bằng nút chuông (không chuyển tab), đủ cảnh báo, lịch chi sắp tới, nhắc việc, bật thông báo 7 giờ
const bellBtn = page.locator('header button[data-notice-bell]');
const panel = page.locator('[data-notice-panel]');
ok(await panel.count() === 0 && await bellBtn.getAttribute('aria-expanded') === 'false', 'Thông báo: mặc định đang ẩn');
await bellBtn.click();
await panel.waitFor();
await page.waitForTimeout(500);
ok(await page.locator('h1:has-text("Hôm nay")').count() === 1 && /\/$|\/\?today/.test(page.url().replace(BASE, '')) && await bellBtn.getAttribute('aria-expanded') === 'true' && await bellBtn.getAttribute('data-on') === 'true', 'Thông báo: bấm chuông → cửa sổ nổi lên trên trang đang xem (không đổi tab), chuông sáng');
const advUl = panel.locator('ul[aria-label="Cảnh báo chi tiêu"]');
const adv = advUl.locator(':scope > li');
const nAdv = await adv.count();
ok(nAdv > 1 && await advUl.locator('button[aria-expanded]').count() === 0, `Thông báo: hiện đủ ${nAdv} cảnh báo, không cần bấm +n`);
const badgeOf = async () => (await bellBtn.locator('[data-badge]').count()) ? Number(await bellBtn.locator('[data-badge]').getAttribute('data-badge')) : 0;
const badge0 = await badgeOf();
ok(badge0 >= nAdv, `Thông báo: chuông có số chưa đọc ${badge0}`);
const pbox = await panel.boundingBox();
ok(pbox && pbox.x >= 0 && pbox.x + pbox.width <= 390 && pbox.y + pbox.height <= 844, `Thông báo: cửa sổ nằm gọn trong màn hình (${pbox && Math.round(pbox.width)}×${pbox && Math.round(pbox.height)}px)`);
ok(await panel.getByRole('heading', { name: 'Lịch chi sắp tới' }).isVisible() && await panel.getByRole('heading', { name: 'Nhắc việc 14 ngày tới' }).isVisible(), 'Thông báo: có Lịch chi sắp tới và Nhắc việc 14 ngày tới');
const planTxt = await panel.locator('ul[aria-label="Lịch chi sắp tới"]').innerText().catch(() => '');
ok(/\/lần|Hết quỹ/.test(planTxt), `Thông báo: lịch chi sắp tới có mức mỗi lần (${planTxt.split('\n').slice(0, 3).join(' | ')})`);
ok(await panel.locator('[data-push]').count() === 1 && await panel.getByRole('heading', { name: 'Thông báo 7 giờ sáng' }).count() === 1, `Thông báo: có khung bật thông báo 7 giờ sáng (${await panel.locator('[data-push]').getAttribute('data-push')})`);
ok(!/\p{L}/u.test(await panel.locator('[data-push]').locator('xpath=ancestor::section[1]').locator('button').allInnerTexts().then((x) => x.join(''))), 'Nút trong khung thông báo: chỉ có biểu tượng, không có chữ');

// Chạm bên ngoài hoặc bấm chuông lần nữa → ẩn, vẫn ở đúng trang đang xem
await bellBtn.click();
await page.waitForTimeout(300);
ok(await panel.count() === 0 && await page.locator('h1:has-text("Hôm nay")').count() === 1 && await bellBtn.getAttribute('aria-expanded') === 'false', 'Thông báo: bấm chuông lần nữa → ẩn cửa sổ, tiếp tục xem tab đang xem');
await bellBtn.click();
await panel.waitFor();
await page.mouse.click(4, 500);
await page.waitForTimeout(300);
ok(await panel.count() === 0, 'Thông báo: chạm ra ngoài cửa sổ cũng ẩn');
await bellBtn.click();
await panel.waitFor();
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
ok(await panel.count() === 0, 'Thông báo: Esc cũng ẩn');
await bellBtn.click();
await panel.waitFor();
await page.waitForTimeout(400);

// Chạm 1 lần → vì sao + biểu đồ chỉ của danh mục bị cảnh báo; xem chi tiết = đã đọc
const advName = (await adv.first().innerText()).split(':')[0].trim();
ok(await adv.first().getAttribute('data-read') === 'false', 'Thông báo: cảnh báo chưa xem → chưa đọc');
await adv.first().locator('button').first().click();
const why = page.locator('[role=dialog]:has(h3:has-text("Chi theo ngày"))');
await why.waitFor();
await page.waitForTimeout(700);
const whyTicks = await why.locator('.recharts-xAxis .recharts-cartesian-axis-tick').count();
const whyBars = await why.locator('.recharts-bar').count();
ok((await why.innerText()).includes(advName) && whyBars === 1, `Cảnh báo: chạm 1 lần → vì sao "${advName}" + biểu đồ chỉ 1 danh mục (${whyTicks} nhãn, ${whyBars} loại cột)`);
ok(await adv.first().getAttribute('data-read') === 'true' && await badgeOf() === badge0 - 1, `Thông báo: xem chi tiết → tự đánh dấu đã đọc, số trên chuông ${badge0} → ${await badgeOf()}`);
// Các khoản chi hiện sẵn trong cửa sổ, cửa sổ rộng và cao cố định
const nTx = await why.locator('[data-adv-tx]').count();
const whyBox = await why.boundingBox();
ok(nTx > 0 && await why.getByRole('link', { name: 'Xem các khoản chi' }).count() === 0 && await why.getByText(new RegExp(`${nTx} khoản`)).count() > 0, `Cảnh báo: các khoản chi đã lọc hiện sẵn (${nTx} khoản), không cần bấm thêm nút`);
ok(whyBox && whyBox.height >= 0.8 * 844 * 0.88 - 2 && whyBox.width >= 380, `Cảnh báo: cửa sổ lớn, chiều cao cố định (${whyBox && Math.round(whyBox.width)}×${whyBox && Math.round(whyBox.height)}px)`);
ok(await why.getByRole('link', { name: 'Mở Nhật ký' }).count() === 1 && !/\p{L}/u.test(await why.getByRole('link', { name: 'Mở Nhật ký' }).innerText()), 'Cảnh báo: nút “Mở Nhật ký” chỉ có biểu tượng');
await why.getByRole('radio', { name: 'Cả kỳ' }).click();
await page.waitForTimeout(400);
ok(await why.locator('.recharts-xAxis .recharts-cartesian-axis-tick').count() > 7 && await why.locator('[data-week-scroll]').count() === 0, 'Chi tiết cảnh báo: xem được cả kỳ');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
ok(await why.count() === 0 || !(await why.isVisible()), 'Đóng chi tiết cảnh báo bằng Esc');
ok(await panel.count() === 1, 'Đóng chi tiết cảnh báo → quay lại cửa sổ Thông báo (không bị ẩn theo)');
// Không còn nút đánh dấu đã đọc / chưa đọc; sự kiện & lịch chi sắp tới không có đánh dấu đọc
ok(await panel.locator('[data-read-btn], [data-mark-all]').count() === 0, 'Thông báo: không còn nút đánh dấu đã đọc / chưa đọc, cũng không còn “đánh dấu tất cả”');
ok(await panel.locator('[data-plan-day], [data-event-day]').count() > 0 && await panel.locator('[data-plan-day][data-read], [data-event-day][data-read]').count() === 0 && await panel.locator('[data-plan-day], [data-event-day]').evaluateAll((els) => els.every((e) => getComputedStyle(e).filter === 'none')), 'Thông báo: sự kiện và lịch chi sắp tới không có đánh dấu đọc, không bị mờ');
// Đã đọc thì mờ hẳn so với chưa đọc
await page.waitForTimeout(350);
// (Làm mờ bằng filter: hiệu ứng xuất hiện .stagger giữ opacity = 1 nên opacity không dùng được)
const fOf = (l) => l.evaluate((e) => getComputedStyle(e).filter);
const fRead = await fOf(adv.first()), fUnread = await fOf(adv.nth(1));
const fAlpha = Number(/opacity\(([\d.]+)\)/.exec(fRead)?.[1] ?? 1);
ok(fUnread === 'none' && fAlpha <= 0.5, `Thông báo: cảnh báo đã đọc mờ hẳn (${fRead}) so với chưa đọc (${fUnread})`);

// Vuốt để đóng cửa sổ (điện thoại, cảm ứng thật qua CDP): vuốt xuống từ thanh nắm, hoặc từ trái sang phải
const touchBegin = async (x, y) => {
  const c = await ctx.newCDPSession(page);
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const P = (a, b) => ({ x: a, y: b, id: 1 });
  let cx = x, cy = y;
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(x, y)] });
  return {
    to: async (nx, ny, n = 6) => {
      for (let i = 1; i <= n; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [P(cx + ((nx - cx) * i) / n, cy + ((ny - cy) * i) / n)] });
      cx = nx; cy = ny;
    },
    end: async () => {
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await c.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await c.detach();
      await page.waitForTimeout(550);
    },
  };
};
const touchSwipe = async (x0, y0, x1, y1) => { const t = await touchBegin(x0, y0); await t.to(x1, y1); await t.end(); };
const openWhy = async (i) => { await adv.nth(i).locator('button').first().click(); await why.waitFor(); await page.waitForTimeout(500); };
const gone = async (loc) => (await loc.count()) === 0 || !(await loc.isVisible());
const lastAdv = nAdv - 1;
// Cửa sổ chi tiết cảnh báo: vuốt xuống từ thanh nắm → đóng, quay lại cửa sổ Thông báo
await openWhy(lastAdv);
const grabBox = await why.locator('[data-grab]').first().boundingBox();
ok(grabBox && grabBox.width > 300 && grabBox.height >= 12, `Cửa sổ pop-up: thanh nắm trải hết chiều ngang (${grabBox && Math.round(grabBox.width)}×${grabBox && Math.round(grabBox.height)}px)`);
{
  const g0 = await why.boundingBox();
  const t = await touchBegin(grabBox.x + grabBox.width / 2, grabBox.y + 7);
  await t.to(grabBox.x + grabBox.width / 2, grabBox.y + 40);
  const mid = await why.boundingBox();
  ok(mid.y > g0.y + 25, `Cửa sổ pop-up: vuốt xuống từ thanh nắm → cửa sổ chạy theo ngón tay (${Math.round(mid.y - g0.y)}px)`);
  await t.to(grabBox.x + grabBox.width / 2, grabBox.y + 130);
  await t.end();
  ok(await gone(why) && await panel.count() === 1, 'Cửa sổ pop-up: vuốt xuống từ thanh nắm → đóng, trả về cửa sổ Thông báo trước đó');
}
// Vuốt xuống ngắn (chưa đủ) → bật về chỗ cũ, không đóng
await openWhy(lastAdv);
{
  const g0 = await why.boundingBox();
  const gb = await why.locator('[data-grab]').first().boundingBox();
  await touchSwipe(gb.x + gb.width / 2, gb.y + 7, gb.x + gb.width / 2, gb.y + 7 + 22);
  const g1 = await why.boundingBox();
  ok(!(await gone(why)) && Math.abs(g1.y - g0.y) < 1, 'Cửa sổ pop-up: vuốt xuống chưa đủ xa → bật về chỗ cũ, không đóng');
  // Vuốt dọc giữa thân cửa sổ (cuộn) hoặc vuốt xuống từ giữa trang không đóng
  await touchSwipe(g0.x + g0.width / 2, g0.y + g0.height * 0.55, g0.x + g0.width / 2, g0.y + g0.height * 0.55 + 160);
  ok(!(await gone(why)), 'Cửa sổ pop-up: vuốt xuống từ giữa thân cửa sổ (không phải thanh nắm) thì không đóng');
  // Vuốt xuống từ dòng tiêu đề (không phải nút) → đóng
  const hb = await why.locator('header').first().boundingBox();
  await touchSwipe(hb.x + 60, hb.y + hb.height / 2, hb.x + 60, hb.y + hb.height / 2 + 150);
  ok(await gone(why) && await panel.count() === 1, 'Cửa sổ pop-up: vuốt xuống từ dòng tiêu đề cũng đóng');
}
// Vuốt từ trái sang phải trong cửa sổ → đóng
await openWhy(lastAdv);
{
  const row = why.locator('[data-adv-tx]').first();
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const rb = await row.boundingBox();
  const y = rb.y + rb.height / 2;
  await touchSwipe(rb.x + 24, y, rb.x + 24 + 24, y + 2);
  ok(!(await gone(why)), 'Cửa sổ pop-up: vuốt sang phải chưa đủ xa → không đóng');
  await touchSwipe(rb.x + 24, y, rb.x + 24 + 220, y + 6);
  ok(await gone(why) && await panel.count() === 1, 'Cửa sổ pop-up: vuốt từ trái sang phải → đóng, trả về cửa sổ Thông báo');
  // Nút đóng luôn nằm bên phải, cùng hàng tiêu đề, kể cả khi tiêu đề dài xuống dòng
  await openWhy(lastAdv);
  const d = await why.boundingBox();
  const cb = await why.getByRole('button', { name: 'Đóng' }).first().boundingBox();
  ok(cb.x + cb.width >= d.x + d.width - 24, 'Cửa sổ pop-up: nút đóng nằm sát bên phải');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
}
// Cửa sổ Thông báo: vuốt từ trái sang phải → ẩn; chưa đủ xa thì bật về
{
  const hb0 = await panel.getByRole('heading', { name: 'Cảnh báo hôm nay' }).boundingBox();
  const p0 = await panel.boundingBox();
  const t = await touchBegin(hb0.x + 8, hb0.y + hb0.height / 2);
  await t.to(hb0.x + 8 + 34, hb0.y + hb0.height / 2 + 1);
  const mid = await panel.boundingBox();
  ok(mid.x > p0.x + 20, `Thông báo: vuốt sang phải → cửa sổ chạy theo ngón tay (${Math.round(mid.x - p0.x)}px)`);
  await t.to(hb0.x + 8 + 20, hb0.y + hb0.height / 2 + 1);
  await t.end();
  const p1 = await panel.boundingBox();
  ok(p1 && Math.abs(p1.x - p0.x) < 1, 'Thông báo: vuốt sang phải chưa đủ xa → bật về chỗ cũ, vẫn mở');
  await touchSwipe(hb0.x + 8, hb0.y + hb0.height / 2, hb0.x + 8 + 230, hb0.y + hb0.height / 2 + 5);
  ok(await panel.count() === 0 && await bellBtn.getAttribute('aria-expanded') === 'false' && await page.locator('h1:has-text("Hôm nay")').count() === 1, 'Thông báo: vuốt từ trái sang phải → ẩn cửa sổ, quay lại màn hình đang xem');
  await bellBtn.click();
  await panel.waitFor();
  await page.waitForTimeout(450);
  ok(await panel.evaluate((e) => !e.style.translate && !e.style.visibility) && await panel.boundingBox().then((b) => Math.abs(b.x - p0.x) < 1), 'Thông báo: mở lại sau khi vuốt đóng → cửa sổ về đúng chỗ, không bị lệch');
  // Vuốt xuống từ dòng tiêu đề của cửa sổ → ẩn
  const th = await panel.locator('header').first().locator('h2').boundingBox();
  await touchSwipe(th.x + 10, th.y + th.height / 2, th.x + 10, th.y + th.height / 2 + 140);
  ok(await panel.count() === 0, 'Thông báo: vuốt xuống từ dòng tiêu đề → ẩn cửa sổ');
  // Cuộn dọc trong cửa sổ không làm ẩn
  await bellBtn.click();
  await panel.waitFor();
  await page.waitForTimeout(450);
  const p2 = await panel.boundingBox();
  await touchSwipe(p2.x + 60, p2.y + p2.height * 0.6, p2.x + 60, p2.y + p2.height * 0.6 - 120);
  ok(await panel.count() === 1, 'Thông báo: vuốt dọc để cuộn trong cửa sổ thì không ẩn');
  // Cửa sổ Giao diện & ngôn ngữ cũng vuốt sang phải để ẩn
  await page.locator('[data-look-btn]').click();
  await page.locator('[data-look-panel]').waitFor();
  await page.waitForTimeout(450);
  const lb = await page.locator('[data-look-panel] header').first().locator('h2').boundingBox();
  await touchSwipe(lb.x + 8, lb.y + lb.height / 2, lb.x + 8 + 230, lb.y + lb.height / 2 + 4);
  ok(await page.locator('[data-look-panel]').count() === 0, 'Giao diện & ngôn ngữ: vuốt từ trái sang phải → ẩn cửa sổ');
  await bellBtn.click();
  await panel.waitFor();
  await page.waitForTimeout(450);
}

// Xem chi tiết từng cảnh báo = đã đọc; hết thì số trên chuông về 0
for (let i = 0; i < nAdv; i++) {
  if (await adv.nth(i).getAttribute('data-read') === 'true') continue;
  await openWhy(i);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
}
ok(await badgeOf() === 0 && await advUl.locator('[data-read="false"]').count() === 0 && /Đã đọc hết/.test(await panel.innerText()), 'Thông báo: xem hết các cảnh báo → hết số trên chuông, “Đã đọc hết”');
// Trạng thái đã đọc nhớ trên thiết bị: tải lại vẫn giữ
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(await badgeOf() === 0, 'Thông báo: tải lại trang vẫn nhớ đã đọc');
await bellBtn.click();
await panel.waitFor();
ok(await advUl.locator('[data-read="true"]').count() === nAdv, 'Thông báo: mở lại → các cảnh báo vẫn ở trạng thái đã đọc');
// Đổi tab thì cửa sổ tự ẩn; Nhật ký mở từ chi tiết cảnh báo cũng ẩn cửa sổ
await dockNav.locator('a[aria-label="Báo cáo"]').click();
await page.waitForSelector('h1:has-text("Báo cáo")');
ok(await panel.count() === 0, 'Thông báo: chuyển tab → cửa sổ tự ẩn');
// Liên kết cũ /thong-bao/ (từ thông báo đẩy): về Hôm nay và mở cửa sổ Thông báo
await page.goto(`${BASE}/thong-bao/?today=2026-12-14`);
await page.waitForSelector('[data-notice-panel]');
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(await panel.count() === 1, 'Liên kết /thong-bao/ (bấm từ thông báo đẩy) → về Hôm nay và mở cửa sổ Thông báo');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');

// Chuyển ngày bằng nút ‹ ›; biểu đồ Theo danh mục: Có thể chi / Tất cả
const dateLine = () => page.locator('main section:has-text("Còn được chi hôm nay") div:text-matches("^(Thứ|CN)")').first().innerText();
const d0 = await dateLine();
await page.getByRole('button', { name: 'Ngày trước' }).click();
const d1 = await dateLine();
await page.getByRole('button', { name: 'Ngày sau' }).click();
ok(d1 !== d0 && await dateLine() === d0, `Hôm nay: nút ‹ › đổi ngày (${d0} → ${d1} → ${d0})`);
const catCard = page.locator('main section:has(h2:has-text("Theo danh mục"))');
ok(await catCard.getByRole('radio', { name: 'Có thể chi' }).getAttribute('aria-checked') === 'true', 'Theo danh mục: mặc định "Có thể chi"');
const nCan = await catCard.locator('.recharts-xAxis .recharts-cartesian-axis-tick').count();
await catCard.getByRole('radio', { name: 'Tất cả' }).click();
await page.waitForTimeout(500);
const nAll = await catCard.locator('.recharts-xAxis .recharts-cartesian-axis-tick').count();
ok(nAll === 6 && nCan <= nAll, `Theo danh mục: "Có thể chi" ${nCan} mục → "Tất cả" ${nAll} mục`);
await catCard.getByRole('radio', { name: 'Có thể chi' }).click();

// Lịch chi & nhắc việc: là thẻ thứ hai của cửa sổ Nhập nhanh; mở ra là tự cuộn tới hôm nay; đánh dấu ngày → lưu
await page.goto(`${BASE}/lich/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
const calDlg = page.getByRole('dialog', { name: 'Nhập nhanh' });
await calDlg.waitFor();
ok(page.url().includes('/App-PersonalBudgetManagement/') && !page.url().includes('/lich') && await calDlg.locator('[data-sheet-tab="cal"][aria-selected="true"]').count() === 1, 'Lịch cũ (/lich/) → Hôm nay và mở Nhập nhanh ở thẻ Lịch chi');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.locator('nav button[aria-label="Nhập nhanh"]').click();
await calDlg.waitFor();
ok(await calDlg.locator('[data-sheet-tab="tx"][aria-selected="true"]').count() === 1 && await calDlg.getByLabel('Số tiền').count() > 0, 'Nút Nhập nhanh mở thẻ Nhập giao dịch (có ô số tiền)');
{
  const info = (l) => l.evaluate((e) => ({ text: (e.textContent ?? '').trim(), label: e.getAttribute('aria-label'), title: e.getAttribute('title'), bg: getComputedStyle(e).backgroundColor, svg: e.querySelectorAll('svg').length, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));
  const tabTx = calDlg.locator('[data-sheet-tab="tx"]'), tabCal = calDlg.locator('[data-sheet-tab="cal"]');
  const a = await info(tabTx), b = await info(tabCal);
  ok(a.text === '' && b.text === '' && a.svg === 1 && b.svg === 1 && a.label === 'Nhập giao dịch' && b.label === 'Lịch chi' && a.title === a.label && b.title === b.label, 'Thẻ Nhập nhanh: chỉ hiện biểu tượng, tên đầy đủ nằm ở aria-label + title');
  ok(a.bg !== b.bg && a.bg !== 'rgba(0, 0, 0, 0)' && b.bg !== 'rgba(0, 0, 0, 0)', `Thẻ Nhập nhanh: mỗi thẻ một màu riêng (${a.bg} / ${b.bg})`);
  ok(a.w >= 44 && b.w >= 44 && a.h >= 40 && b.h >= 40, `Thẻ Nhập nhanh: vùng chạm đủ lớn (${Math.round(a.w)}×${Math.round(a.h)})`);
}
const hTx = (await calDlg.boundingBox()).height;
// Phần Tiền chi | Tiền thu · Ngày · Số tiền được ghim: cuộn xuống danh mục/ghi chú vẫn luôn thấy
const txBody = calDlg.locator('.scroll-thin.overflow-y-auto').first();
// Màn hình thấp (khung phải cuộn) để kiểm tra phần ghim
const vpTx = page.viewportSize();
await page.setViewportSize({ width: vpTx.width, height: 420 });
await page.waitForTimeout(300);
const txSc = await txBody.evaluate((e) => ({ ch: e.clientHeight, sh: e.scrollHeight }));
await txBody.evaluate((e) => { e.scrollTop = e.scrollHeight; });
await page.waitForTimeout(400);
const txB = await txBody.boundingBox();
const flowB = await calDlg.locator('[role=group][aria-label="Loại giao dịch"]').boundingBox();
const dayB = await calDlg.getByLabel('Ngày', { exact: true }).first().boundingBox();
const amtB = await calDlg.getByLabel('Số tiền', { exact: true }).boundingBox();
const inBody = (b) => b && b.y >= txB.y - 1 && b.y + b.height <= txB.y + txB.height + 1;
ok(txSc.sh > txSc.ch + 100 && inBody(flowB) && inBody(dayB) && inBody(amtB), `Nhập giao dịch: cuộn xuống cuối (${txSc.sh}/${txSc.ch}px) mà Tiền chi | Tiền thu, Ngày, Số tiền vẫn luôn hiện ở đầu khung`);
await calDlg.getByRole('button', { name: 'Tiền thu' }).click();
await page.waitForTimeout(200);
ok(await calDlg.getByRole('button', { name: 'Tiền thu' }).getAttribute('aria-pressed') === 'true' && inBody(await calDlg.getByRole('button', { name: 'Tiền thu' }).boundingBox()), 'Nhập giao dịch: đổi Tiền chi → Tiền thu ngay khi đang cuộn xuống danh mục');
await calDlg.getByRole('button', { name: 'Tiền chi' }).click();
await txBody.evaluate((e) => { e.scrollTop = 0; });
// Điện thoại 330×660: thấy hết danh mục chi ngay, không phải cuộn
await page.setViewportSize({ width: 330, height: 660 });
await page.waitForTimeout(400);
const catFit = await calDlg.evaluate((dlg) => {
  const body = dlg.querySelector('.scroll-thin.overflow-y-auto').getBoundingClientRect();
  const tiles = [...dlg.querySelectorAll('section .grid:not([hidden]) > *')];
  const last = Math.max(...tiles.map((e) => e.getBoundingClientRect().bottom));
  const amt = dlg.querySelector('input[inputmode="numeric"]').getBoundingClientRect();
  return { n: tiles.length, last: Math.round(last), bottom: Math.round(body.bottom), amtW: Math.round(amt.width) };
});
ok(catFit.n >= 10 && catFit.last <= catFit.bottom + 1 && catFit.amtW >= 200, `Nhập nhanh (330×660): thấy hết ${catFit.n} ô danh mục không cần cuộn (ô cuối ${catFit.last} ≤ ${catFit.bottom}), ô số tiền rộng ${catFit.amtW}px`);
// Lướt ngang ngay trong cửa sổ: Tiền chi → Tiền thu → Lịch chi và ngược lại (cảm ứng thật qua CDP)
const flowOn = async () => (await calDlg.getByRole('button', { name: 'Tiền thu' }).getAttribute('aria-pressed')) === 'true' ? 'in' : 'out';
const tabOn = async () => (await calDlg.locator('[data-sheet-tab="cal"]').getAttribute('aria-selected')) === 'true' ? 'cal' : 'tx';
const where = async () => (await tabOn()) === 'cal' ? 'cal' : await flowOn();
const cdpQ = await ctx.newCDPSession(page);
await cdpQ.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const sw = async (x0, y0, x1, y1) => {
  const pt = (x, y) => ({ x, y, id: 1 });
  await cdpQ.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(x0, y0)] });
  for (let i = 1; i <= 8; i++) await cdpQ.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)] });
  await cdpQ.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(450);
};
const SWL = [270, 330, 90, 334], SWR = [90, 330, 270, 334];
const routeBefore = new URL(page.url()).pathname;
const seq = [];
seq.push(await where());                       // out
await sw(...SWL); seq.push(await where());     // in
await sw(...SWL); seq.push(await where());     // cal
await sw(...SWL); seq.push(await where());     // ở cuối: không đổi → cal
await sw(...SWR); seq.push(await where());     // in
await sw(...SWR); seq.push(await where());     // out
ok(seq.join('>') === 'out>in>cal>cal>in>out' && new URL(page.url()).pathname === routeBefore, `Nhập nhanh: lướt trái Tiền chi → Tiền thu → Lịch chi, lướt phải đi ngược lại, cuối dãy không đổi (${seq.join(' > ')}), không đổi tab trang`);
const amtIn = await calDlg.getByLabel('Số tiền', { exact: true }).boundingBox();
await sw(amtIn.x + amtIn.width - 20, amtIn.y + amtIn.height / 2, amtIn.x + 20, amtIn.y + amtIn.height / 2 + 4);
const vOnly = [await where()];
await sw(150, 300, 200, 470); vOnly.push(await where());
ok(vOnly.join() === 'out,out', 'Nhập nhanh: lướt bắt đầu trên ô nhập hoặc lướt chéo/dọc thì không đổi mục');
// Ở bước đầu (Tiền chi) lướt từ trái sang phải không còn bước trước → đóng cửa sổ; vuốt xuống từ thanh nắm cũng đóng
const reopenQuick = async () => { await page.locator('nav button[aria-label="Nhập nhanh"]').click(); await calDlg.waitFor(); await page.waitForTimeout(600); };
await sw(...SWR);
await page.waitForTimeout(200);
ok(!(await calDlg.isVisible()), 'Nhập nhanh: ở bước đầu lướt từ trái sang phải → đóng cửa sổ');
await reopenQuick();
ok(await where() === 'out' && await calDlg.evaluate((e) => !e.style.translate), 'Nhập nhanh: mở lại sau khi vuốt đóng → cửa sổ về đúng chỗ');
{
  const gb = await calDlg.locator('[data-grab]').first().boundingBox();
  await sw(gb.x + gb.width / 2, gb.y + 7, gb.x + gb.width / 2 + 3, gb.y + 7 + 130);
  await page.waitForTimeout(200);
  ok(!(await calDlg.isVisible()), 'Nhập nhanh: vuốt xuống từ thanh nắm → đóng cửa sổ');
  await reopenQuick();
}
await cdpQ.send('Emulation.setTouchEmulationEnabled', { enabled: false });
await cdpQ.detach();

// Điện thoại 330×670 (màn hình thật): thấy luôn cả ô ghi chú, không cần cuộn
await page.setViewportSize({ width: 330, height: 670 });
await page.waitForTimeout(400);
const fit670 = await calDlg.evaluate((dlg) => {
  const body = dlg.querySelector('.scroll-thin.overflow-y-auto');
  const note = dlg.querySelector('input[placeholder="Chưa nhập (tuỳ chọn)"]').getBoundingClientRect();
  return { sh: body.scrollHeight, ch: body.clientHeight, noteBottom: Math.round(note.bottom), bodyBottom: Math.round(body.getBoundingClientRect().bottom) };
});
const noteTop = (await calDlg.getByLabel('Ghi chú', { exact: true }).boundingBox()).y;
const amtTop = (await calDlg.getByLabel('Số tiền', { exact: true }).boundingBox()).y;
ok(noteTop < amtTop, `Nhập nhanh: ô ghi chú nằm trên ô nhập số tiền (ghi chú y=${Math.round(noteTop)} < số tiền y=${Math.round(amtTop)})`);
ok(fit670.sh <= fit670.ch + 1 && fit670.noteBottom <= fit670.bodyBottom, `Nhập nhanh (330×670): thấy luôn ô ghi chú không cần cuộn (nội dung ${fit670.sh} ≤ khung ${fit670.ch}px; ô ghi chú dưới cùng ${fit670.noteBottom} ≤ ${fit670.bodyBottom})`);
await page.setViewportSize({ width: 330, height: 660 });
await page.waitForTimeout(300);

// Gợi ý ghi chú theo danh mục; điện thoại: bấm ô ghi chú → nhảy lên trên cùng, chỉ còn ghi chú + gợi ý
const noteIn = calDlg.getByLabel('Ghi chú', { exact: true });
const tileOn = async (name) => (await calDlg.locator('section button[aria-pressed]').filter({ hasText: name }).first().getAttribute('aria-pressed')) === 'true';
const amountVal = async () => calDlg.getByLabel('Số tiền', { exact: true }).inputValue();
await calDlg.locator('section button[aria-pressed]').filter({ hasText: 'Ăn uống' }).first().click();
await noteIn.click();
await page.waitForTimeout(400);
const dB = await calDlg.boundingBox();
const nB = await noteIn.boundingBox();
const onlyNote = !(await calDlg.locator('[data-sheet-tab="tx"]').isVisible()) && !(await calDlg.getByLabel('Số tiền', { exact: true }).isVisible())
  && !(await calDlg.locator('[role=group][aria-label="Loại giao dịch"]').isVisible())
  && !(await calDlg.locator('section[aria-labelledby]').first().isVisible()) && !(await calDlg.getByRole('button', { name: /Nhập khoản chi/ }).isVisible());
ok(onlyNote && nB.y - dB.y < 48 && await calDlg.locator('[data-note-done]').isVisible(), `Nhập nhanh (điện thoại): bấm ô ghi chú → ô ghi chú nhảy lên trên cùng (cách đỉnh ${Math.round(nB.y - dB.y)}px), ẩn tiêu đề/số tiền/danh mục/nút lưu`);
const idleSug = await calDlg.locator('[data-sug-cat]').count();
const idleAmt = await calDlg.locator('[data-sug-amt]').count();
ok(idleSug > 0 && idleAmt > 0 && /chưa nhập số tiền/.test(await calDlg.locator('[data-note-ctx]').innerText()), `Chế độ ghi chú: chưa gõ gì + chưa nhập số tiền → vẫn có gợi ý, kèm số tiền (${idleSug} nhóm, ${idleAmt} số tiền)`);
await noteIn.fill('an sang');
await page.waitForTimeout(300);
const sug = calDlg.locator('[data-note-suggest]');
const groupsTxt = await calDlg.locator('[data-sug-cat]').evaluateAll((els) => els.map((e) => e.getAttribute('data-sug-cat')));
const firstSug = await calDlg.locator('[data-sug-cat="Ăn uống"] [data-sug]').first().innerText();
const firstAmt = (await calDlg.locator('[data-sug-cat="Ăn uống"] [data-sug-amt]').first().innerText()).trim();
ok(await sug.isVisible() && groupsTxt[0] === 'Ăn uống' && groupsTxt.includes('Hẹn hò') && /Ăn Sáng/i.test(firstSug), `Gợi ý ghi chú: gõ “an sang” (không dấu) khi chọn Ăn uống → danh mục đang chọn đứng đầu, danh mục khác ở sau (${groupsTxt.join(', ')}; “${firstSug.slice(0, 28)}”)`);
await calDlg.locator('[data-sug-cat="Ăn uống"] [data-sug]').first().click();
await page.waitForTimeout(300);
ok(/^Ăn Sáng/i.test(await noteIn.inputValue()) && await sug.count() === 0 && await tileOn('Ăn uống') && await calDlg.locator('[data-sheet-tab="tx"]').isVisible(), 'Gợi ý ghi chú: chạm một gợi ý → điền ghi chú, thoát chế độ ghi chú (hiện lại form), giữ nguyên danh mục');
ok(await amountVal() === firstAmt, `Gợi ý ghi chú: chưa nhập số tiền → chọn gợi ý điền luôn số tiền (${firstAmt} → ô số tiền “${await amountVal()}”)`);
const amountKept = await amountVal();
await noteIn.fill('an sang');
await page.waitForTimeout(300);
ok(await calDlg.locator('[data-sug-amt]').count() === 0 && /đ/.test(await calDlg.locator('[data-note-ctx]').innerText()), 'Gợi ý ghi chú: đã có số tiền → gợi ý không kèm số tiền');
await calDlg.locator('[data-sug-cat="Hẹn hò"] [data-sug]').first().click();
await page.waitForTimeout(300);
ok(await tileOn('Hẹn hò') && !(await tileOn('Ăn uống')) && /Lạch Tray/i.test(await noteIn.inputValue()) && await amountVal() === amountKept, 'Gợi ý ghi chú: chạm gợi ý của danh mục khác → tự chuyển sang danh mục đó, số tiền đã nhập giữ nguyên');
await noteIn.fill('xyzkhongco');
await page.waitForTimeout(200);
ok(await calDlg.locator('[data-sug]').count() === 0 && await calDlg.locator('[data-note-suggest]').isVisible(), 'Gợi ý ghi chú: gõ chữ chưa từng nhập → không có gợi ý nào (chỉ báo “cứ gõ ghi chú mới”)');
await noteIn.fill('Mua đồ test');
await calDlg.locator('[data-note-done]').click();
await page.waitForTimeout(300);
ok(await noteIn.inputValue() === 'Mua đồ test' && await calDlg.locator('[data-sheet-tab="tx"]').isVisible() && await calDlg.locator('[data-note-suggest]').count() === 0, 'Nút Xong: thoát chế độ ghi chú, giữ chữ đã gõ');
await noteIn.fill('');
await calDlg.locator('[data-note-done]').click();
await calDlg.getByRole('button', { name: 'Xoá số tiền' }).click();
await page.waitForTimeout(200);
await page.setViewportSize(vpTx);
await page.waitForTimeout(300);
await calDlg.locator('[data-sheet-tab="cal"]').click();
await page.waitForTimeout(700);
const hCal = (await calDlg.boundingBox()).height;
ok(Math.abs(hTx - hCal) < 1 && await calDlg.getByLabel('Số tiền').isVisible() === false, `Chuyển thẻ Nhập giao dịch → Lịch chi: khung không đổi cỡ (${Math.round(hTx)} → ${Math.round(hCal)}px)`);
const todayRow = calDlg.locator('[data-cal-today]');
const trBox = await todayRow.boundingBox();
const dlgBox = await calDlg.boundingBox();
ok(trBox && dlgBox && trBox.y > dlgBox.y && trBox.y + trBox.height < dlgBox.y + dlgBox.height, `Cửa sổ lịch tự cuộn tới hôm nay (hàng hôm nay y=${trBox && Math.round(trBox.y)}, cửa sổ ${dlgBox && Math.round(dlgBox.y)}–${dlgBox && Math.round(dlgBox.y + dlgBox.height)})`);
// Kỳ + ngân sách đi kèm luôn hiện (kể cả khi cuộn); tiêu đề cột cùng một hàng; Thứ 7/CN chữ đỏ; ô nhắc việc để trống
const calBody = calDlg.locator('.scroll-thin.overflow-y-auto').first();
const calHead = calDlg.locator('[data-cal-head]');
const colHead = calDlg.locator('[data-cal-colhead]');
const [hb, cbx, chb] = [await calHead.boundingBox(), await calBody.boundingBox(), await colHead.boundingBox()];
ok(hb && cbx && chb && Math.abs(hb.y - cbx.y) <= 3 && chb.y >= hb.y + hb.height - 6 && trBox.y >= chb.y + chb.height - 2, `Lịch chi: hàng Kỳ + tiêu đề cột dính ở đầu, hàng hôm nay nằm ngay dưới và không bị che (Kỳ ${Math.round(hb?.y ?? 0)}, cột ${Math.round(chb?.y ?? 0)}, hôm nay ${Math.round(trBox.y)})`);
await calBody.evaluate((e) => { e.scrollTop = e.scrollHeight; });
await page.waitForTimeout(400);
const hb2 = await calHead.boundingBox();
const headTxt = await calHead.innerText();
ok(hb2 && Math.abs(hb2.y - cbx.y) <= 3 && /Kỳ 11\/2026/.test(headTxt) && /\d+ lần · .+\/lần/.test(headTxt) && await calDlg.locator('[data-cal-colhead]').isVisible(), `Lịch chi: cuộn xuống cuối vẫn thấy Kỳ và ngân sách đi kèm (${headTxt.replace(/\n/g, ' · ').slice(0, 80)})`);
const ys = await colHead.locator(':scope > span').evaluateAll((es) => es.map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); }));
ok(ys.length >= 3 && Math.max(...ys) - Math.min(...ys) <= 1, `Lịch chi: tiêu đề Ngày · danh mục · Nhắc việc cùng nằm trên một hàng (${ys.join(',')})`);
// Trình duyệt trả màu dạng lab()/oklch() nên đổi về RGB bằng canvas rồi mới so sánh
const rgbOf = async (sel) => page.evaluate((q) => {
  const el = document.querySelector(q); const x = document.createElement('canvas').getContext('2d');
  x.fillStyle = getComputedStyle(el).color; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
}, sel);
const isRed = ([r, g, b]) => r >= 180 && g <= 90 && b <= 90;
const dayCol = [await rgbOf('[data-cal-day="2026-12-19"] b'), await rgbOf('[data-cal-day="2026-12-20"] b'), await rgbOf('[data-cal-day="2026-12-21"] b'), await rgbOf('[data-cal-day="2026-12-19"] > span:first-child > span'), await rgbOf('[data-cal-day="2026-12-20"] > span:first-child > span'), await rgbOf('[data-cal-day="2026-12-21"] > span:first-child > span')];
ok(isRed(dayCol[0]) && isRed(dayCol[1]) && !isRed(dayCol[2]) && isRed(dayCol[3]) && isRed(dayCol[4]) && !isRed(dayCol[5]), `Lịch chi: ngày và thứ của Thứ 7, Chủ nhật chữ đỏ (${dayCol[0]} / ${dayCol[1]}), ngày thường không đỏ (${dayCol[2]})`);
ok(!(await calDlg.locator('input[aria-label^="Sự kiện"]').first().getAttribute('placeholder')), 'Lịch chi: ô nhắc việc để trống, không còn chữ “Nhắc việc…”');
await calBody.evaluate((e) => { e.scrollTop = 0; });
await page.waitForTimeout(300);
const friendBox = page.getByLabel('Bạn bè & hiếu hỉ 20/12', { exact: true });
await friendBox.click();
await page.waitForTimeout(500);
ok(await friendBox.isChecked(), 'Lịch: chạm ô Bạn bè 20/12 → đã đánh dấu');
await waitPending(0);
ok(/^2026-12-20,[01],[01],1,/m.test(await fileText('calendar.csv')), 'Lịch: đánh dấu Bạn bè 20/12 → lưu calendar.csv');
ok(await calDlg.getByText(/^1 lần · .+\/lần$/).count() > 0, 'Lịch: khoản theo lịch hiện số lần · mức mỗi lần');
await friendBox.click();
await page.waitForTimeout(500);
await waitPending(0);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.goto(`${BASE}/luu-tru/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
ok(true, 'Lưu trữ Kỳ 10 đã bỏ: đường dẫn cũ về Hôm nay');

// Hướng dẫn: sửa "Lần chi tới"; khoản "bất cứ lúc nào" xem riêng dưới biểu đồ Hôm nay
await page.goto(`${BASE}/huong-dan/?today=2026-12-14`);
await page.waitForSelector('h1');
// Thứ tự danh mục trong Nhập nhanh: mặc định theo đề xuất, chỉnh được ở Hướng dẫn
const qoNames = async () => page.locator('[data-qo]').evaluateAll((es) => es.map((e) => e.getAttribute('data-qo')));
const wantOut = ['Ăn uống', 'Hẹn hò', 'Bạn bè & hiếu hỉ', 'Sinh hoạt & cá nhân', 'Xe & đi lại', 'Nhà & điện nước', 'Cước & ứng dụng', 'Dịp đặc biệt'];
let qo = await qoNames();
ok(wantOut.every((n, i) => qo[i] === n) && qo.slice(8, 11).join('|').startsWith('Khác'), `Hướng dẫn: thứ tự mặc định theo đề xuất (${qo.slice(0, 11).join(' → ')})`);
const tilesOut = async () => { await page.locator('nav button[aria-label="Nhập nhanh"]').click(); const d = page.getByRole('dialog', { name: 'Nhập nhanh' }); await d.waitFor(); await page.waitForTimeout(500); const r = await d.locator('div.stagger:visible button[aria-pressed]').evaluateAll((es) => es.map((e) => e.textContent.trim())); await page.keyboard.press('Escape'); await page.waitForTimeout(450); return r; };
let tl = await tilesOut();
ok(wantOut.every((n, i) => tl[i] === n), `Nhập nhanh: các ô danh mục xếp theo đề xuất (${tl.slice(0, 4).join(' → ')}…)`);
await page.getByRole('button', { name: 'Đưa Hẹn hò lên' }).click();
await page.waitForTimeout(300);
qo = await qoNames();
tl = await tilesOut();
ok(qo[0] === 'Hẹn hò' && tl[0] === 'Hẹn hò' && tl[1] === 'Ăn uống', 'Hướng dẫn: đưa Hẹn hò lên đầu → Nhập nhanh cũng đổi theo');
await page.locator('[data-quick-reset]').click();
await page.waitForTimeout(300);
ok((await qoNames())[0] === 'Ăn uống', 'Hướng dẫn: “Đặt lại theo đề xuất” trả về thứ tự mặc định');
await page.locator('li:has(select[aria-label="Lần chi tới Ăn uống"]) button[aria-expanded]').click();
const foodSpend = page.getByLabel('Lần chi tới Ăn uống', { exact: true });
ok(await foodSpend.inputValue() === 'daily' && await page.getByLabel('Lần chi tới Sinh hoạt & cá nhân', { exact: true }).inputValue() === 'anytime', 'Hướng dẫn: Ăn uống hằng ngày, Sinh hoạt bất cứ lúc nào (mặc định)');
await foodSpend.selectOption('anytime');
await waitPending(0);
ok(/^6,Ăn uống,.*,anytime\r?$/m.test(await fileText('categories.csv')), 'Hướng dẫn: đổi Lần chi tới → lưu cột spend trong categories.csv');
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('h1:has-text("Hôm nay")');
await page.locator('main section:has(h2:has-text("Theo danh mục"))').getByRole('radio', { name: 'Tất cả' }).click();
await page.waitForTimeout(500);
const anyBox = page.locator('main section:has(h2:has-text("Theo danh mục"))');
const onPhone = await page.evaluate(() => window.innerWidth < 768);
ok((await anyBox.innerText()).includes('tính cả kỳ') === !onPhone, `Hôm nay: Ăn uống đổi sang "bất cứ lúc nào" → vẽ trong biểu đồ, chú thích "tính cả kỳ" ${onPhone ? 'đã bỏ trên điện thoại' : 'hiện trên máy tính'}`);
await page.goto(`${BASE}/huong-dan/?today=2026-12-14`);
await page.waitForSelector('h1');
await page.locator('li:has(select[aria-label="Lần chi tới Ăn uống"]) button[aria-expanded]').click();
await page.getByLabel('Lần chi tới Ăn uống', { exact: true }).selectOption('daily');
await waitPending(0);

// 7d. Điện thoại nằm ngang (844×390, màn hình cảm ứng): thanh điều hướng dọc bên trái, vẫn dùng danh sách gọn
const ctxL = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
await ctxL.addInitScript(() => { window.__noTour = true; window.__veilMs = 0; });
const pl = await ctxL.newPage();
pl.on('pageerror', (e) => errs.push(e.message));
await pl.goto(`${BASE}/?today=2026-12-14`);
await pl.getByLabel(/Tài khoản GitHub/).fill('me');
await pl.getByLabel(/Fine-grained token/).fill('test-token');
await pl.getByLabel(/PIN mới/).fill('1234');
await pl.getByRole('button', { name: 'Nâng cao' }).click();
await pl.getByLabel(/API URL/).fill(API);
await pl.getByRole('button', { name: 'Kết nối' }).click();
await pl.waitForSelector('h1:has-text("Hôm nay")');
const railW = await pl.locator('aside').evaluate((e) => getComputedStyle(e).display === 'none' ? 0 : e.getBoundingClientRect().width);
ok(railW > 0 && railW < 90, `Nằm ngang: thanh điều hướng dọc gọn (${Math.round(railW)}px)`);
await checkPages(pl, 'Nằm ngang 844×390');
await pl.goto(`${BASE}/ngan-sach/?today=2026-12-14`);
await pl.waitForSelector('h1');
ok((await pl.locator('[data-plan-table] thead th').count()) === 3, 'Nằm ngang: Ngân sách dùng bảng gọn 3 cột như điện thoại');
await pl.locator('aside button[title="Nhập nhanh"]').click();
const dlg = pl.locator('[role=dialog]');
await dlg.waitFor();
await pl.waitForTimeout(500);
const box = await dlg.boundingBox();
ok(box && box.y >= 0 && box.y + box.height <= 390 + 1, `Nằm ngang: khung nhập giao dịch nằm gọn trong màn hình (${box && Math.round(box.height)}px)`);
await ctxL.close();

// 8. Trình duyệt ẩn danh mới: không có token → không thấy dữ liệu
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
await p2.goto(`${BASE}/nhat-ky/`);
await p2.waitForTimeout(1200);
const body2 = await p2.locator('body').innerText();
ok(!body2.includes('Lương') && !body2.includes('Ăn uống') && body2.includes('Kết nối kho dữ liệu'), 'Ẩn danh: chỉ thấy màn hình kết nối');
await ctx2.close();

ok(errs.length === 0, `Không có lỗi JS (${errs.join(' | ') || 'ok'})`);
await browser.close();
console.log(fails ? `\n${fails} kiểm tra THẤT BẠI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
