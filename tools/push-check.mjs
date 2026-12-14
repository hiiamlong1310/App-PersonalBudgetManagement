// Kiểm tra thông báo đẩy thật từ đầu đến cuối (thủ công, KHÔNG nằm trong e2e vì gọi máy chủ đẩy thật của Microsoft):
// bật thông báo trong app (Edge) → push.json ghi vào mock → tools/notify/send.mjs gửi qua máy chủ đẩy → service worker hiện thông báo → tắt.
// Cần: serve-out (4173) + mock-github (8787, vừa khởi động lại). Chạy: node tools/push-check.mjs <thư-mục-hồ-sơ-Edge-tạm>
import { chromium } from 'playwright-core';
import { sendPush } from './notify/send.mjs';
const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = 'http://localhost:8787';
const dir = process.argv[2];
const ctx = await chromium.launchPersistentContext(dir, { channel: 'msedge', headless: true, viewport: { width: 390, height: 844 } });
const browser = ctx;
await ctx.grantPermissions(['notifications'], { origin: 'http://localhost:4173' });
const page = ctx.pages()[0] ?? await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
for (const permission of [{ name: 'push', userVisibleOnly: true }, { name: 'notifications' }]) {
  const r = await cdp.send('Browser.setPermission', { permission, setting: 'granted', origin: 'http://localhost:4173' }).then(() => 'ok', (e) => e.message);
  console.log('setPermission', permission.name, r);
}
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${BASE}/?today=2026-12-14`);
await page.getByLabel(/Tài khoản GitHub/).fill('me');
await page.getByLabel(/Fine-grained token/).fill('test-token');
await page.getByLabel(/PIN mới/).fill('1234');
await page.getByRole('button', { name: 'Nâng cao' }).click();
await page.getByLabel(/API URL/).fill(API);
await page.getByRole('button', { name: 'Kết nối' }).click();
await page.waitForSelector('h1:has-text("Hôm nay")');
await page.goto(`${BASE}/thong-bao/?today=2026-12-14`);
await page.waitForSelector('[data-push="off"]', { timeout: 15000 });
await page.getByRole('button', { name: 'Bật thông báo' }).click();
const card = page.locator('section:has([data-push])');
await page.waitForFunction(() => document.querySelector('[data-push="on"]') || document.querySelector('section:has([data-push]) p[role=status]'), null, { timeout: 30000 }).catch(() => {});
console.log('state:', await page.locator('[data-push]').getAttribute('data-push'), '| card:', (await card.innerText()).replace(/\s+/g, ' '));
const cfg = JSON.parse(await (await fetch(`${API}/__admin/file?path=push.json`)).text() || 'null');
if (!cfg?.devices?.length) { console.log('push.json:', JSON.stringify(cfg)); await browser.close(); process.exit(1); }
const d = cfg.devices[0];
console.log('device:', d.name, new URL(d.endpoint).origin, 'vapid subject:', cfg.vapid.subject);
const status = await sendPush(d, { title: 'Thử từ máy chủ', body: 'Kỷ niệm 3 tháng yêu nhau · Lịch chi: Hẹn hò', tag: 'e2e', path: 'thong-bao/' }, cfg.vapid);
console.log('push service HTTP', status);
let shown = [];
for (let i = 0; i < 20 && !shown.length; i++) {
  await page.waitForTimeout(1000);
  shown = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} — ${n.body} [${n.tag}]`));
}
console.log('notifications shown:', JSON.stringify(shown));
// Tắt lại: push.json bỏ thiết bị
await page.getByRole('button', { name: 'Tắt' }).click();
await page.waitForSelector('[data-push="off"]', { timeout: 15000 });
const after = JSON.parse(await (await fetch(`${API}/__admin/file?path=push.json`)).text());
console.log('after disable devices:', after.devices.length, '| vapid kept:', !!after.vapid);
await browser.close();
