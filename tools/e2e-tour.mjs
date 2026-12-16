// Kiểm thử hướng dẫn tương tác: một "người chơi" tự làm theo từng bước bằng thao tác thật (chạm / chuột / vuốt qua CDP).
// Chạy: mock GitHub (8787) + serve-out (4173) đang bật, rồi `MSYS_NO_PATHCONV=1 node tools/e2e-tour.mjs`.
//   TOUR_LANG=en  → đổi sang tiếng Anh giữa chừng (bước đổi ngôn ngữ bấm vào "English" rồi bấm lại ngôn ngữ ban đầu)
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://localhost:4173/App-PersonalBudgetManagement';
const API = 'http://localhost:8787';
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const adminLog = async () => (await fetch(`${API}/__admin/log`)).json();
const writes = async () => (await adminLog()).filter((l) => /^(PUT|COMMIT|admin put)/.test(l)).length;
fs.mkdirSync('shots', { recursive: true });

/** Chạy trong trang: tắt màn hình chờ + hàm kiểm "nhìn thấy thật" (Playwright coi nội dung đang gập/inert là nhìn thấy nên không dùng được). */
const INIT = () => {
  window.__veilMs = 0;
  window.__vis = (e) => !e.closest('[inert]') && !e.closest('[data-tour-root]') && e.getClientRects().length > 0 && e.checkVisibility?.({ checkVisibilityCSS: true }) !== false;
};
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errs = [];

const VP = (process.env.VP || '330x660').split('x').map(Number); // đổi cỡ điện thoại: VP=390x844
async function newPhone(w = VP[0], h = VP[1]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errs.push(e.message));
  return { ctx, page };
}
async function newDesk() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errs.push(e.message));
  return { ctx, page };
}
async function signIn(page) {
  await page.goto(`${BASE}/?today=2026-12-14`);
  await page.getByLabel(/Tài khoản GitHub/).fill('me');
  await page.getByLabel(/Fine-grained token/).fill('test-token');
  await page.getByLabel(/PIN mới/).fill('1234');
  await page.getByRole('button', { name: 'Nâng cao' }).click();
  await page.getByLabel(/API URL/).fill(API);
  await page.getByRole('button', { name: 'Kết nối' }).click();
  await page.waitForSelector('h1:has-text("Hôm nay")');
}
/** Nếu app hỏi PIN (đã quá hạn phiên) thì nhập, không thì thôi. */
const unlock = async (page) => { await page.getByLabel(/Nhập PIN/).fill('1234', { timeout: 1500 }).catch(() => {}); };
const flags = (page) => page.evaluate(() => ({ pending: localStorage.getItem('tour.pending'), chapters: localStorage.getItem('tour.chapters') }));

