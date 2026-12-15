// Chụp màn hình các trang (Edge headless) để kiểm tra giao diện. Cần: serve-out (4173) + mock-github (8787).
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const TODAY = process.env.TODAY ?? '2026-12-14';
const sizes = { narrow: { width: 330, height: 700 }, mobile: { width: 375, height: 812 }, desktop: { width: 1440, height: 900 } };
const which = (process.argv[2] ?? 'mobile,desktop').split(',');
const pages = (process.argv[3] ?? '/,/nhat-ky/,/bao-cao/,/ngan-sach/,/huong-dan/,/cai-dat/').split(',');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const name of which) {
  const ctx = await browser.newContext({ viewport: sizes[name], deviceScaleFactor: name === 'desktop' ? 1 : 2, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { window.__veilMs = 0; });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  await page.goto(`${BASE}/?today=${TODAY}`);
  await page.getByLabel(/Tài khoản GitHub/).fill('me');
  await page.getByLabel(/Tên repo dữ liệu/).fill('finance-data');
  await page.getByLabel(/Fine-grained token/).fill('test-token');
  await page.getByLabel(/PIN mới/).fill('1234');
  await page.getByRole('button', { name: 'Nâng cao' }).click();
  await page.getByLabel(/API URL/).fill('http://localhost:8787');
  await page.getByRole('button', { name: 'Kết nối' }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")', { timeout: 15000 });
  await page.waitForTimeout(800);
  for (const p of pages) {
    const link = page.locator(`a[href="/App-PersonalBudgetManagement${p}"]`).first();
    const vis = page.locator(`a[href="/App-PersonalBudgetManagement${p}"]:visible`).first();
    if (p === '/') { /* đang ở trang chủ */ }
    else if (await vis.count()) await vis.click();
    else {
      await page.locator('nav a[aria-label="Cài đặt"]:visible').first().click();
      await page.locator(`a[href="/App-PersonalBudgetManagement${p}"]:visible`).first().click();
    }
    await page.waitForTimeout(1600);
    for (const sel of (process.env.CLICK ?? '').split('||').filter(Boolean)) { await page.locator(sel).first().click(); await page.waitForTimeout(900); }
    const file = `shots/${name}${p === '/' ? '-home' : p.replace(/\//g, '-').replace(/-$/, '')}.png`;
    if (process.env.SCROLLS) {
      // Ảnh đúng khung màn hình (thấy cả thanh cố định) ở vài vị trí cuộn
      for (const y of process.env.SCROLLS.split(',').map(Number)) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await page.waitForTimeout(250);
        const f = file.replace('.png', `@${y}.png`);
        await page.screenshot({ path: f });
        console.log('saved', f);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
    } else {
      await page.screenshot({ path: file, fullPage: true });
      console.log('saved', file);
    }
  }
  if (errs.length) console.log(`[${name}] console errors:\n` + [...new Set(errs)].join('\n'));
  await ctx.close();
}
await browser.close();
