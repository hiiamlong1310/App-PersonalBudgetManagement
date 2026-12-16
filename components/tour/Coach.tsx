'use client';
// Lớp hướng dẫn "cầm tay chỉ việc": làm tối cả màn hình trừ MỘT chỗ được tô sáng (chỉ chạm được vào chỗ đó),
// kèm một thẻ nói việc cần làm. Bước thao tác chỉ đi tiếp khi người dùng làm đúng.
// Mọi thao tác chạy trên SỔ TẬP (dữ liệu giả trong bộ nhớ), không đụng tới sổ thật.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, FlaskConical, LoaderCircle, PartyPopper, Pointer, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { tourControls } from '@/lib/tour/controls';
import { qv, vis } from '@/lib/tour/dom';
import {
  CHAPTER_ORDER, clearTourPending, endRun, firstUndone, gotoChapter, gotoStep, markChapterDone, setBetween, setExiting, snooze, useTour,
  type Run,
} from '@/lib/tour/store';
import { chapterOf, type Ctx, type Step } from './chapters';

/** Chữ có **đậm** → thẻ <b>. */
export function md(text: string): ReactNode {
  return text.split('**').map((s, i) => (i % 2 ? <b key={i} className="font-semibold text-ink">{s}</b> : <Fragment key={i}>{s}</Fragment>));
}

const PAD = 6;
/** Bước thao tác kẹt quá lâu thì hiện nút bỏ qua riêng bước đó (đề phòng hiểu nhầm làm kẹt cả app). */
const STUCK_MS = 18_000;
/** Chờ ít nhất chừng này sau khi vào bước mới tính là đã làm xong (tránh nhảy qua vì trạng thái cũ). */
const MIN_MS = 350;
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Chương trình đã chạy nhưng người dùng đóng/khoá app: dừng sổ tập khi hết lượt chạy. */
export function Coach() {
  const { run } = useTour();
  const app = useApp();
  // Hết lượt hướng dẫn → bỏ sổ tập (dữ liệu giả biến mất, sổ thật không đổi)
  useEffect(() => { if (!run && app.practice) app.stopPractice(); }, [run, app]);
  if (!run) return null;
  return <Session run={run} />;
}

/** Khoá đã chạy dựng bối cảnh đầu chương (theo lượt chạy + chương), để vẽ lại do đổi ngôn ngữ không làm nhảy trang. */
let startedKey = '';