// ── Người chơi ────────────────────────────────────────────────────────────
function player(page, ctx, { phone }) {
  const stepId = () => page.locator('[data-tour-card]').first().getAttribute('data-step-id').catch(() => null);
  const ringCenter = () => page.evaluate(() => {
    const r = document.querySelector('[data-tour-root] .tour-ring');
    if (!r || getComputedStyle(r).display === 'none') return null;
    const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
  });
  const bad = [];   // lỗi cứng: vòng sáng sai hình học
  const warn = [];  // nghi vấn: ngón tay chạm ngoài vòng sáng của bước đang chạy
  let curStep = null, curKind = null;
  const tapAt = async (x, y) => {
    if (curKind === 'tap') {
      const r = await ringCenter().catch(() => null);
      if (r && (Math.abs(x - r.x) > r.w / 2 + 6 || Math.abs(y - r.y) > r.h / 2 + 6)) warn.push(`${curStep}: chạm (${Math.round(x)},${Math.round(y)}) ngoài vòng sáng (tâm ${Math.round(r.x)},${Math.round(r.y)} rộng ${Math.round(r.w)}×${Math.round(r.h)})`);
    }
    if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  /** Chờ vòng sáng đứng yên (đang trượt/ trang đang hoạt ảnh) rồi chạm giữa vòng. */
  const tapRing = async () => {
    let prev = null, c = null;
    for (let i = 0; i < 20; i++) {
      c = await ringCenter();
      if (c && prev && Math.abs(c.x - prev.x) < 1 && Math.abs(c.y - prev.y) < 1 && Math.abs(c.w - prev.w) < 1) break;
      prev = c;
      await page.waitForTimeout(120);
    }
    if (!c) throw new Error('không có vòng sáng');
    await tapAt(c.x, c.y);
  };
  /** Chạm vào phần tử thật bằng toạ độ (đi qua cả lớp chắn → kiểm chứng chỗ sáng cho phép chạm xuyên) */
  /** Phần tử đầu tiên khớp bộ chọn đang nhìn thấy thật (tuỳ chọn lọc theo chữ) → toạ độ giữa sau khi cuộn vào màn hình. */
  const pick = async (sel, text) => {
    const h = await page.evaluateHandle(([s, tx]) => [...document.querySelectorAll(s)].find((e) => window.__vis(e) && (!tx || e.textContent.includes(tx))) ?? null, [sel, text ?? '']);
    const el = h.asElement();
    if (!el) throw new Error('không thấy ' + sel);
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const b = await el.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
  };
  const tapEl = async (sel, text) => { const c = await pick(sel, text); await tapAt(c.x, c.y); };
  const swipe = async (x0, y0, x1, y1) => {
    const c = await ctx.newCDPSession(page);
    await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const P = (x, y) => ({ x, y, id: 1 });
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [P(x0, y0)] });
    for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [P(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await c.detach();
  };
  const W = () => page.viewportSize().width;
  const H = () => page.viewportSize().height;
  const setNative = (sel, value) => page.evaluate(([s, v]) => {
    const el = [...document.querySelectorAll(s)].find((e) => window.__vis(e));
    if (!el) throw new Error('không thấy ' + s);
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [sel, value]);
  const typeInto = async (sel, text) => {
    const c = await pick(sel);
    await tapAt(c.x, c.y);
    await page.keyboard.press('Control+A');
    await page.keyboard.type(text);
  };
  const next = () => page.locator('[data-tour-next]').click();

  /** Hành động theo mã bước. Mặc định: info → bấm Tiếp; tap → chạm giữa vòng sáng. */
  const A = {
    'look.theme': () => tapEl('[data-look-panel] [role=radiogroup]:first-of-type [role=radio][aria-checked=false]'),
    'look.lang': () => tapEl('[data-lang-group] [role=radio][aria-checked=false]'),
    'look.lang2': () => tapEl('[data-lang-group] [role=radio][lang=vi]'),
    'nav.tap': () => tapEl('[data-tour="nav"] a[href$="/bao-cao/"]'),
    'nav.swipe1': () => swipe(W() - 40, H() * 0.38, 50, H() * 0.38),
    'nav.swipe2': () => swipe(40, H() * 0.38, W() - 50, H() * 0.38),
    'nav.desk': () => tapEl('[data-tour="nav"] a[href$="/ngan-sach/"]'),
    'cats.rename': async () => {
      await typeInto('[data-tour="cats"] input[aria-label^="Tên danh mục"]', 'Ăn uống ngon');
      page.once('dialog', (d) => d.accept());
      await tapEl('[data-tour="cats"] button', 'Đổi tên');
    },
    'cats.color': () => setNative('[data-tour="cats"] input[type="color"]', '#123456'),
    'cats.spend': () => page.evaluate(() => {
      const s = [...document.querySelectorAll('[data-tour="cats"] select')].find((e) => window.__vis(e) && /^Lần chi tới/.test(e.getAttribute('aria-label') || ''));
      const other = [...s.options].find((o) => o.value !== s.value).value;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, other);
      s.dispatchEvent(new Event('change', { bubbles: true }));
    }),
    'cats.order': () => page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-tour="qorder"] button')].find((e) => !e.disabled && window.__vis(e));
      b.click();
    }),
    'quick.notes': () => tapEl('[data-quick-notes] button'),
    'quick.amount': async () => { await typeInto('[data-quick-pin] input[inputmode="numeric"]', '35k'); },
    'quick.cat': () => tapEl('[data-quick-cats] button'),
    'quick.journal': () => tapEl('a[href$="/nhat-ky/"]'),
    'quick.edit': () => tapEl('main tr.clickable, [data-tx-row]'),
    'quick.mark': () => tapRing(),
    'quick.swipe': () => swipe(60, H() * 0.4, W() - 50, H() * 0.4),
    'quick.income': () => tapEl('[data-quick-flow] button:last-of-type'),
    'quick.cal': () => tapEl('[data-sheet-tab="cal"]'),
    'today.swipe': async () => {
      const { b } = await pick('[data-no-swipe]');
      await swipe(b.x + b.width - 30, b.y + b.height / 2, b.x + 30, b.y + b.height / 2);
    },
    'today.seg': () => page.evaluate(() => {
      const g = [...document.querySelectorAll('[aria-label="Hạng mục hiển thị"]')].find((e) => window.__vis(e));
      [...g.querySelectorAll('button')].pop().click();
    }),
    'today.day': () => tapRing(),
    'report.prev': () => tapEl('main [aria-label="Kỳ trước"]'),
    'report.close': () => tapEl('[aria-modal="true"] button[aria-label]'),
    'plan.cell': async () => { await typeInto('[data-plan-table] input[aria-label^="Kế hoạch"]', '1500000'); await page.keyboard.press('Enter'); },
    'plan.next': () => tapEl('[data-plan-picker] [aria-label="Kỳ sau"]'),
    'plan.cur': () => tapEl('[data-plan-picker] [aria-label="Kỳ này"]'),
    'plan.close': async () => { await typeInto('[data-plan-table] tr[data-row^="Số dư thực tế"] input', '1000000'); await page.keyboard.press('Enter'); },
    'plan.undo': () => tapEl('[data-avg-undo] button'),
    'plan.row': () => tapEl('[data-plan-table] tr[data-row] button[aria-expanded]'),
    'notice.advice': () => tapEl('[data-advice] button'),
    'notice.close': () => tapEl('[aria-modal="true"] button[aria-label]'),
    'set.names': () => tapEl('#catnames > h2 > button'),
  };

  async function waitChange(prev, ms = 7000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const cur = await stepId();
      if (cur !== prev) return cur;
      await page.waitForTimeout(120);
    }
    return prev;
  }
  const seen = [];
  /** Chơi tới khi hết hướng dẫn. Trả về số bước đã làm. */
  async function play({ maxSteps = 200, stopAt } = {}) {
    let guard = 0;
    for (;;) {
      if (guard++ > maxSteps) throw new Error('quá nhiều bước, nghi vòng lặp: ' + seen.slice(-6).join(' > '));
      await page.locator('[data-tour-card]').first().waitFor({ timeout: 8000 });
      let id = await stepId();
      // đợi thẻ ổn định (sổ tập dựng xong, chương mới vào trang)
      const kind = await page.locator('[data-tour-card]').first().getAttribute('data-kind');
      if (stopAt && id === stopAt) return id;
      if (id === 'end') {
        seen.push('«hết chương»');
        const last = await page.locator('[data-tour-later]').count() === 0;
        await next();
        if (last) return 'finished';
        await page.waitForTimeout(250);
        continue;
      }
      if (id === 'exit') throw new Error('hộp thoát hiện bất ngờ');
      seen.push(id);
      if (process.env.VERBOSE) console.log('   ·', new Date().toISOString().slice(14, 23), id);
      // chờ mục tiêu xuất hiện (thẻ không báo "Chưa thấy chỗ cần chỉ")
      const t0 = Date.now();
      if (kind !== 'info' || !['look.intro', 'cats.intro', 'quick.intro', 'today.period', 'look.done', 'nav.end', 'cats.end', 'quick.lend', 'quick.end', 'today.colors', 'report.end', 'plan.end'].includes(id)) {
        await page.waitForFunction(() => {
          const r = document.querySelector('[data-tour-root] .tour-ring');
          return r && getComputedStyle(r).display !== 'none';
        }, null, { timeout: kind === 'swipe' ? 300 : 3000 }).catch(() => {});
      }
      await page.waitForTimeout(450); // MIN_MS + cho vòng sáng trượt tới nơi
      curStep = id; curKind = kind;
      {
        const g = await page.evaluate(() => {
          const r = document.querySelector('[data-tour-root] .tour-ring');
          if (!r || getComputedStyle(r).display === 'none') return null;
          const b = r.getBoundingClientRect();
          return { x: b.left, y: b.top, w: b.width, h: b.height, vw: window.innerWidth, vh: window.innerHeight };
        });
        // vòng sáng phải đủ lớn và nằm trọn trong màn hình (đích nằm ngoài màn hình sẽ bị kẹp thành một vệt hẹp ở mép)
        if (g && (g.w < 24 || g.h < 20 || g.x < -1 || g.y < -1 || g.x + g.w > g.vw + 1 || g.y + g.h > g.vh + 1)) bad.push(`${id}: vòng sáng ${Math.round(g.w)}×${Math.round(g.h)} tại (${Math.round(g.x)},${Math.round(g.y)}) trong màn ${g.vw}×${g.vh}`);
      }
      if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: `shots/tour-${process.env.SHOT}-${String(seen.length).padStart(2, '0')}-${id}.png` }); }
      try {
        if (A[id]) {
          await A[id]();
          if (kind === 'type') {
            await page.waitForSelector('[data-tour-next]:not([disabled])', { timeout: 4000 });
            await next();
          } else if (kind === 'info') await next();
        } else if (kind === 'info') await next();
        else if (kind === 'tap') await tapRing();
        else throw new Error('chưa có hành động cho bước ' + id);
      } catch (e) {
        await page.screenshot({ path: `shots/tour-fail-${id}.png` });
        throw new Error(`bước ${id}: ${e.message}`);
      }
      const after = await waitChange(id);
      if (after === id) {
        await page.screenshot({ path: `shots/tour-stuck-${id}.png` });
        const info = await page.evaluate(() => ({ url: location.pathname, card: document.querySelector('[data-tour-card]')?.innerText?.slice(0, 200) }));
        throw new Error(`bước ${id} không chuyển tiếp sau thao tác (${JSON.stringify(info)}), ${Date.now() - t0}ms`);
      }
    }
  }
  return { play, stepId, seen, tapRing, ringCenter, bad, warn };
}

