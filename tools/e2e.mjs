// Kiểm thử đầu-cuối trên trình duyệt thật (Edge) + máy chủ giả lập GitHub. Khởi động lại mock trước khi chạy.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = 'http://localhost:8787';
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const adminLog = async () => (await fetch(`${API}/__admin/log`)).json();
const fileText = async (p) => (await fetch(`${API}/__admin/file?path=${encodeURIComponent(p)}`)).text();
const put = (path, content) => fetch(`${API}/__admin/put`, { method: 'POST', body: JSON.stringify({ path, content }) });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));

async function setup() {
  await page.goto(`${BASE}/?today=2026-12-14`);
  ok(!(await page.locator('body').innerText()).includes('Được chi hôm nay'), 'Chưa có token: không thấy dữ liệu');
  await page.getByLabel(/Tài khoản GitHub/).fill('me');
  await page.getByLabel(/Fine-grained token/).fill('test-token');
  await page.getByLabel(/PIN mới/).fill('1234');
  await page.getByRole('button', { name: 'Nâng cao' }).click();
  await page.getByLabel(/API URL/).fill(API);
  await page.getByRole('button', { name: 'Kết nối' }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
}
const addTx = async (amount, cat, note) => {
  await page.locator('nav button[aria-label="Nhập giao dịch"]').click();
  await page.getByLabel('Số tiền', { exact: true }).fill(amount);
  await page.getByRole('button', { name: cat, exact: true }).click();
  if (note) await page.getByPlaceholder('Ăn trưa, xăng…').fill(note);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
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
await waitPending(0);
let f = await fileText('transactions/2026-11.csv');
ok(f.includes('E2E cà phê') && f.includes(',35000,'), 'Thêm "35k" → ghi 35000 vào CSV trên GitHub');
ok(f.trim().split('\n').length === before + 1, 'Thêm đúng 1 dòng');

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

// 5. Tải lại: khoá PIN, sai PIN, đúng PIN
await page.goto(`${BASE}/?today=2026-12-14`);
await page.waitForSelector('text=Nhập PIN');
ok(!(await page.locator('body').innerText()).includes('Được chi hôm nay'), 'Tải lại: bị khoá bởi PIN, chưa lộ dữ liệu');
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
await page.getByText('E2E cà phê').first().click();
await page.getByLabel('Số tiền', { exact: true }).fill('50k');
await page.getByRole('button', { name: 'Lưu', exact: true }).click();
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(f.includes('E2E cà phê') && f.includes(',50000,'), 'Sửa giao dịch → 50000');
page.once('dialog', (d) => d.accept());
await page.getByText('E2E xung đột').first().click();
await page.getByRole('button', { name: 'Xoá' }).click();
await waitPending(0);
f = await fileText('transactions/2026-11.csv');
ok(!f.includes('E2E xung đột'), 'Xoá giao dịch');

// 7. Đổi tên danh mục = 1 commit
const logBefore = (await adminLog()).filter((l) => l.startsWith('COMMIT')).length;
await page.locator('nav button:has-text("Thêm")').click();
await page.locator('a[href="/App-PersonalBudgetManagement/huong-dan/"]:visible').click();
const name = page.getByLabel('Tên danh mục Khác', { exact: true });
await name.fill('Khác (đã đổi)');
page.once('dialog', (d) => d.accept());
await page.getByRole('button', { name: 'Đổi tên' }).click();
await page.waitForTimeout(2500);
const commits = (await adminLog()).filter((l) => l.startsWith('COMMIT'));
ok(commits.length === logBefore + 1, `Đổi tên danh mục = đúng 1 commit (${commits.at(-1)})`);
f = await fileText('transactions/2026-11.csv');
ok(f.includes('Khác (đã đổi)') && !/,Khác,/.test(f), 'Giao dịch đã đổi tên danh mục');
ok((await fileText('budgets.csv')).includes('Khác (đã đổi)'), 'Ngân sách đã đổi tên danh mục');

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