function Session({ run }: { run: Run }) {
  const app = useApp();
  const path = usePathname() ?? '/';
  const router = useRouter();
  const phone = usePhone();
  const ready = app.practice && app.sync.loaded;

  const chapter = chapterOf(run.queue[run.qi]);
  const steps = useMemo(() => chapter.steps.filter((s) => !s.only || (s.only === 'phone') === phone), [chapter, phone]);
  const end = run.between || run.si >= steps.length;
  const step: Step | undefined = end ? undefined : steps[run.si];

  // ── Sổ tập ──────────────────────────────────────────────────────────────
  useEffect(() => { if (!app.practice) app.startPractice(); }, [app]);

  // ── Đầu chương: đóng cửa sổ đang mở, về đúng trang ──────────────────────
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => {
    if (!ready) return;
    const key = `${run.id}:${run.qi}`;
    if (startedKey === key) return;
    startedKey = key;
    tourControls()?.closeAll();
    if (pathRef.current !== chapter.route) router.push(chapter.route);
  }, [ready, run.id, run.qi, chapter.route, router]);

  // ── Khoá vuốt đổi tab (chỉ bước "vuốt" mới cho) ─────────────────────────
  useEffect(() => {
    const root = document.documentElement;
    if (step?.kind === 'swipe') root.removeAttribute('data-tour-lock'); else root.setAttribute('data-tour-lock', '');
    return () => root.removeAttribute('data-tour-lock');
  }, [step?.kind]);

  // ── Trạng thái bước ──────────────────────────────────────────────────────
  const [done, setDone] = useState(false);
  const [lost, setLost] = useState(false);
  const [stuck, setStuck] = useState(false);
  const memRef = useRef<Record<string, unknown>>({});
  const clickedRef = useRef(false);
  const doneRef = useRef(false);
  const ctxRef = useRef<Ctx>({ path, app, phone, mem: memRef.current, q: qv });
  ctxRef.current = { path, app, phone, mem: memRef.current, q: qv };
  const runRef = useRef(run);
  runRef.current = run;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const advance = useCallback(() => {
    const r = runRef.current;
    if (r.si + 1 >= stepsRef.current.length) {
      markChapterDone(r.queue[r.qi]);
      setBetween(true);
    } else gotoStep(r.si + 1);
  }, []);

  // ── Hình học + kiểm tra hoàn thành (một vòng lặp mỗi khung hình) ─────────
  const rootEl = useRef<HTMLDivElement>(null);
  const dimEl = useRef<HTMLDivElement>(null);
  const ringEl = useRef<HTMLDivElement>(null);
  const blk = useRef<(HTMLDivElement | null)[]>([null, null, null, null, null]);
  const handEl = useRef<HTMLDivElement>(null);
  const cardEl = useRef<HTMLDivElement>(null);
  const glide = useRef(0);

  useEffect(() => {
    // dùng `step` trong closure nhưng khởi động lại khi đổi bước
    doneRef.current = false; clickedRef.current = false; memRef.current = {};
    setDone(false); setLost(false); setStuck(false);
    glide.current = performance.now() + 380;
    if (!ready || !step) {
      // đang chuẩn bị sổ tập hoặc đã xong chương: tối toàn màn hình, thẻ ở giữa
      let id = 0, off = false;
      const f = (now: number) => { if (off) return; place(null, now); id = requestAnimationFrame(f); };
      id = requestAnimationFrame(f);
      return () => { off = true; cancelAnimationFrame(id); };
    }
    ctxRef.current.mem = memRef.current;
    if (step.route && pathRef.current !== step.route) router.push(step.route);
    step.enter?.({ ...ctxRef.current, mem: memRef.current });

    const t0 = performance.now();
    let el: HTMLElement | null = null;
    let last = 0, ensuredAt = -1e9, scrolled = false, raf = 0, stop = false, seen = false;
    let resolvedAt = -1e9;
    const resolve = (now: number): HTMLElement | null => {
      const tg = step.target;
      if (!tg) return null;
      const alive = !!el && el.isConnected && vis(el);
      // Đích dạng hàm phụ thuộc cuộn/bố cục (ô nào đang nhìn thấy…; bảng tự cuộn sau khi cửa sổ trượt lên) nên tính lại ~150ms một lần.
      // Đã chạm rồi thì giữ nguyên để vòng sáng không nhảy sang ô khác lúc đang chuyển bước.
      if (alive && (typeof tg === 'string' || clickedRef.current || now - resolvedAt < 150)) return el;
      resolvedAt = now;
      const c = { ...ctxRef.current, mem: memRef.current };
      const found = typeof tg === 'string' ? qv(tg) : tg(c);
      const next = found && vis(found) ? found : null;
      if (next !== el) scrolled = false;
      el = next;
      return el;
    };
    const onClick = (e: MouseEvent) => {
      const n = e.target;
      if (el && n instanceof Node && el.contains(n) && !rootEl.current?.contains(n)) clickedRef.current = true;
    };
    document.addEventListener('click', onClick, true);

    const frame = (now: number) => {
      if (stop) return;
      const target = resolve(now);
      place(target, now);
      if (now - last > 110) {
        last = now;
        const age = now - t0;
        const c = { ...ctxRef.current, mem: memRef.current };
        if (step.target && !target) {
          // chạm xong thì chỗ vừa chỉ biến mất (đổi trang, đóng cửa sổ…): vẫn phải nhận ra là đã làm xong
          if (seen && (step.kind === 'tap' || step.kind === 'swipe') && age > MIN_MS && step.until && !doneRef.current && step.until(c)) { doneRef.current = true; setDone(true); advance(); }
          else if (age > 700 && now - ensuredAt > 1500) { ensuredAt = now; step.ensure?.(tourControls() ?? NOOP, c); }
          setLost((v) => (age > 4500 ? true : v));
        } else {
          setLost((v) => (v ? false : v));
          if (target) seen = true;
          if (target && !scrolled) { scrolled = true; scrollIn(target); }
          if (step.kind !== 'info' && age > MIN_MS) {
            const ok = step.until ? step.until(c) : clickedRef.current;
            if (step.kind === 'type') setDone((v) => (v === ok ? v : ok));
            else if (ok && !doneRef.current) { doneRef.current = true; setDone(true); advance(); }
          }
          if (step.kind !== 'info') setStuck((v) => (age > STUCK_MS ? true : v));
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { stop = true; cancelAnimationFrame(raf); document.removeEventListener('click', onClick, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, step?.id, advance, router]);

  /** Đặt lớp tối, vòng sáng, tay chỉ và thẻ theo vị trí hiện tại của phần tử. */
  function place(target: HTMLElement | null, now: number) {
    const dim = dimEl.current, ring = ringEl.current, hand = handEl.current, card = cardEl.current;
    if (!dim || !ring || !hand || !card) return;
    const vv = window.visualViewport;
    const vw = window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    const top0 = vv ? vv.offsetTop : 0;
    const swipe = step?.kind === 'swipe';
    const spot = !!target && !swipe;
    const [bT, bB, bL, bR, bH] = blk.current;
    const show = (e: HTMLElement | null | undefined, on: boolean) => { if (e) e.style.display = on ? 'block' : 'none'; };

    // tối toàn màn hình (không có chỗ sáng) hoặc chỉ làm mờ nhẹ khi bước vuốt
    show(dim, !spot && !swipe);
    show(ring, !!target);
    show(hand, !!target && step?.kind === 'tap' && !step.look);
    [bT, bB, bL, bR].forEach((b) => show(b, spot));
    show(bH, spot && !!step?.look);

    let holeTop = 0, holeBottom = 0;
    if (target) {
      const r = target.getBoundingClientRect();
      const x = Math.max(2, r.left - PAD), y = Math.max(top0 + 2, r.top - PAD);
      const x2 = Math.min(vw - 2, r.right + PAD), y2 = Math.min(top0 + vh - 2, r.bottom + PAD);
      const w = Math.max(8, x2 - x), h = Math.max(8, y2 - y);
      holeTop = y; holeBottom = y + h;
      const rad = Math.min(28, (parseFloat(getComputedStyle(target).borderTopLeftRadius) || 10) + PAD);
      const glidingNow = now < glide.current && !reduced();
      ring.style.transition = glidingNow ? 'transform .34s var(--ease-out-quint), width .34s var(--ease-out-quint), height .34s var(--ease-out-quint), border-radius .34s' : 'none';
      ring.style.width = `${w}px`; ring.style.height = `${h}px`;
      ring.style.transform = `translate(${x}px, ${y}px)`;
      ring.style.borderRadius = `${rad}px`;
      ring.dataset.swipe = swipe ? '1' : '';
      if (spot) {
        const set = (b: HTMLElement | null | undefined, l: number, t: number, ww: number, hh: number) => {
          if (!b) return;
          b.style.left = `${l}px`; b.style.top = `${t}px`; b.style.width = `${Math.max(0, ww)}px`; b.style.height = `${Math.max(0, hh)}px`;
        };
        set(bT, 0, 0, vw, y);
        set(bB, 0, y + h, vw, window.innerHeight - (y + h));
        set(bL, 0, y, x, h);
        set(bR, x + w, y, vw - (x + w), h);
        set(bH, x, y, w, h);
      }
      // tay chỉ nằm ở góc dưới-phải của chỗ sáng (thuận tay phải)
      hand.style.transform = `translate(${Math.min(vw - 44, x + w - 22)}px, ${Math.min(top0 + vh - 56, y + h - 14)}px)`;
    }

    // thẻ chỉ dẫn: nằm phía còn nhiều chỗ hơn; có bàn phím thì dựa theo vùng nhìn thấy
    const need = card.offsetHeight + 20;
    const spaceTop = holeTop - top0, spaceBottom = top0 + vh - holeBottom;
    let side: 'top' | 'bottom' | 'mid' = 'mid';
    if (target) side = spaceBottom >= need || spaceBottom >= spaceTop ? 'bottom' : 'top';
    else if (swipe) side = 'bottom'; // bước vuốt không có chỗ sáng: để thẻ dưới đáy, chừa giữa màn hình cho ngón tay vuốt
    if (side === 'bottom' && spaceBottom < need && spaceTop >= need) side = 'top';
    card.dataset.side = side;
    if (side === 'mid') { card.style.top = `${top0 + vh / 2}px`; card.style.bottom = 'auto'; card.style.transform = 'translateY(-50%)'; }
    else if (side === 'top') { card.style.top = `calc(${top0}px + env(safe-area-inset-top) + 10px)`; card.style.bottom = 'auto'; card.style.transform = 'none'; }
    else { card.style.top = 'auto'; card.style.bottom = `calc(${Math.max(0, window.innerHeight - (top0 + vh))}px + env(safe-area-inset-bottom) + 12px)`; card.style.transform = 'none'; }
  }

  // ── Phím Esc = mở hộp "Thoát hướng dẫn?" ─────────────────────────────────
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !runRef.current.exiting) setExiting(true); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // ── Hành động ────────────────────────────────────────────────────────────
  const finishAll = () => { if (!firstUndone()) clearTourPending(); endRun(); router.push(run.first ? '/' : '/huong-dan/'); };
  const next = () => (run.qi + 1 < run.queue.length ? gotoChapter(run.qi + 1) : finishAll());
  const back = () => { if (run.si > 0) gotoStep(run.si - 1); };
  const skipAllForever = () => { clearTourPending(); endRun(); router.push('/'); };
  const later = () => { snooze(); endRun(); router.push('/'); };
  const leave = () => { endRun(); router.push('/huong-dan/'); };

  // ── Vẽ ───────────────────────────────────────────────────────────────────
  const total = steps.length;
  const lastChapter = run.qi + 1 >= run.queue.length;
  const nextChapter = lastChapter ? null : chapterOf(run.queue[run.qi + 1]);
  const absIdx = CHAPTER_ORDER.indexOf(chapter.id) + 1;
  const kind = step?.kind;
  const swipe = kind === 'swipe';
  const needLine = !step ? '' : step.kind === 'tap' ? t('Chạm vào chỗ đang sáng để đi tiếp.') : step.kind === 'swipe' ? t('Vuốt một ngón tay ngang qua màn hình.') : step.kind === 'type' ? t('Làm xong thì chạm Tiếp.') : '';

  const card = (
    <div
      ref={cardEl} data-tour-card="" data-chapter={chapter.id} data-step-id={step?.id ?? (run.exiting ? 'exit' : 'end')} data-kind={kind ?? 'end'} data-done={done ? '1' : '0'}
      role="region" aria-live="polite" aria-label={t('Hướng dẫn')}
      className="pointer-events-auto fixed inset-x-3 mx-auto w-auto max-w-[24rem] rounded-[24px] bg-white p-3.5 text-ink shadow-[0_24px_60px_-18px_rgba(15,23,42,.55)] ring-1 ring-slate-900/10 desk:max-w-[26rem] short:right-3 short:left-auto short:mx-0 short:w-[22rem]"
    >
      {run.exiting ? (
        <ExitSheet run={run} onBack={() => setExiting(false)} onLater={later} onLeave={leave} onSkipAll={skipAllForever} />
      ) : end ? (
        <EndCard
          title={t(chapter.title)} nextTitle={nextChapter ? t(nextChapter.title) : null} first={run.first} lastChapter={lastChapter}
          onNext={next} onLater={run.first ? later : leave}
        />
      ) : step && (
        <>
          <div className="mb-2 flex items-center gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-brand-600/10 px-2.5 py-1 text-[11.5px] font-bold uppercase tracking-[.04em] text-brand-800">
              <span className="shrink-0">{absIdx}/{CHAPTER_ORDER.length}</span><span className="truncate">{t(chapter.title)}</span>
            </span>
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold text-amber-800" title={t('Sổ tập: dữ liệu giả, không lưu')}>
              <FlaskConical size={13} aria-hidden="true" />{t('Sổ tập')}
            </span>
            <button type="button" data-tour-exit="" onClick={() => setExiting(true)} aria-label={t('Thoát hướng dẫn')} title={t('Thoát hướng dẫn')} className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-slate-900/[.06] active:scale-90"><X size={18} aria-hidden="true" /></button>
          </div>
          <div className="mb-2 flex items-center gap-2" aria-hidden="true">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900/[.08]"><div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand2-500 transition-[width] duration-500" style={{ width: `${((run.si + 1) / total) * 100}%` }} /></div>
            <span className="shrink-0 text-[11.5px] font-semibold tabular-nums text-muted">{run.si + 1}/{total}</span>
          </div>
          <span className="sr-only">{t('Bước {a} trên {b}', { a: run.si + 1, b: total })}</span>
          {step.title && <h3 className="mb-0.5 font-display text-[16px] font-bold leading-snug text-ink">{t(step.title)}</h3>}
          <p className="text-[14.5px] leading-[1.5] text-ink-2">{md(t(step.text))}</p>
          {(!ready || (lost && step.target)) && (
            <p className="mt-2 flex items-center gap-2 text-[13px] text-muted">
              {!ready ? <><LoaderCircle size={15} className="animate-spin" aria-hidden="true" />{t('Đang chuẩn bị sổ tập…')}</> : <>{t('Chưa thấy chỗ cần chỉ. Đang tìm…')}</>}
            </p>
          )}
          {needLine && ready && !(lost && step.target) && (
            <p className={`mt-2 flex items-center gap-1.5 text-[13px] font-semibold ${done ? 'text-emerald-700' : 'text-brand-800'}`}>
              {done ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <Pointer size={15} aria-hidden="true" />}
              {done ? t('Tốt lắm!') : needLine}
            </p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button type="button" data-tour-back="" onClick={back} disabled={run.si === 0} className="inline-flex h-11 items-center gap-1 rounded-full px-3 text-[14px] font-semibold text-ink-2 ring-1 ring-inset ring-slate-900/10 transition active:scale-95 disabled:opacity-35"><ArrowLeft size={16} aria-hidden="true" />{t('Quay lại')}</button>
            {stuck && kind !== 'info' && kind !== 'type' && (
              <button type="button" data-tour-skip-step="" onClick={advance} className="min-h-11 px-1 text-[12.5px] font-semibold text-faint underline decoration-slate-300 underline-offset-4">{t('Bỏ qua bước này')}</button>
            )}
            <span className="flex-1" />
            {(kind === 'info' || kind === 'type') && (
              <button
                type="button" data-tour-next="" onClick={advance} disabled={kind === 'type' && !done}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-gradient-to-br from-brand-300 to-brand2-300 px-5 text-[14.5px] font-bold text-brand-950 shadow-[0_8px_18px_-10px_var(--glow)] ring-1 ring-inset ring-white/50 transition active:scale-95 disabled:opacity-40"
              >{run.si + 1 >= total ? t('Xong chương') : t('Tiếp')}<ArrowRight size={16} aria-hidden="true" /></button>
            )}
          </div>
        </>
      )}
    </div>
  );

  return createPortal(
    <div ref={rootEl} data-tour-root="" className="pointer-events-none fixed inset-0 z-[90]">
      {/* tối toàn màn hình khi không có chỗ sáng */}
      <div ref={dimEl} className="pointer-events-auto absolute inset-0 bg-slate-900/60" style={{ display: 'none' }} />
      {/* vòng sáng: bóng đổ khổng lồ chính là lớp tối quanh chỗ được chỉ */}
      <div ref={ringEl} className="tour-ring" data-pulse={kind === 'tap' ? '1' : ''} style={{ display: 'none' }} />
      {/* bốn tấm chặn quanh chỗ sáng (+ một tấm phủ chỗ sáng khi chỉ cho xem) */}
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} ref={(e) => { blk.current[i] = e; }} className="pointer-events-auto absolute" data-tour-block={i === 4 ? 'hole' : 'edge'} style={{ display: 'none', touchAction: i === 4 ? 'none' : 'pan-y' }} />
      ))}
      <div ref={handEl} className="tour-hand pointer-events-none absolute left-0 top-0" style={{ display: 'none' }} aria-hidden="true"><Pointer size={30} strokeWidth={1.8} /></div>
      {swipe && <div className={`tour-swipe pointer-events-none absolute left-1/2 top-[42%] ${step?.dir === 'ltr' ? 'tour-swipe-r' : ''}`} aria-hidden="true"><Pointer size={34} strokeWidth={1.8} /></div>}
      {card}
    </div>,
    document.body,
  );
}

const NOOP = { closeAll() {}, openQuick() {}, openLook() {}, openNotice() {} };

/** Cuộn để phần tử vào giữa màn hình nếu đang nằm ngoài tầm nhìn. */
function scrollIn(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const hOk = r.left >= 0 && r.right <= window.innerWidth; // cả chiều ngang: ô nằm trong dải cuộn ngang (Time-Line, bảng) có thể đang bị khuất
  const vOk = r.top >= 70 && r.bottom <= vh - 30;
  if (hOk && vOk) return;
  const behavior = reduced() ? 'auto' : 'smooth';
  if (vOk) { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior }); return; }
  if (r.height > vh * 0.7) { el.scrollIntoView({ block: 'start', inline: 'nearest', behavior }); return; }
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
}

