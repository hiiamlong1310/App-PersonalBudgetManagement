// E2E riêng cho Báo cáo trên điện thoại: Tiền của bạn, Đường hết nợ, tiền giữ hộ. Tự bật máy giả lập GitHub riêng (cổng 8791) nên chạy song song được với các bộ khác.
// Chạy: serve-out (4173) đang bật, rồi `MSYS_NO_PATHCONV=1 node tools/e2e-report.mjs [thư-mục-dữ-liệu]`.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const PORT = 8791, API = `http://localhost:${PORT}`;
const mock = spawn(process.execPath, ['tools/mock-github.mjs', process.argv[2] ?? '../finance-data', String(PORT)], { stdio: 'ignore' });
process.on('exit', () => mock.kill());
for (let i = 0; i < 50; i++) { if (await fetch(`${API}/__admin/log`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const fileText = async (p) => (await fetch(`${API}/__admin/file?path=${encodeURIComponent(p)}`)).text();
const hnm = async (loc) => Number((await loc.innerText()).replace(/[^\d−-]/g, '').replace('−', '-') || 0);
const overflow = (pg) => pg.evaluate(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
const errs = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });

// Báo cáo trên điện thoại 330×670: Tiền của bạn, Đường hết nợ, tiền giữ hộ
const ctxR = await browser.newContext({ viewport: { width: 330, height: 670 }, isMobile: true, hasTouch: true });
await ctxR.addInitScript(() => { window.__noTour = true; window.__veilMs = 0; });
const pr = await ctxR.newPage();
pr.on('pageerror', (e) => errs.push(e.message));
pr.on('dialog', (d) => d.accept());
await pr.goto(`${BASE}/bao-cao/?today=2026-12-14`);
await pr.getByLabel(/Tài khoản GitHub/).fill('me');
await pr.getByLabel(/Fine-grained token/).fill('test-token');
await pr.getByLabel(/PIN mới/).fill('1234');
await pr.getByRole('button', { name: 'Nâng cao' }).click();
await pr.getByLabel(/API URL/).fill(API);
await pr.getByRole('button', { name: 'Kết nối' }).click();
await pr.waitForSelector('[data-own-card]');
await pr.waitForTimeout(900);
/** Chờ tới khi file trên máy chủ giả lập thoả điều kiện (đồng bộ xong). */
const untilFile = async (path, test, ms = 9000) => {
  const t0 = Date.now();
  let s = await fileText(path);
  while (!test(s) && Date.now() - t0 < ms) { await pr.waitForTimeout(150); s = await fileText(path); }
  return s;
};
const others = async () => (await Promise.all(['categories.csv', 'budgets.csv', 'transactions/2026-11.csv'].map(fileText))).join('\n----\n');
const rk = (k) => hnm(pr.locator(`[data-k="${k}"]`));
const rdlg = pr.getByRole('dialog', { name: 'Lịch sử theo ngày' });
const own0 = await rk('own'), perDay0 = await rk('per-day');
ok(own0 > 0 && perDay0 >= 0 && await pr.locator('[data-verdict="own"]').count() === 1, `Tiền của bạn: còn ${own0}, tiêu được ${perDay0}/ngày, có một câu kết luận`);
const ownCard = pr.locator('main section:has([data-own-card])');
await ownCard.getByRole('button', { name: 'Giải thích' }).click();
await pr.locator('[data-own-steps]').waitFor();
{
  const txt = await pr.locator('[data-own-steps]').innerText();
  const num = (re) => Number((txt.match(re)?.[1] ?? '0').replace(/,/g, ''));
  const base = num(/Số dư sổ\s+([\d,]+)/), later = num(/− Đã ghi cho ngày sau\s+([\d,]+)/), fix = num(/− Cố định còn phải trả\s+([\d,]+)/), debtLeft = num(/− Nợ còn phải trả\s+([\d,]+)/), nDay = num(/÷ Số ngày còn lại\s+(\d+)/);
  const close = await hnm(pr.locator('[data-flow-amount="close"]'));
  ok(base === own0 && base - later === close, `Tiền của bạn: số dư sổ hôm nay (${base}) trừ khoản đã ghi cho ngày sau (${later}) = Cuối kỳ của Dòng tiền (${close})`);
  ok(nDay === 11 && Math.max(0, Math.floor((base - later - fix - debtLeft) / nDay)) === perDay0, `Tiền của bạn: nút Giải thích hiện từng bước tính, cộng lại đúng ${perDay0}/ngày`);
}
await ownCard.getByRole('button', { name: 'Giải thích' }).click();
await pr.locator('[data-own-chart]').click();
await rdlg.waitFor();
await pr.waitForTimeout(400);
const lastEnd = await hnm(rdlg.locator('[data-day-end]').first());
ok(/Tiền của bạn/.test(await rdlg.innerText()) && lastEnd === own0, `Tiền của bạn: chạm biểu đồ → Lịch sử theo ngày, số cuối ngày gần nhất = tiền của bạn (${lastEnd})`);
await pr.keyboard.press('Escape');
await pr.waitForTimeout(450);
await pr.locator('[data-stat="per-day"]').click();
await rdlg.waitFor();
ok(/Chi linh động/.test(await rdlg.innerText()), 'Tiền của bạn: chạm “Tiêu được/ngày” → lịch sử Chi linh động');
await pr.keyboard.press('Escape');
await pr.waitForTimeout(450);
// Đường hết nợ: thêm – sửa – xoá; chỉ ghi balances.csv
const rest0 = await others();
await pr.locator('[data-debt-add]').click();
await pr.locator('[data-balance-form]').waitFor();
await pr.waitForTimeout(350);
await pr.locator('[data-balance-save]').click();
ok(await pr.locator('[data-balance-form]').isVisible() && await pr.getByRole('alert').filter({ hasText: 'Nhập tên' }).count() === 1, 'Đường hết nợ: bỏ trống tên → báo lỗi, không lưu');
const saveB = pr.locator('[data-balance-save]');
const sb = await saveB.boundingBox();
ok(sb && sb.y + sb.height <= 670 && sb.height >= 44, `Đường hết nợ: nút Lưu nằm trong màn hình 330×670 (đáy ${sb && Math.round(sb.y + sb.height)}px)`);
await pr.locator('[data-balance-form] input').nth(0).fill('E2E thẻ');
await pr.locator('[data-balance-form] input').nth(1).fill('12.5tr');
await pr.locator('[data-balance-form] input[type=date]').fill('2027-02-15');
await saveB.click();
let bal = await untilFile('balances.csv', (s) => /E2E thẻ/.test(s));
ok(/debt,E2E thẻ,12500000,2027-02-15/.test(bal), 'Đường hết nợ: thêm khoản nợ → ghi vào balances.csv');
ok(await rk('debt-total') === 12500000 && await pr.locator('[data-verdict="debt"]').count() === 1, 'Đường hết nợ: hiện tổng còn nợ và câu kết luận tới hạn');
await pr.waitForTimeout(400);
await pr.locator('[data-balance="E2E thẻ"] button').click();
await pr.locator('[data-balance-form]').waitFor();
await pr.waitForTimeout(350);
await pr.locator('[data-balance-form] input').nth(1).fill('10tr');
await saveB.click();
bal = await untilFile('balances.csv', (s) => /E2E thẻ,10000000/.test(s));
ok(/E2E thẻ,10000000,2027-02-15/.test(bal) && (bal.match(/E2E thẻ/g) ?? []).length === 1 && await rk('debt-total') === 10000000, 'Đường hết nợ: sửa số còn nợ → cập nhật đúng dòng cũ');
await pr.waitForTimeout(400);
await pr.locator('[data-balance="E2E thẻ"] button').click();
await pr.locator('[data-balance-form]').waitFor();
await pr.waitForTimeout(350);
await pr.getByRole('dialog').getByRole('button', { name: 'Xoá', exact: true }).click();
bal = await untilFile('balances.csv', (s) => !/E2E thẻ/.test(s));
ok(!/E2E thẻ/.test(bal) && await pr.locator('[data-balance]').count() === 0, 'Đường hết nợ: xoá khoản nợ → mất khỏi danh sách và balances.csv');
ok(await others() === rest0, 'Đường hết nợ: không đụng tới danh mục, ngân sách, giao dịch');
await pr.waitForTimeout(450);
// Tiền giữ hộ: hai danh mục có sẵn trong app, không ghi vào categories.csv; không tính là tiền của bạn hay thu nhập
const cats0 = await fileText('categories.csv');
const resultOf = () => pr.locator('[data-k="result"]').innerText();
const res0 = await resultOf();
const inc0 = await pr.locator('[data-flow-amount="income"]').innerText();
const quick = async (tab, cat, amount) => {
  await pr.locator('nav button[aria-label="Nhập nhanh"]').click();
  const d = pr.getByRole('dialog', { name: 'Nhập nhanh' });
  await d.waitFor();
  await pr.waitForTimeout(450);
  if (tab === 'in') await d.getByRole('button', { name: 'Tiền thu', exact: true }).click();
  await d.getByLabel('Số tiền', { exact: true }).fill(amount);
  await d.getByRole('button', { name: cat, exact: true }).click();
  await d.getByRole('button', { name: tab === 'in' ? 'Nhập khoản thu' : 'Nhập khoản chi', exact: true }).click();
  await untilFile('transactions/2026-11.csv', (s) => s.includes(`,${cat},`));
  await pr.waitForTimeout(900);
};
/** Các số của Kỳ 12 ở Ngân sách khi Kỳ 11 đã kết thúc, rồi quay lại Báo cáo của hôm nay. */
const planOf12 = async () => {
  await pr.goto(`${BASE}/ngan-sach/?today=2026-12-26`);
  await pr.waitForSelector('[data-plan-table]');
  await pr.waitForTimeout(700);
  const read = async (s) => { const c = pr.locator('[data-plan-table] tbody tr[data-row]').filter({ hasText: s }).first().locator('td').nth(1); if (await c.count() === 0) return null; const i = c.locator('input'); const x = await i.count() ? await i.inputValue() : await c.innerText(); return Number(x.replace(/[^\d]/g, '')) * (/^\s*[-−]\d/.test(x) ? -1 : 1); };
  const v = { carry: await read('chuyển sang'), held: await read('Trừ tiền giữ hộ'), can: await read('Có thể tiết kiệm'), rest: await read('Còn lại cuối kỳ') };
  await pr.goto(`${BASE}/bao-cao/?today=2026-12-14`);
  await pr.waitForSelector('[data-own-card]');
  await pr.waitForTimeout(700);
  return v;
};
const plan0 = await planOf12();
await quick('in', 'Nhận giữ hộ', '700k');
ok(await rk('own') === own0 && /700k/.test(await pr.locator('[data-stat="own"]').innerText()) && await pr.locator('[data-flow-step="holdIn"]').count() === 1, 'Nhận giữ hộ 700k: tiền của bạn không đổi, ghi “chưa kể 700k giữ hộ”, Dòng tiền có dòng riêng');
ok(await resultOf() === res0 && await pr.locator('[data-flow-amount="income"]').innerText() === inc0, 'Nhận giữ hộ: Thu nhập và Kết quả kỳ không đổi');
const plan1 = await planOf12();
ok(plan0.held === null && plan1.held === 700000 && plan1.carry === plan0.carry + 700000 && plan1.can === plan0.can && plan1.rest === plan0.rest + 700000, `Ngân sách Kỳ 12: 700k giữ hộ nằm trong số dư chuyển sang nhưng không tính là tiết kiệm được (${JSON.stringify(plan0)} → ${JSON.stringify(plan1)})`);
await quick('out', 'Trả giữ hộ', '700k');
ok(await rk('own') === own0 && !/giữ hộ/.test(await pr.locator('[data-stat="own"]').innerText()) && await resultOf() === res0, 'Trả giữ hộ 700k: hết tiền giữ hộ, tiền của bạn và Kết quả kỳ vẫn không đổi');
ok(await fileText('categories.csv') === cats0, 'Tiền giữ hộ: categories.csv giữ nguyên');
for (const w of [320, 330]) {
  await pr.setViewportSize({ width: w, height: 670 });
  await pr.waitForTimeout(450);
  const o = await overflow(pr);
  ok(o.doc <= 1, `Báo cáo mới (${w}px): không tràn ngang (${o.doc}px)`);
}

ok(errs.length === 0, `Không có lỗi JS (${errs.join(' | ') || 'ok'})`);
await browser.close();
console.log(fails ? `\n${fails} kiểm tra THẤT BẠI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