const PART = process.env.PART ?? '123';
const CH = process.env.CH; // chỉ học một chương (vd CH=quick) để dò lỗi
/** Mở menu HƯỚNG DẪN ở trang Hướng dẫn rồi bấm một chương. */
async function startChapter(page, id) {
  await page.goto(`${BASE}/huong-dan/?today=2026-12-14`);
  await unlock(page);
  await page.locator('[data-tour-later]').click({ timeout: 4000 }).catch(() => {});
  await page.waitForSelector('[data-tour-main]');
  await page.locator('[data-tour-main]').click();
  await page.locator(`[data-tour-chapter="${id}"]`).click();
}

// ═════════════ 1. Đăng nhập lần đầu trên thiết bị → mời học ═════════════
if (PART.includes('1')) {
  const { ctx, page } = await newPhone();
  await signIn(page);
  await page.waitForSelector('[data-tour-intro]', { timeout: 5000 });
  ok(true, 'Đăng nhập lần đầu: hộp mời học hiện ra ngay');
  ok((await flags(page)).pending === '1', 'Cờ tour.pending được bật');
  const btns = await page.locator('[data-tour-intro] button').allInnerTexts();
  ok(btns.length === 3, `Hộp mời có đúng 3 nút (${btns.join(' | ')})`);
  await page.screenshot({ path: 'shots/tour-intro.png' });
  // "Để sau": đóng, không hiện lại trong phiên; tải lại thì hiện lại
  await page.locator('[data-tour-later]').click();
  ok(await page.locator('[data-tour-intro]').count() === 0, '"Để sau": hộp mời đóng lại');
  ok((await flags(page)).pending === '1', '"Để sau": vẫn còn cờ nhắc');
  await page.reload();
  await unlock(page);
  await page.locator('[data-tour-intro]').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await page.locator('[data-tour-intro]').count() === 1, 'Mở lại app: hộp mời học hiện lại');
  // "Mình đã biết rồi": xác nhận → tắt hẳn
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-tour-skip-all]').click();
  await page.waitForTimeout(300);
  ok(await page.locator('[data-tour-intro]').count() === 0 && (await flags(page)).pending === null, '"Mình đã biết rồi": tắt hẳn, xoá cờ');
  await page.reload();
  await unlock(page);
  await page.waitForSelector('h1:has-text("Hôm nay")');
  await page.waitForTimeout(800);
  ok(await page.locator('[data-tour-intro]').count() === 0, 'Sau khi bỏ qua: mở lại app không còn nhắc');
  await ctx.close();
}