function EndCard({ title, nextTitle, first, lastChapter, onNext, onLater }: { title: string; nextTitle: string | null; first: boolean; lastChapter: boolean; onNext: () => void; onLater: () => void }) {
  return (
    <div data-tour-end="">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">{lastChapter ? <PartyPopper size={19} aria-hidden="true" /> : <Check size={19} strokeWidth={3} aria-hidden="true" />}</span>
        <h3 className="font-display text-[16px] font-bold leading-snug">{lastChapter ? t('Hoàn tất hướng dẫn!') : t('Xong chương {x}!', { x: title })}</h3>
      </div>
      <p className="text-[14.5px] leading-[1.5] text-ink-2">
        {lastChapter
          ? (first ? t('Bạn đã sẵn sàng dùng sổ thật. Sổ tập đã được bỏ đi, số liệu của bạn không bị thay đổi.') : t('Sổ tập đã được bỏ đi, số liệu thật của bạn không bị thay đổi.'))
          : t('Chương tiếp theo: {x}.', { x: nextTitle ?? '' })}
      </p>
      <div className="mt-3 flex items-center gap-2">
        {!lastChapter && <button type="button" data-tour-later="" onClick={onLater} className="inline-flex h-11 items-center rounded-full px-3 text-[14px] font-semibold text-ink-2 ring-1 ring-inset ring-slate-900/10 transition active:scale-95">{first ? t('Để sau') : t('Thoát')}</button>}
        <span className="flex-1" />
        <button type="button" data-tour-next="" onClick={onNext} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-gradient-to-br from-brand-300 to-brand2-300 px-5 text-[14.5px] font-bold text-brand-950 shadow-[0_8px_18px_-10px_var(--glow)] ring-1 ring-inset ring-white/50 transition active:scale-95">
          {lastChapter ? (first ? t('Bắt đầu dùng app') : t('Về Hướng dẫn')) : t('Học tiếp')}<ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function ExitSheet({ run, onBack, onLater, onLeave, onSkipAll }: { run: Run; onBack: () => void; onLater: () => void; onLeave: () => void; onSkipAll: () => void }) {
  return (
    <div data-tour-exit-sheet="">
      <h3 className="mb-1 font-display text-[16px] font-bold">{t('Thoát hướng dẫn?')}</h3>
      <p className="mb-3 text-[14px] leading-[1.5] text-ink-2">
        {run.first ? t('Chọn "Để sau" thì lần mở app tới sẽ hiện lại hướng dẫn cho tới khi bạn học xong.') : t('Bạn có thể xem lại bất cứ lúc nào ở Cài đặt → Hướng dẫn.')}
      </p>
      <div className="flex flex-col gap-2">
        <button type="button" data-tour-continue="" onClick={onBack} className="inline-flex h-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-300 to-brand2-300 px-5 text-[14.5px] font-bold text-brand-950 ring-1 ring-inset ring-white/50 transition active:scale-95">{t('Tiếp tục học')}</button>
        {run.first ? (
          <>
            <button type="button" data-tour-later="" onClick={onLater} className="inline-flex h-11 items-center justify-center rounded-full px-5 text-[14px] font-semibold text-ink-2 ring-1 ring-inset ring-slate-900/10 transition active:scale-95">{t('Để sau')}</button>
            <button type="button" data-tour-skip-all="" onClick={() => { if (confirm(t('Bỏ qua hướng dẫn trên thiết bị này? Bạn vẫn xem lại được ở Cài đặt → Hướng dẫn.'))) onSkipAll(); }} className="min-h-11 px-3 text-[13px] font-semibold text-faint underline decoration-slate-300 underline-offset-4">{t('Mình đã biết rồi, bỏ qua')}</button>
          </>
        ) : (
          <button type="button" data-tour-leave="" onClick={onLeave} className="inline-flex h-11 items-center justify-center rounded-full px-5 text-[14px] font-semibold text-ink-2 ring-1 ring-inset ring-slate-900/10 transition active:scale-95">{t('Thoát')}</button>
        )}
      </div>
    </div>
  );
}
