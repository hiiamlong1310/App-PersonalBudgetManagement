'use client';
import Link from 'next/link';
import {
  memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type ChangeEvent, type KeyboardEvent, type ReactNode,
} from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, PencilLine, Plus, Trash2, Undo2, X } from 'lucide-react';
import { hexToRgb, mixBlack, mixWhite } from '@/lib/domain/colorScale';
import { addDays, diffDays, fmtDate, weekday } from '@/lib/domain/dates';
import { buildNoteIndex, suggestNotes, type Suggestion } from '@/lib/domain/noteSuggest';
import type { Category, Flow, Tx } from '@/lib/domain/types';
import { parseAmount } from '@/lib/format';
import { cn, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { byQuickOrder, useQuickOrder } from '@/lib/prefs';
import { usePhone } from '@/lib/useMedia';
import { CategoryIcon } from './CategoryIcon';
import { useMoneyFx } from './MoneyFx';
import { CalendarPane } from './CalendarPane';
import { Btn, Modal } from './ui';

/** Mệnh giá tiền Việt Nam (màu gần với tờ tiền thật). Bấm nhiều lần = cộng dồn. */
const NOTES = [
  { v: 1_000, label: '1k', color: '#A08C52' },
  { v: 2_000, label: '2k', color: '#937A6B' },
  { v: 5_000, label: '5k', color: '#5E67B8' },
  { v: 10_000, label: '10k', color: '#B98A1E' },
  { v: 20_000, label: '20k', color: '#3C7FC4' },
  { v: 50_000, label: '50k', color: '#C2558F' },
  { v: 100_000, label: '100k', color: '#46925A' },
  { v: 200_000, label: '200k', color: '#C2553A' },
  { v: 500_000, label: '500k', color: '#2893AB' },
] as const;
type Note = (typeof NOTES)[number];

const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const REL: Record<number, string> = { [-1]: 'Hôm qua', 0: 'Hôm nay', 1: 'Ngày mai' };

const TONE = {
  out: {
    label: 'Tiền chi', save: 'Nhập khoản chi', pill: 'from-rose-200 to-pink-200', on: 'text-rose-950',
    box: 'bg-rose-50/90 ring-rose-300/55 focus-within:ring-rose-400/80', fly: 'text-rose-600',
    btn: 'from-rose-200 to-pink-200 text-rose-950 ring-rose-400/35 shadow-[0_12px_26px_-14px_rgba(244,63,94,.8),inset_0_1px_0_rgba(255,255,255,.65)]',
  },
  in: {
    label: 'Tiền thu', save: 'Nhập khoản thu', pill: 'from-emerald-200 to-green-200', on: 'text-emerald-950',
    box: 'bg-emerald-50/90 ring-emerald-300/55 focus-within:ring-emerald-500/70', fly: 'text-emerald-700',
    btn: 'from-emerald-200 to-green-200 text-emerald-950 ring-emerald-500/35 shadow-[0_12px_26px_-14px_rgba(34,197,94,.8),inset_0_1px_0_rgba(255,255,255,.65)]',
  },
} as const;

const group3 = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 35000 → "35,000" (0 → ""). */
const show = (n: number) => (n === 0 ? '' : (n < 0 ? '-' : '') + group3(String(Math.abs(Math.round(n)))));
/** Gõ toàn số → tự chèn dấu phẩy hàng nghìn. Có chữ (35k, 1.5tr) thì để nguyên cho parseAmount hiểu. */
function regroup(raw: string): string | null {
  if (!/^-?[\d,]*$/.test(raw)) return null;
  const d = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
  return (raw.startsWith('-') ? '-' : '') + group3(d);
}

/** Màu chữ/biểu tượng đọc rõ trên nền `hex`. */
function onColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? mixBlack(hex, 0.62) : '#fff';
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function pulse(el: HTMLElement | null, kind: 'bump' | 'shake') {
  if (!el?.animate || reduced()) return;
  el.animate(
    kind === 'bump'
      ? [{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }]
      : [{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }],
    { duration: kind === 'bump' ? 230 : 380, easing: 'cubic-bezier(.22,1,.36,1)' },
  );
}
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });

/**
 * Hai thẻ của cửa sổ Nhập nhanh: nhập giao dịch / lịch chi & nhắc việc. Chỉ hiện biểu tượng, mỗi thẻ một màu
 * (xanh lục / hổ phách): thẻ đang chọn đặc màu, thẻ còn lại nhạt. Tên đầy đủ nằm ở aria-label và title.
 */
