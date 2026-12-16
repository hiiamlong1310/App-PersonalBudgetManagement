'use client';
// Trạng thái hướng dẫn nằm ở mô-đun (không phải state của React): đổi ngôn ngữ làm vẽ lại cả cây giao diện
// (PrefsRoot) nhưng hướng dẫn phải đi tiếp đúng bước đang dở.
import { useMemo, useSyncExternalStore } from 'react';

export type ChapterId = 'look' | 'nav' | 'cats' | 'quick' | 'today' | 'report' | 'plan' | 'notice' | 'settings';
export const CHAPTER_ORDER: readonly ChapterId[] = ['look', 'nav', 'cats', 'quick', 'today', 'report', 'plan', 'notice', 'settings'];

/** Lần chạy hướng dẫn: `queue` = các chương sẽ học, `qi` = chương đang học, `si` = bước trong chương. `first` = lần bắt buộc đầu tiên. */
export interface Run { id: number; queue: ChapterId[]; qi: number; si: number; first: boolean; /** Đang ở màn "xong chương" */ between: boolean; exiting: boolean }
interface State { run: Run | null; /** Hộp mời học lần đầu / học dở */ intro: boolean }

let state: State = { run: null, intro: false };
let runSeq = 0;
const subs = new Set<() => void>();
const emit = () => { for (const f of subs) f(); };
const set = (s: Partial<State>) => { state = { ...state, ...s }; emit(); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getTour = () => state;
export const useTour = (): State => useSyncExternalStore(subscribe, getTour, getTour);

// ── Lưu trên thiết bị ───────────────────────────────────────────────────────
const PENDING = 'tour.pending';
const DONE = 'tour.chapters';
/** Thiết bị này đã học xong hoặc đã bấm "bỏ qua": đăng nhập lại sau khi đăng xuất không bắt học lại. */
const SEEN = 'tour.seen';
const rd = (k: string): string | null => { try { return window.localStorage.getItem(k); } catch { return null; } };
const wr = (k: string, v: string | null) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } };

/** Đăng nhập lần đầu trên thiết bị này → bắt buộc học (đến khi học xong hoặc bấm bỏ qua). Máy đã dùng từ trước không có cờ này nên không bị bắt. */
export function markTourPending() { if (rd(SEEN) !== '1') wr(PENDING, '1'); }
export const isTourPending = () => rd(PENDING) === '1';
export function clearTourPending() { wr(PENDING, null); wr(SEEN, '1'); set({ intro: false }); }
const parseDone = (raw: string): ChapterId[] => {
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter((x): x is ChapterId => CHAPTER_ORDER.includes(x)) : []; } catch { return []; }
};
export const doneChapters = (): ChapterId[] => parseDone(rd(DONE) ?? '[]');
export const useDoneChapters = (): ChapterId[] => {
  const raw = useSyncExternalStore(subscribe, () => rd(DONE) ?? '[]', () => '[]');
  return useMemo(() => parseDone(raw), [raw]);
};
export function markChapterDone(id: ChapterId) {
  const d = new Set(doneChapters()); d.add(id);
  wr(DONE, JSON.stringify([...d]));
  emit();
}
/** Chương đầu tiên chưa học (theo thứ tự); hết rồi thì undefined. */
export const firstUndone = (): ChapterId | undefined => { const d = doneChapters(); return CHAPTER_ORDER.find((c) => !d.includes(c)); };

// ── Điều khiển ──────────────────────────────────────────────────────────────
export function showIntro(on: boolean) { if (state.intro !== on) set({ intro: on }); }
export function startRun(queue: ChapterId[], first: boolean) {
  if (!queue.length) return;
  set({ run: { id: ++runSeq, queue, qi: 0, si: 0, first, between: false, exiting: false }, intro: false });
}
const patch = (p: Partial<Run>) => { if (state.run) set({ run: { ...state.run, ...p } }); };
export const gotoStep = (si: number) => patch({ si, between: false });
export const gotoChapter = (qi: number) => patch({ qi, si: 0, between: false });
export const setBetween = (between: boolean) => patch({ between });
export const setExiting = (exiting: boolean) => patch({ exiting });
/** Kết thúc lần chạy (xong hoặc thoát). `pending` được xoá riêng khi học xong / bỏ qua. */
export function endRun() { set({ run: null }); }
export function resetTour() { state = { run: null, intro: false }; emit(); }

// "Để sau": không nhắc lại cho tới lần mở app tới (cờ nằm ở mô-đun nên đổi ngôn ngữ không làm hiện lại)
let snoozed = false;
export const snooze = () => { snoozed = true; set({ intro: false }); };
export const isSnoozed = () => snoozed;