// ═════════════ 2. Học trọn bộ trên điện thoại 330×660 ═════════════
if (PART.includes('2')) {
  const { ctx, page } = await newPhone();
  await signIn(page);
  await page.waitForSelector('[data-tour-intro]');
  const todayText = async () => (await page.locator('[data-no-swipe]').first().innerText()).replace(/\s+/g, ' ');
  await page.waitForTimeout(800);
  const before = await todayText();
  const w0 = await writes();
  if (CH) await startChapter(page, CH); else await page.locator('[data-tour-start]').click();
  await page.waitForSelector('[data-tour-card]');
  ok(true, 'Bấm "Bắt đầu hướng dẫn": thẻ hướng dẫn hiện ra');
  const p = player(page, ctx, { phone: true });
  let res;
  try { res = await p.play(); } catch (e) { ok(false, 'Học trọn bộ (điện thoại): ' + e.message); res = null; }
  console.log('   các bước đã qua:', p.seen.length);
  ok(p.bad.length === 0, `Điện thoại: vòng sáng luôn đủ lớn và nằm trọn trong màn hình (${p.bad.slice(0, 4).join(' | ') || 'ok'})`);
  ok(p.warn.length === 0, `Điện thoại: ngón tay luôn chạm đúng chỗ đang sáng (${p.warn.slice(0, 4).join(' | ') || 'ok'})`);
  if (res) {
    ok(res === 'finished', `Học trọn bộ ${VP[0]}×${VP[1]}: đi hết ${p.seen.length} bước / 9 chương`);
    await page.waitForTimeout(500);
    const f = await flags(page);
    ok(f.pending === null, 'Học xong: xoá cờ tour.pending');
    ok(JSON.parse(f.chapters ?? '[]').length === 9, 'Học xong: ghi nhận đủ 9 chương');
    ok(await page.locator('[data-tour-root]').count() === 0, 'Học xong: lớp hướng dẫn biến mất');
    ok(await writes() === w0, 'Sổ thật không bị ghi gì trong lúc học (không có PUT/COMMIT mới)');
    await page.goto(`${BASE}/?today=2026-12-14`).catch(() => {});
    await unlock(page);
    await page.waitForSelector('h1:has-text("Hôm nay")');
    await page.waitForTimeout(600);
    const after = await todayText();
    ok(before === after, `Sau học: thẻ chính Hôm nay của sổ thật y như trước (${before.slice(0, 60)} | ${after.slice(0, 60)})`);
  }
  await ctx.close();
}

// ═════════════ 3. Trên máy tính (chuột) ═════════════
if (PART.includes('3')) {
  const { ctx, page } = await newDesk();
  await signIn(page);
  await page.waitForSelector('[data-tour-intro]');
  if (CH) await startChapter(page, CH); else await page.locator('[data-tour-start]').click();
  const p = player(page, ctx, { phone: false });
  try {
    const res = await p.play();
    ok(res === 'finished', `Học trọn bộ trên máy tính 1280×800: ${p.seen.length} bước`);
    ok(p.bad.length === 0, `Máy tính: vòng sáng luôn đủ lớn và nằm trọn trong màn hình (${p.bad.slice(0, 4).join(' | ') || 'ok'})`);
    ok(p.warn.length === 0, `Máy tính: chuột luôn bấm đúng chỗ đang sáng (${p.warn.slice(0, 4).join(' | ') || 'ok'})`);
  } catch (e) { ok(false, 'Học trọn bộ (máy tính): ' + e.message); }
  await ctx.close();
}

ok(errs.length === 0, `Không có lỗi JS (${errs.slice(0, 3).join(' | ') || 'ok'})`);
await browser.close();
console.log(fails ? `\n${fails} kiểm tra THẤT BẠI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