function SheetTabs({ tab, onTab }: { tab: 'tx' | 'cal'; onTab: (t: 'tx' | 'cal') => void }) {
  const items = [
    { id: 'tx' as const, label: t('Nhập giao dịch'), icon: Plus, on: 'bg-emerald-600 text-white shadow-[0_6px_14px_-8px_#059669]', off: 'bg-emerald-600/12 text-emerald-700 hover:bg-emerald-600/20' },
    { id: 'cal' as const, label: t('Lịch chi'), icon: CalendarDays, on: 'bg-amber-600 text-white shadow-[0_6px_14px_-8px_#d97706]', off: 'bg-amber-500/15 text-amber-700 hover:bg-amber-500/25' },
  ];
  return (
    <div role="tablist" aria-label={t('Nhập nhanh')} className="inline-flex gap-1.5">
      {items.map((x) => {
        const on = x.id === tab;
        return (
          <button
            key={x.id} type="button" role="tab" aria-selected={on} aria-label={x.label} title={x.label} data-sheet-tab={x.id} onClick={() => onTab(x.id)}
            className={`flex h-10 w-14 touch-manipulation items-center justify-center rounded-xl transition-[background-color,color,box-shadow,transform] duration-200 active:scale-95 ${on ? x.on : x.off}`}
          >
            <x.icon size={20} strokeWidth={2.5} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function QuickAdd({ open, onClose, editing, tab = 'tx', onTab }: { open: boolean; onClose: () => void; editing?: Tx | null; tab?: 'tx' | 'cal'; onTab?: (t: 'tx' | 'cal') => void }) {
  const onCal = !editing && tab === 'cal';
  const { data, today, addTx, updateTx, deleteTx, model } = useApp();
  const phone = usePhone();
  const desktop = !phone; // điện thoại: không tự bật bàn phím
  const fx = useMoneyFx();
  const [flow, setFlow] = useState<Flow>('out');
  const [date, setDate] = useState(today);
  const [cat, setCat] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [taps, setTaps] = useState<number[]>([]);
  const [fly, setFly] = useState<{ id: number; label: string }[]>([]);
  const [err, setErr] = useState('');
  /** Vừa chọn một gợi ý ghi chú → ẩn danh sách cho đến khi gõ tiếp hoặc đổi danh mục. */
  const [noteDone, setNoteDone] = useState(false);
  /** Điện thoại: đang gõ ghi chú → chỉ hiện ô ghi chú ở trên cùng + gợi ý (nhường chỗ cho bàn phím). */
  const [noteMode, setNoteMode] = useState(false);
  const [saved, setSaved] = useState<{ n: number; text: string } | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const amountBox = useRef<HTMLDivElement>(null);
  const sugBox = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const catBox = useRef<HTMLElement>(null);
  const caret = useRef<number | null>(null);
  const flyId = useRef(0);
  const amountId = useId();
  const noteId = useId();
  const catsId = useId();

  // Khung được giữ sẵn sau khi đóng: làm mới form sau khi hiệu ứng đóng chạy xong, để lúc mở
  // (khoảnh khắc nhạy nhất) không phải vẽ lại cả form. Các giá trị trùng thì React bỏ qua, không vẽ lại.
  const empty = <T,>(a: T[]) => (a.length ? [] : a);
  useEffect(() => {
    if (open) {
      setErr(''); setSaved(null); setTaps(empty); setFly(empty); setNoteDone(!!editing); setNoteMode(false);
      if (editing) {
        setDate(editing.date); setCat(editing.category); setAmountText(show(editing.amount)); setNote(editing.note);
        setFlow(data.categories.find((c) => c.name === editing.category)?.flow ?? 'out');
      } else {
        setDate(today); setCat(''); setAmountText(''); setNote(''); setFlow('out');
      }
      return;
    }
    const tm = setTimeout(() => {
      setErr(''); setSaved(null); setTaps(empty); setFly(empty); setNoteDone(false); setNoteMode(false);
      setDate(today); setCat(''); setAmountText(''); setNote(''); setFlow('out');
    }, 320);
    return () => clearTimeout(tm);
    // Đồng bộ dữ liệu giữa chừng không được xoá form đang nhập.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, today]);

  // Máy tính: con trỏ vào ô số tiền ngay. Điện thoại: không bật bàn phím, để bấm mệnh giá.
  useEffect(() => {
    if (!open || editing || !desktop || onCal) return;
    const t = setTimeout(() => amountRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open, editing, desktop, onCal]);

  // Giữ con trỏ đúng chỗ sau khi chèn dấu phẩy.
  useLayoutEffect(() => {
    const n = caret.current, el = amountRef.current;
    if (n === null || !el) return;
    caret.current = null;
    let pos = 0, seen = 0;
    while (pos < amountText.length && seen < n) { if (/\d/.test(amountText[pos])) seen++; pos++; }
    el.setSelectionRange(pos, pos);
  }, [amountText]);

  const amount = parseAmount(amountText);
  const typedWords = amountText !== '' && regroup(amountText) === null;
  const rank = useQuickOrder();
  const byFlow = useMemo(() => ({
    out: byQuickOrder(data.categories.filter((c) => c.flow === 'out'), rank),
    in: byQuickOrder(data.categories.filter((c) => c.flow === 'in'), rank),
  }), [data.categories, rank]);
  const cats = byFlow[flow];
  const pick = useCallback((name: string) => { setCat(name); setErr(''); setNoteDone(false); }, []);
  const current = data.categories.find((c) => c.name === cat);
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const v of taps) m.set(v, (m.get(v) ?? 0) + 1);
    return m;
  }, [taps]);
  // Gợi ý ghi chú từ những gì đã nhập, nhóm theo danh mục: danh mục đang chọn đứng đầu, chữ đang gõ lọc danh sách.
  const noteIndex = useMemo(() => buildNoteIndex(model.txs), [model.txs]);
  const allowed = useMemo(() => new Set(cats.map((c) => c.name)), [cats]);
  const typedNote = note.trim() !== '';
  // Chưa nhập số tiền → gợi ý kèm số tiền của lần nhập gần nhất; chọn gợi ý thì điền luôn số tiền.
  const noAmount = amountText.trim() === '' || !Number.isFinite(amount) || amount === 0;
  const groups = useMemo(
    () => (noteDone ? [] : suggestNotes(noteIndex, { query: note, category: cat, allowed, ownMax: typedNote ? 6 : 8, otherMax: typedNote ? 8 : 10 })),
    [noteDone, noteIndex, note, cat, allowed, typedNote],
  );
  const colorOf = useMemo(() => new Map(data.categories.map((c) => [c.name, c.color])), [data.categories]);
  const leaveNote = () => { setNoteMode(false); noteRef.current?.blur(); };
  const pickNote = (x: Suggestion) => {
    setNote(x.note); setNoteDone(true); setErr('');
    if (x.category !== cat) setCat(x.category); // gợi ý của danh mục khác → chuyển luôn sang danh mục đó
    if (noAmount && x.amount !== 0) { setAmountText(show(x.amount)); setTaps([]); }
    leaveNote();
  };
  // Điện thoại: danh sách (kể cả chưa gõ gì) nằm ngay dưới ô ghi chú ở trên cùng. Máy tính: danh sách khi đang gõ, còn lại là hàng chip.
  const listMode = phone ? noteMode : typedNote;
  // Đang gõ: cuộn để danh sách gợi ý luôn nằm trong tầm nhìn (nhất là khi bàn phím đang mở).
  useEffect(() => { if (!phone && typedNote && groups.length) reveal(sugBox.current); }, [phone, typedNote, groups]);

  const base = () => (Number.isFinite(amount) ? amount : 0);
  const addNote = (n: Note) => {
    setAmountText(show(base() + n.v));
    setTaps((t) => [...t, n.v]);
    setErr('');
    setFly((f) => [...f.slice(-3), { id: ++flyId.current, label: `+${n.label}` }]);
    pulse(amountBox.current, 'bump');
  };
  const undo = () => {
    const last = taps[taps.length - 1];
    if (last === undefined) return;
    setAmountText(show(base() - last));
    setTaps((t) => t.slice(0, -1));
    pulse(amountBox.current, 'bump');
  };
  const clearAmount = () => {
    setAmountText(''); setTaps([]);
    if (desktop) amountRef.current?.focus();
  };
  const onAmountChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const g = regroup(raw);
    setTaps([]); setErr('');
    if (g === null) { setAmountText(raw); return; }
    caret.current = raw.slice(0, e.target.selectionStart ?? raw.length).replace(/\D/g, '').length;
    setAmountText(g);
  };
  const switchFlow = (f: Flow) => {
    if (f === flow) return;
    setFlow(f); setErr('');
    if (current && current.flow !== f) setCat('');
  };
  // Lướt ngang trong cửa sổ: Tiền chi → Tiền thu → Lịch chi (và ngược lại). Đang sửa giao dịch thì không lướt, tránh đổi nhầm loại.
  const swipeStep = (step: 1 | -1): boolean | void => {
    if (editing || !onTab) return;
    const at = onCal ? 2 : flow === 'in' ? 1 : 0;
    const to = at + step;
    if (to < 0) return false; // đang ở bước đầu mà vuốt sang phải → cửa sổ tự đóng
    if (to > 2) return;
    if (to === 2) { onTab('cal'); return; }
    if (onCal) onTab('tx');
    switchFlow(to === 1 ? 'in' : 'out');
  };

  const save = (again: boolean) => {
    if (!Number.isFinite(amount) || amount === 0) {
      setErr(t('Nhập số tiền hợp lệ (vd 35k, 1.5tr, 35000)'));
      reveal(amountBox.current); pulse(amountBox.current, 'shake');
      return;
    }
    if (!cat) {
      setErr(t('Chọn danh mục'));
      reveal(catBox.current); pulse(catBox.current, 'shake');
      return;
    }
    const payload = { date, category: cat, amount, note: note.trim() };
    // Thu (hoặc hoàn tiền vào khoản chi) = tiền vào → xanh; chi = tiền ra → đỏ
    const inflow = (current?.flow ?? flow) === 'in';
    fx({ dir: inflow === amount > 0 ? 'in' : 'out', amount, label: cat });
    if (editing) { updateTx(editing, payload); onClose(); return; }
    addTx(payload);
    if (!again) { onClose(); return; }
    setSaved((s) => ({ n: (s?.n ?? 0) + 1, text: `${show(amount)} đ · ${cat}` }));
    setAmountText(''); setNote(''); setTaps([]); setErr('');
    reveal(amountBox.current);
    if (desktop) amountRef.current?.focus();
  };
  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save(false); }
  };
  // Enter ở ô ghi chú: thoát chế độ ghi chú trước (để thấy lỗi nếu thiếu số tiền/danh mục), rồi lưu như trước.
  const onNoteEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) leaveNote();
    onEnter(e);
  };

  const tone = TONE[flow];
  const rel = REL[diffDays(date, today)];
  const hint = current ? current.note : cat ? t('Đang chọn: {x}', { x: cn(cat) }) : t('Chọn danh mục cho khoản này.');

  return (
    <Modal
      open={open} onClose={onClose} wide="xl" keepMounted fixedHeight={!editing} compact={phone && noteMode} onSwipe={editing || !onTab || noteMode ? undefined : swipeStep} title={editing ? t('Sửa giao dịch') : t('Nhập nhanh')}
      tabs={!editing && onTab ? <SheetTabs tab={tab} onTab={onTab} /> : undefined}
      footer={onCal ? undefined : (
        <div className="flex w-full flex-col gap-2">
          {err && <p role="alert" className="fade-in rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700">{err}</p>}
          {!err && saved && (
            <p key={saved.n} role="status" className="fade-in flex min-w-0 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[13.5px] font-semibold text-emerald-800">
              <Check size={16} strokeWidth={3} className="shrink-0" />
              <span className="truncate">{t('Đã nhập {n} khoản · vừa rồi {x}', { n: saved.n, x: saved.text })}</span>
            </p>
          )}
          <div className="flex gap-2">
            {editing && (
              <Btn kind="danger" className="h-12! rounded-2xl!" onClick={() => { if (confirm(t('Xoá giao dịch này?'))) { deleteTx(editing); onClose(); } }}>
                <Trash2 size={16} />{t('Xoá')}
              </Btn>
            )}
            {!editing && (
              <Btn onClick={() => save(true)} className="h-12! rounded-2xl! px-3.5!">
                <Plus size={17} strokeWidth={2.4} />{t('Nhập tiếp')}
              </Btn>
            )}
            <button
              type="button" onClick={() => save(false)} data-quick-save=""
              className={`inline-flex h-12 min-w-0 flex-1 select-none items-center justify-center rounded-2xl bg-gradient-to-b px-4 text-[16px] font-bold ring-1 ring-inset transition-[transform,filter,box-shadow,background-color] duration-300 hover:brightness-[1.04] active:scale-[.98] ${tone.btn}`}
            >
              {editing ? t('Lưu thay đổi') : t(tone.save)}
            </button>
          </div>
        </div>
      )}
    >
      {onCal && <CalendarPane open={open} />}
      <div hidden={onCal} className="grid grid-cols-1 gap-2 sm:gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:grid-rows-[auto_auto_minmax(0,1fr)] md:items-start md:gap-x-5">
        {/* Loại · ngày · số tiền: ghim ở đầu khung, cuộn danh mục/ghi chú phía dưới vẫn luôn thấy để khỏi nhầm */}
        <div
          data-quick-pin=""
          className="sticky -top-1 z-10 -mx-4 -mt-1 flex flex-col gap-2 bg-white px-4 pb-1 pt-1 sm:-mx-5 sm:gap-3 sm:px-5 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-gradient-to-b after:from-white after:to-transparent md:col-start-1 md:row-start-1"
        >
          {/* Thứ tự: Tiền chi | Tiền thu + ngày → ghi chú → số tiền (đủ rộng). Đang gõ ghi chú trên điện thoại: chỉ còn ô ghi chú. */}
          <div hidden={noteMode} className="flex items-center gap-2">
            <FlowSwitch flow={flow} onChange={switchFlow} />
            <div className="flex h-11 min-w-0 flex-1 items-center rounded-2xl bg-white ring-1 ring-inset ring-slate-900/[.08]">
              <StepBtn label={t('Ngày trước')} onClick={() => setDate((d) => addDays(d, -1))}><ChevronLeft size={20} /></StepBtn>
                <div className="@container relative flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl transition-colors hover:bg-slate-900/[.05] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600/60">
                  <span key={date} className="fade-in flex min-w-0 items-center gap-2">
                    <span className="whitespace-nowrap font-display text-[15px] font-semibold text-ink tabular sm:text-[16px]">
                      {fmtDate(date).slice(0, 5)}<span className="hidden @min-[170px]:inline">{fmtDate(date).slice(5)}</span>{' '}
                      <span className="text-[0.9em] font-medium text-muted">{t(WD[weekday(date)])}</span>
                    </span>
                    {rel && <span className="hidden whitespace-nowrap rounded-full bg-brand-600/10 px-2 py-0.5 text-[11.5px] font-semibold text-brand-800 @min-[236px]:inline">{t(rel)}</span>}
                  </span>
                  <input
                    type="date" aria-label={t('Ngày')} value={date} required
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* trình duyệt cũ: tự mở khi chạm */ } }}
                    className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
                  />
                </div>
              <StepBtn label={t('Ngày sau')} onClick={() => setDate((d) => addDays(d, 1))}><ChevronRight size={20} /></StepBtn>
            </div>
          </div>
          <div className="rounded-2xl bg-white/80 shadow-[0_1px_2px_rgba(15,23,42,.05)] ring-1 ring-slate-900/[.06] transition-shadow focus-within:ring-2 focus-within:ring-brand-600/45">
          <div className={`flex items-center ${noteMode ? 'gap-1 px-2.5 py-1' : 'gap-2.5 px-3 py-0.5 sm:py-2'}`}>
            <label htmlFor={noteId} className={`shrink-0 text-[13.5px] font-semibold text-ink-2 ${noteMode ? 'sr-only' : 'w-[52px] sm:w-[60px]'}`}>{t('Ghi chú')}</label>
            <input
              ref={noteRef} id={noteId} value={note} autoComplete="off" enterKeyHint="done" placeholder={t('Chưa nhập (tuỳ chọn)')}
              onChange={(e) => { setNote(e.target.value); setNoteDone(false); }} onKeyDown={onNoteEnter}
              onFocus={() => { setNoteDone(false); if (phone) setNoteMode(true); }}
              onBlur={(e) => { if (!sugBox.current?.contains(e.relatedTarget as Node | null)) setNoteMode(false); }}
              className="h-10 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-slate-400 sm:h-11"
            />
            {note && (
              <button type="button" aria-label={t('Xoá ghi chú')} onMouseDown={(e) => e.preventDefault()} onClick={() => { setNote(''); setNoteDone(false); noteRef.current?.focus(); }} className="fade-in flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-slate-900/[.06] active:scale-90">
                <X size={16} />
              </button>
            )}
            {noteMode && (
              <button
                type="button" data-note-done="" onMouseDown={(e) => e.preventDefault()} onClick={leaveNote}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-brand-600/10 px-2.5 text-[13px] font-semibold text-brand-800 transition active:scale-95"
              ><Check size={15} strokeWidth={2.8} aria-hidden="true" />{t('Xong')}</button>
            )}
          </div>
          </div>
          <div hidden={noteMode} className="flex flex-col gap-2 sm:gap-3">
          <label htmlFor={amountId} className="sr-only">{t('Số tiền')}</label>
          <div ref={amountBox} className={`relative flex h-12 items-center sm:h-14 rounded-xl ring-1 transition-[box-shadow,background-color] duration-300 focus-within:ring-2 ${tone.box}`}>
            <input
              id={amountId} ref={amountRef} value={amountText} onChange={onAmountChange} onKeyDown={onEnter}
              inputMode="numeric" enterKeyHint="done" autoComplete="off" placeholder="0"
              className="h-full min-w-0 flex-1 bg-transparent pl-3.5 font-display text-[26px] sm:text-[28px] font-bold tracking-[-0.02em] text-ink tabular outline-none placeholder:text-slate-300"
            />
            {amountText && (
              <button type="button" aria-label={t('Xoá số tiền')} onClick={clearAmount} className="fade-in flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-slate-900/[.06] active:scale-90">
                <X size={17} />
              </button>
            )}
            <span aria-hidden="true" className="pl-1 pr-3.5 font-display text-[18px] font-semibold text-faint">đ</span>
            {fly.map((f) => (
              <span
                key={f.id} aria-hidden="true" onAnimationEnd={() => setFly((l) => l.filter((x) => x.id !== f.id))}
                className={`fly pointer-events-none absolute -top-2 font-display text-[15px] font-bold ${tone.fly}`}
                style={{ right: 46 + (f.id % 3) * 16 }}
              >{f.label}</span>
            ))}
          </div>
          {typedWords && (
            <p className={`fade-in text-[12.5px] font-semibold ${Number.isFinite(amount) ? 'text-brand-800' : 'text-red-700'}`}>
              {Number.isFinite(amount) ? `= ${show(amount)} đ` : t('Chưa hiểu số tiền — gõ 35k, 1.5tr hoặc 35000')}
            </p>
          )}
          </div>
        </div>

        {/* Mệnh giá: bấm nhiều lần = cộng dồn vào ô số tiền đang ghim phía trên */}
        <div hidden={noteMode} data-quick-notes="" className="grid grid-cols-5 gap-1.5 sm:rounded-2xl sm:bg-white/80 sm:p-2 sm:shadow-[0_1px_2px_rgba(15,23,42,.05)] sm:ring-1 sm:ring-slate-900/[.06] md:col-start-1 md:row-start-2">
          {NOTES.map((n) => <NoteChip key={n.v} n={n} count={counts.get(n.v) ?? 0} onClick={() => addNote(n)} />)}
          <button
            type="button" onClick={undo} disabled={!taps.length} aria-label={t('Hoàn tác lần cộng gần nhất')} title={t('Hoàn tác')}
            className="flex h-9 items-center justify-center rounded-xl bg-white text-ink-2 ring-1 ring-inset ring-slate-900/10 transition hover:bg-slate-50 active:scale-[.93] disabled:opacity-40 sm:h-11"
          >
            <Undo2 size={18} />
          </button>
        </div>

        {/* Danh mục */}
        <section ref={catBox} aria-labelledby={catsId} hidden={noteMode} data-quick-cats="" className="md:col-start-2 md:row-span-3 md:row-start-1">
          <h3 id={catsId} className="max-sm:sr-only sm:mb-2 sm:px-0.5 sm:text-[13.5px] sm:font-semibold sm:text-ink-2">{t('Danh mục')}</h3>
          {/* Dựng sẵn cả hai lưới (chi / thu), đổi tab chỉ ẩn/hiện → không phải dựng lại; hiệu ứng lần lượt vẫn chạy lại khi hiện. */}
          {(['out', 'in'] as const).map((f) => (
            <div key={f} hidden={flow !== f} className="stagger grid grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2 md:grid-cols-3">
              {byFlow[f].map((c) => <CatTile key={c.order} c={c} on={cat === c.name} onPick={pick} />)}
              <Link
                href="/huong-dan/" onClick={onClose}
                className="flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-dashed border-slate-900/15 px-0.5 text-center text-[11.5px] sm:min-h-[84px] sm:gap-1.5 sm:px-1 sm:text-[12px] font-semibold leading-tight text-muted transition hover:bg-white/70 active:scale-[.95]"
              >
                <PencilLine size={18} />{t('Sửa danh mục')}
              </Link>
            </div>
          ))}
          <p key={cat} className="fade-in mt-2 min-h-[2.6em] px-0.5 text-[12.5px] leading-snug text-faint max-sm:sr-only">{hint}</p>
        </section>

        {/* Gợi ý ghi chú (điện thoại: hiện khi đang ở chế độ ghi chú, ngay dưới ô ghi chú ở trên cùng) */}
        <div className="empty:hidden rounded-2xl bg-white/80 shadow-[0_1px_2px_rgba(15,23,42,.05)] ring-1 ring-slate-900/[.06] md:col-start-1 md:row-start-3">
          {(listMode ? (noteMode || groups.length > 0) : !phone && groups.length > 0) && (listMode ? (
            <div ref={sugBox} role="group" aria-label={t('Gợi ý ghi chú')} data-note-suggest="" className="fade-in px-2 pb-2">
              {noteMode && (
                <p data-note-ctx="" className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] text-faint">
                  <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf.get(cat) ?? '#cbd5e1' }} aria-hidden="true" />
                  <span className="min-w-0 truncate">
                    <b className="font-semibold text-muted">{cat || t('Chưa chọn danh mục')}</b>
                    {' · '}{noAmount ? t('chưa nhập số tiền') : <b className="font-semibold text-muted">{show(amount)} đ</b>}
                  </span>
                </p>
              )}
              {groups.length === 0 ? (
                <p className="px-1 py-1 text-[12px] text-faint">{t('Chưa có gợi ý phù hợp — cứ gõ ghi chú mới.')}</p>
              ) : (
                <>
                  {noAmount && groups.some((g) => g.items.some((x) => x.amount !== 0)) && (
                    <p className="px-1 pb-1 text-[10.5px] text-faint">{t('Chạm một gợi ý để điền cả ghi chú và số tiền.')}</p>
                  )}
                  <div className="overflow-hidden rounded-xl bg-slate-900/[.035] ring-1 ring-inset ring-slate-900/[.05]">
                    {groups.map((g) => (
                      <div key={g.category} data-sug-cat={g.category} className="border-b border-slate-900/[.05] pb-0.5 last:border-b-0">
                        <div className="flex items-center gap-1.5 px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold text-muted">
                          <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf.get(g.category) }} aria-hidden="true" />
                          <span className="truncate">{cn(g.category)}</span>
                          {g.category === cat && <span className="shrink-0 font-normal text-faint">· {t('đang chọn')}</span>}
                        </div>
                        {g.items.map((x) => (
                          <button
                            key={x.note} type="button" data-sug="" onMouseDown={(e) => e.preventDefault()} onClick={() => pickNote(x)}
                            className="flex min-h-10 w-full touch-manipulation items-center gap-2 px-2.5 py-1 text-left text-[12.5px] leading-snug text-ink-2 transition-colors hover:bg-white/70 active:bg-white"
                          >
                            <span className="line-clamp-2 min-w-0 flex-1 text-wrap"><Marked s={x.note} marks={x.marks} /></span>
                            {noAmount && x.amount !== 0 && <span data-sug-amt="" className={`shrink-0 font-display text-[12px] font-semibold tabular ${flow === 'in' ? 'amt-in' : 'amt-out'}`}>{show(x.amount)}</span>}
                            {x.count > 1 && <span className="shrink-0 text-[11px] font-medium text-faint">×{x.count}</span>}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div ref={sugBox} data-note-suggest="" className="scroll-thin -mt-1 flex gap-1.5 overflow-x-auto px-3 pb-3">
              {groups.flatMap((g) => g.items).map((x) => (
                <button
                  key={`${x.category}|${x.note}`} type="button" data-sug="" onClick={() => pickNote(x)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-slate-900/[.05] px-3 text-[13px] font-medium text-ink-2 transition hover:bg-slate-900/[.08] active:scale-95"
                >
                  {!cat && <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf.get(x.category) }} aria-hidden="true" />}
                  {x.note}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/** Chữ `s` với các đoạn khớp (`marks`) được tô đậm. */
function Marked({ s, marks }: { s: string; marks: [number, number][] }) {
  const out: ReactNode[] = [];
  let p = 0;
  for (const [a, b] of marks) {
    if (a > p) out.push(s.slice(p, a));
    out.push(<b key={a} className="font-bold text-ink">{s.slice(a, b)}</b>);
    p = b;
  }
  if (p < s.length) out.push(s.slice(p));
  return <>{out}</>;
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-8 shrink-0 items-center justify-center rounded-xl text-ink-2 sm:w-10 transition hover:bg-slate-900/[.06] active:scale-90">
      {children}
    </button>
  );
}

function FlowSwitch({ flow, onChange }: { flow: Flow; onChange: (f: Flow) => void }) {
  return (
    <div role="group" aria-label={t('Loại giao dịch')} data-quick-flow="" className="relative grid shrink-0 grid-cols-2 rounded-2xl bg-slate-900/[.055] p-1 ring-1 ring-inset ring-slate-900/[.04]">
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 w-[calc(50%-4px)] overflow-hidden rounded-xl shadow-[0_8px_18px_-12px_rgba(15,23,42,.45)] ring-1 ring-inset ring-white/60 transition-transform duration-[450ms] ease-spring"
        style={{ transform: flow === 'in' ? 'translateX(100%)' : 'none' }}
      >
        {(['out', 'in'] as const).map((f) => (
          <span key={f} className={`absolute inset-0 bg-gradient-to-br transition-opacity duration-300 ${TONE[f].pill}`} style={{ opacity: flow === f ? 1 : 0 }} />
        ))}
      </span>
      {(['out', 'in'] as const).map((f) => (
        <button
          key={f} type="button" aria-pressed={flow === f} onClick={() => onChange(f)}
          className={`relative h-9 whitespace-nowrap rounded-xl px-2.5 text-[14px] font-semibold transition-colors sm:px-4 sm:text-[15px] duration-300 ${flow === f ? TONE[f].on : 'text-muted hover:text-ink'}`}
        >{t(TONE[f].label)}</button>
      ))}
    </div>
  );
}

function NoteChip({ n, count, onClick }: { n: Note; count: number; onClick: () => void }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={t('Cộng {x}', { x: n.label })}
      className="relative flex h-9 items-center justify-center rounded-xl font-display text-[14.5px] sm:h-11 font-bold text-ink tabular ring-1 ring-inset transition-[transform,filter] duration-150 hover:brightness-[1.03] active:scale-[.93]"
      style={{ background: `linear-gradient(180deg, ${mixWhite(n.color, 0.9)}, ${mixWhite(n.color, 0.8)})`, ['--tw-ring-color' as string]: mixWhite(n.color, 0.55) }}
    >
      <span aria-hidden="true" className="absolute inset-x-2.5 bottom-[3px] h-[3px] rounded-full opacity-80 sm:bottom-1" style={{ background: n.color }} />
      {n.label}
      {count > 0 && (
        <span
          key={count} aria-hidden="true"
          className="pop absolute -right-1 -top-1.5 min-w-[20px] rounded-full px-1 text-center font-sans text-[11px] font-bold leading-[18px] text-white shadow-[0_2px_6px_-2px_rgba(15,23,42,.5)]"
          style={{ background: mixBlack(n.color, 0.3) }}
        >×{count}</span>
      )}
    </button>
  );
}

const CatTile = memo(function CatTile({ c, on, onPick }: { c: Category; on: boolean; onPick: (name: string) => void }) {
  const fg = onColor(c.color);
  return (
    <button
      type="button" aria-pressed={on} onClick={() => onPick(c.name)}
      className={`relative flex min-h-[58px] flex-col items-center justify-start gap-0.5 rounded-2xl px-0.5 pb-1 pt-1 text-center sm:min-h-[84px] sm:gap-1.5 sm:px-1 sm:pb-2 sm:pt-2.5 transition-[background-color,box-shadow,transform] duration-200 active:scale-[.95] ${on ? '' : 'bg-white/75 shadow-[0_1px_2px_rgba(15,23,42,.04)] ring-1 ring-inset ring-slate-900/[.07] hover:bg-white'}`}
      style={on ? { background: mixWhite(c.color, 0.86), boxShadow: `inset 0 0 0 2px ${c.color}, 0 10px 20px -14px ${c.color}` } : undefined}
    >
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 max-sm:[&>svg]:h-[15px] max-sm:[&>svg]:w-[15px] sm:h-9 sm:w-9 sm:rounded-xl"
        style={{ background: on ? c.color : mixWhite(c.color, 0.84), color: on ? fg : mixBlack(c.color, 0.25) }}
      >
        <CategoryIcon order={c.order} size={19} strokeWidth={2.1} />
      </span>
      <span className="line-clamp-2 text-balance break-words text-[11.5px] font-semibold leading-[1.2] text-ink sm:text-[12px] sm:leading-[1.25]">{cn(c.name)}</span>
      {on && (
        <span aria-hidden="true" className="pop absolute right-1 top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full" style={{ background: c.color, color: fg }}>
          <Check size={12} strokeWidth={3.2} />
        </span>
      )}
    </button>
  );
});
