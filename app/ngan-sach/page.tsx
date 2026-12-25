'use client';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Copy, Sigma, Undo2, WalletCards } from 'lucide-react';
import { Btn, Card, Hint, IconAction, Modal, PageTitle } from '@/components/ui';
import { AVG_N, AVG_ORDERS, averageSpend, hasActual, isCountedPeriod, priorPeriods, roundStep } from '@/lib/domain/average';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { groupRowBg, groupRowText, mixWhite } from '@/lib/domain/colorScale';
import { fmtDM } from '@/lib/domain/dates';
import { addPeriods, listPeriods, periodEnd, periodLabel, periodOf, periodShort, periodStart, prevPeriod } from '@/lib/domain/period';
import { planOf, type Plan } from '@/lib/domain/plan';
import { toneClass, toneOf, type Tone } from '@/lib/domain/tone';
import { fmt, fmtPct, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { Rich } from '@/components/Rich';
import { cn, t } from '@/lib/i18n';

function NumCell({ value, onCommit, allowEmpty, tone, label, compact, auto }: { value: number | undefined; onCommit: (n: number | null) => void; allowEmpty?: boolean; tone?: Tone; label?: string; compact?: boolean; /** số đang do app tự tính: chữ nhạt cho khác số tự nhập */ auto?: boolean }) {
  const [v, setV] = useState<string | null>(null);
  const start = useRef(''); // chữ trong ô lúc vừa chạm vào
  const commit = () => {
    if (v === null) return;
    // Chưa gõ gì thì không lưu: số của ô có thể vừa đổi (sang kỳ khác, máy khác đồng bộ tới), lưu lại chữ cũ là ghi đè sai
    if (v === start.current) { setV(null); return; }
    if (v.trim() === '') { if (allowEmpty && value !== undefined) onCommit(null); }
    else {
      const n = parseAmount(v);
      if (Number.isFinite(n) && n !== value) onCommit(n);
    }
    setV(null);
  };
  return (
    <input
      inputMode="numeric" enterKeyHint="next" data-plan-in="" value={v ?? (value === undefined ? '' : fmt(value, '0'))} aria-label={label}
      onFocus={(e) => { const el = e.currentTarget; start.current = value === undefined ? '' : String(value); setV(start.current); window.setTimeout(() => { if (document.activeElement === el) el.select(); }, 0); /* chọn hết SAU khi ô vẽ lại số thô, kẻo gõ số mới bị nối vào số cũ; đã sang ô khác thì thôi, vì select() kéo con trỏ về ô cũ */ }}
      onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        // Nhập nhanh: Enter lưu ô này và nhảy sang ô kế hoạch kế tiếp (ô cuối thì chỉ lưu)
        const el = e.currentTarget;
        const all = [...(el.closest('table')?.querySelectorAll<HTMLInputElement>('input[data-plan-in]') ?? [])];
        const next = all[all.indexOf(el) + 1];
        el.blur();
        next?.focus();
      }}
      className={`input-cell amt rounded-lg border border-amber-300/50 text-right font-medium outline-none transition hover:border-amber-400/70 focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15 ${compact ? 'h-10 w-[5.4rem] px-1 text-[12.5px]' : 'w-[6.8rem] px-2 py-0.5 text-[13.5px]'} ${auto && v === null ? 'text-muted' : toneClass(value, tone)}`}
    />
  );
}

function NoteCell({ item, full }: { item: string; full?: boolean }) {
  const { data, setBudgetNote } = useApp();
  const cur = data.budgetNotes.find((n) => n.item === item)?.note ?? '';
  const [v, setV] = useState<string | null>(null);
  return (
    <textarea
      rows={1} value={v ?? cur} placeholder="…"
      onFocus={() => setV(cur)} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v !== null && v !== cur) setBudgetNote(item, v.trim()); setV(null); }}
      className={`resize-y rounded-lg border px-2 py-1 text-[13px] leading-tight text-muted outline-none transition-[height,background-color,border-color] duration-200 focus:h-24 focus:border-brand-600/50 focus:bg-white focus:text-ink ${full ? 'mt-1 block h-10 w-full border-slate-900/10 bg-white/70 text-[14px]' : 'h-8 w-full min-w-[12rem] border-transparent bg-transparent hover:border-slate-900/10'}`}
      aria-label={`${t('Ghi chú')} ${t(item)}`}
    />
  );
}

/** Một dòng của bảng. `actual` = kết quả thực tế của một kỳ; `avg: false` = không lấy trung bình. */
type Row =
  | { k: 'group'; label: string; color: string; short?: string }
  | { k: 'cat'; order: number; name: string; color: string; tone?: Tone }
  | { k: 'calc'; label: string; plan: (c: Plan) => number; actual: (q: string) => number; pct?: boolean; strong?: boolean; tone?: Tone; item?: string; avg?: boolean; short?: string };

const CARRY = 'Số dư chuyển sang';
const HELD = 'Trừ tiền giữ hộ';
const CAN_SAVE = 'Có thể tiết kiệm';

export default function BudgetPage() {
  const { model, data, today, setBudget, copyBudget, applyBudget, setCarry } = useApp();
  const first = data.settings.first_period;
  const phone = usePhone();
  const curP = periodOf(today);
  const [p, setP] = useState(curP); // mặc định: kỳ của ngày hiện tại
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false); // cửa sổ xem trước đang mở
  const [mode, setMode] = useState<'avg' | 'actual'>('avg'); // Take Average / Lấy số chi thực tế
  const [undo, setUndo] = useState<{ p: string; msg: string; items: { item: string; amount: number | null }[]; carry?: number } | null>(null);
  // Thanh Hoàn tác tự ẩn sau ít giây
  useEffect(() => {
    if (!undo) return;
    const tm = window.setTimeout(() => setUndo(null), 15000);
    return () => window.clearTimeout(tm);
  }, [undo]);

  // Kỳ để chọn: từ kỳ đầu tiên của dữ liệu đến 12 kỳ sau kỳ hiện tại
  const choices = useMemo(() => {
    let n = 1;
    while (addPeriods(first, n) <= addPeriods(curP, 12)) n++;
    return listPeriods(first, n);
  }, [first, curP]);
  const idx = choices.indexOf(p);
  /** Đổi kỳ: lưu ô đang gõ dở vào ĐÚNG kỳ cũ trước (Safari không tự rời ô khi chạm nút). */
  const goTo = (q: string) => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && el.matches('input[data-plan-in]')) el.blur();
    setP(q);
  };

  const prior = useMemo(() => priorPeriods(p), [p]);
  const counted = prior.filter((q) => isCountedPeriod(q, first, today));
  const plan = useMemo(() => planOf(model, p), [model, p]);
  const carryTyped = model.carryTyped(p);
  const saveTyped = model.budgetTyped(p, ROLE.deposit);
  const flowsOf = useMemo(() => {
    const m = new Map<string, ReturnType<typeof model.flows>>();
    return (q: string) => { let f = m.get(q); if (!f) { f = model.flows(q); m.set(q, f); } return f; };
  }, [model]);

  const cat = (o: number): Row => {
    const c = data.categories.find((x) => x.order === o);
    return { k: 'cat', order: o, name: model.name(o), color: c?.color ?? '#999999', tone: toneOf(c) };
  };
  const srcActual = (q: string) => model.carry(q) + flowsOf(q).income;
  const outActual = (q: string) => { const f = flowsOf(q); return f.fixed + f.flex + f.repay; };
  const ownSrc = (q: string) => srcActual(q) - model.carryHeld(q); // nguồn tiền của chính mình
  const canSave = (q: string) => ownSrc(q) - outActual(q);
  const anyHeld = [p, ...prior].some((q) => model.carryHeld(q) > 0);
  const rows: Row[] = [
    { k: 'group', label: 'NGUỒN TIỀN', color: COLORS.income },
    { k: 'calc', label: 'Số dư chuyển sang', short: 'Dư chuyển sang', plan: (c) => c.carry, actual: (q) => model.carry(q), item: CARRY, avg: false },
    ...INCOME_ORDERS.map(cat),
    { k: 'calc', label: 'Tổng nguồn tiền', tone: 'in', plan: (c) => c.source, actual: srcActual, strong: true },
    { k: 'group', label: 'A. CHI PHÍ CỐ ĐỊNH · bắt buộc hằng tháng', color: COLORS.fixed },
    ...FIXED_ORDERS.map(cat),
    { k: 'calc', label: 'Tổng chi cố định', tone: 'out', plan: (c) => c.fixed, actual: (q) => flowsOf(q).fixed, strong: true },
    { k: 'group', label: 'B. CHI PHÍ LINH ĐỘNG · điều chỉnh được', color: COLORS.flex },
    ...FLEX_ORDERS.map(cat),
    { k: 'calc', label: 'Tổng chi linh động', tone: 'out', plan: (c) => c.flex, actual: (q) => flowsOf(q).flex, strong: true },
    { k: 'group', label: 'C. TRẢ NỢ · tiền gốc phải trả, không phải chi tiêu mới', short: 'C. TRẢ NỢ · tiền gốc phải trả', color: COLORS.debt },
    cat(ROLE.repay),
    { k: 'calc', label: 'TỔNG CHI & TRẢ NỢ (A + B + C)', tone: 'out', plan: (c) => c.outTotal, actual: outActual, strong: true, item: 'TỔNG CHI & TRẢ NỢ (A + B + C)', short: 'Tổng chi & trả nợ' },
    { k: 'group', label: 'D. TIẾT KIỆM · để dành trước khi tiêu', short: 'D. TIẾT KIỆM · để dành', color: COLORS.saving },
    ...(anyHeld ? [{ k: 'calc', label: HELD, plan: (c) => c.held, actual: (q) => model.carryHeld(q), tone: 'loan', avg: false } satisfies Row] : []),
    { k: 'calc', label: 'Có thể tiết kiệm (nguồn tiền − chi − trả nợ − tiền giữ hộ)', plan: (c) => c.saving, actual: canSave, tone: 'in', short: CAN_SAVE },
    cat(ROLE.deposit),
    { k: 'calc', label: 'Tỷ lệ tiết kiệm / nguồn tiền', short: 'Tỷ lệ tiết kiệm', pct: true, plan: (c) => c.savingRate, actual: (q) => (ownSrc(q) > 0 ? (model.budgetTyped(q, ROLE.deposit) === undefined ? canSave(q) : flowsOf(q).deposit) / ownSrc(q) : 0) },
    { k: 'group', label: 'KẾT QUẢ', color: COLORS.balance },
    { k: 'calc', label: 'Còn lại cuối kỳ (chuyển sang kỳ sau)', plan: (c) => c.rest, actual: (q) => model.bookEnd(q), strong: true, tone: 'in', short: 'Còn lại cuối kỳ' },
    { k: 'calc', label: 'Tỷ lệ trả nợ / thu nhập (nên ≤ 30%)', short: 'Tỷ lệ trả nợ (≤ 30%)', pct: true, plan: (c) => c.repayRate, actual: (q) => (flowsOf(q).income ? flowsOf(q).repay / flowsOf(q).income : 0) },
  ];

  const actualOf = (r: Row, q: string): number | undefined => {
    if (!hasActual(q, first, today)) return undefined;
    if (r.k === 'cat') return model.sum(r.order, periodStart(q), periodEnd(q));
    if (r.k === 'calc') return r.actual(q);
    return undefined;
  };
  const avgOf = (r: Row): number | undefined => {
    if (!counted.length || (r.k === 'calc' && r.avg === false) || r.k === 'group') return undefined;
    const vals = counted.map((q) => actualOf(r, q) ?? 0);
    return vals.reduce((s, x) => s + x, 0) / vals.length;
  };
  const show = (r: Row, v: number | undefined): ReactNode => (v === undefined ? <span className="text-faint">–</span> : r.k === 'calc' && r.pct ? fmtPct(v, 1) : fmt(v, '–'));
  /** Màu của dòng tính: khoản "tiền vào" mà âm thì đỏ. */
  const calcTone = (r: Row, v: number | undefined) => (r.k !== 'calc' || !r.tone ? '' : r.tone === 'in' && (v ?? 0) < 0 ? 'amt-out' : `amt-${r.tone}`);
  const debtTone = (v: number) => (v > 0.3 ? 'alert' : v > 0.2 ? 'warn' : '');

  const canCopy = !model.hasBudget(p) && p > first && model.hasBudget(prevPeriod(p));

  // Take Average: trung bình chi 4 kỳ gần nhất của từng danh mục chi, làm tròn 10,000đ
  const proposal = useMemo(() => AVG_ORDERS.map((o) => {
    const avg = averageSpend(model, o, prior, first, today);
    const now = model.budget(p, o);
    const next = avg === undefined ? now : roundStep(avg);
    return { order: o, name: model.name(o), color: data.categories.find((c) => c.order === o)?.color ?? '#999', now, next };
  }), [model, prior, first, today, p, data.categories]);
  // Lấy số chi thực tế của kỳ đang chọn (kỳ đang chạy: tính đến hôm nay) làm kế hoạch, giữ nguyên số đồng
  const canActual = hasActual(p, first, today);
  const proposalActual = useMemo(() => AVG_ORDERS.map((o) => ({
    order: o, name: model.name(o), color: data.categories.find((c) => c.order === o)?.color ?? '#999',
    now: model.budget(p, o), next: canActual ? model.sum(o, periodStart(p), periodEnd(p)) : model.budget(p, o),
  })), [model, p, canActual, data.categories]);
  const list = mode === 'actual' ? proposalActual : proposal;
  const changes = list.filter((x) => x.next !== x.now);
  const apply = () => {
    const msg = mode === 'actual' ? t('Đã đặt kế hoạch {p} bằng số chi thực tế.', { p: t(periodLabel(p)) }) : t('Đã áp dụng trung bình {n} kỳ cho {p}.', { n: counted.length, p: t(periodLabel(p)) });
    setUndo({ p, msg, items: changes.map((x) => ({ item: x.name, amount: x.now })) });
    applyBudget(p, changes.map((x) => ({ item: x.name, amount: x.next })));
    setConfirm(false);
  };
  /** Đặt kế hoạch của MỘT danh mục = số cho trước (chạm số thực tế / trung bình), có Hoàn tác. */
  const fillOne = (r: Extract<Row, { k: 'cat' }>, v: number) => {
    if (v === model.budgetTyped(p, r.order)) return;
    setUndo({ p, msg: t('Đã đặt kế hoạch {c} = {v}.', { c: cn(r.name), v: fmt(v, '0') }), items: [{ item: r.name, amount: isSave(r) ? saveTyped ?? null : model.budget(p, r.order) }] });
    setBudget(p, r.name, v);
  };
  const isExpense = (r: Row) => r.k === 'cat' && AVG_ORDERS.includes(r.order);
  const isSave = (r: Row) => r.k === 'cat' && r.order === ROLE.deposit;
  /** Số kế hoạch đang dùng của một danh mục (Gửi tiết kiệm chưa nhập: cả phần có thể tiết kiệm). */
  const planNow = (r: Extract<Row, { k: 'cat' }>) => (isSave(r) ? plan.deposit : model.budget(p, r.order));

  const cols = phone ? 3 : 6 + AVG_N;
  const noteOf = (r: Row) => (r.k === 'cat' ? r.name : r.k === 'calc' ? r.item : undefined);
  const toggle = (key: string) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const rowKey = (r: Row) => (r.k === 'cat' ? `c${r.order}` : r.label);

  const planCell = (r: Row): ReactNode => {
    // Gửi tiết kiệm: chưa nhập thì hiện số tự tính (chữ nhạt); xoá trống ô = về số tự tính
    if (r.k === 'cat' && isSave(r)) {
      return <NumCell compact={phone} label={`${t('Kế hoạch')} ${cn(r.name)}`} value={plan.deposit} auto={saveTyped === undefined} allowEmpty tone={r.tone} onCommit={(n) => { if (n !== null || saveTyped !== undefined) setBudget(p, r.name, n); }} />;
    }
    if (r.k === 'cat') return <NumCell compact={phone} label={`${t('Kế hoạch')} ${cn(r.name)}`} value={model.budget(p, r.order)} onCommit={(n) => setBudget(p, r.name, n ?? 0)} tone={r.tone} />;
    // Kỳ nào cũng nhập được. Từ kỳ thứ hai: chưa nhập thì app tự tính từ kỳ trước, xoá trống ô = trả về số tự tính
    if (r.k === 'calc' && r.item === CARRY) {
      return (
        <NumCell
          compact={phone} label={t('Số dư chuyển sang')} value={model.carry(p)} auto={carryTyped === undefined} allowEmpty={p > first}
          onCommit={(n) => { if (n !== null || carryTyped !== undefined) setCarry(p, n); }}
        />
      );
    }
    if (r.k === 'calc') {
      const v = r.plan(plan);
      return <span className={`${calcTone(r, v)} ${r.label.startsWith('Tỷ lệ trả nợ') ? debtTone(v) : ''}`}>{r.pct ? fmtPct(v, 1) : fmt(v, '–')}</span>;
    }
    return null;
  };

  /** Dòng nhỏ dưới Có thể tiết kiệm khi kế hoạch chi vượt cả tiền của mình, tức là lấn vào tiền giữ hộ. */
  const heldNote = (): ReactNode => (plan.held > 0 && plan.saving < 0 ? (
    <tr data-held-note="">
      <td colSpan={cols} className="!whitespace-normal bg-white/70 text-[12.5px] leading-snug text-ink-2">
        <span className={phone ? '' : 'sticky left-3 inline-block'}>{t('Kế hoạch này tiêu vào {x} tiền giữ hộ. Nên giảm chi.', { x: fmt(Math.min(plan.held, -plan.saving)) })}</span>
      </td>
    </tr>
  ) : null);

  /** Dòng nhỏ dưới Gửi tiết kiệm khi số đã nhập lớn hơn phần có thể tiết kiệm. */
  const saveNote = (item: string): ReactNode => {
    if (!saveTyped || saveTyped <= plan.saving) return null;
    return (
      <tr data-save-note="">
        <td colSpan={cols} className="!whitespace-normal bg-white/70">
          <div className={`flex items-center gap-2 text-[12.5px] leading-snug text-ink-2 ${phone ? 'justify-between' : 'sticky left-3 w-fit'}`}>
            <span className="min-w-0">{t('Vượt {x} so với số có thể tiết kiệm. Giảm chi hoặc giảm số này.', { x: fmt(saveTyped - plan.saving) })}</span>
            <Btn small className="h-10! shrink-0" data-save-auto="" onClick={() => { setUndo({ p, msg: t('Đã trả về số app tự tính.'), items: [{ item, amount: saveTyped }] }); setBudget(p, item, null); }}>{t('Dùng số tự tính')}</Btn>
          </div>
        </td>
      </tr>
    );
  };

  /** Dòng nhỏ dưới Số dư chuyển sang khi người dùng tự nhập: so với sổ kỳ trước và nút trả về số tự tính. */
  const carryNote = (): ReactNode => {
    if (carryTyped === undefined || p <= first) return null;
    const book = model.carryBook(p), d = carryTyped - (book ?? 0);
    return (
      <tr data-carry-note="">
        <td colSpan={cols} className="!whitespace-normal bg-white/70">
          <div className={`flex items-center gap-2 text-[12.5px] leading-snug text-ink-2 ${phone ? 'justify-between' : 'sticky left-3 w-fit'}`}>
            <span className="min-w-0">
              {book === undefined ? t('Số dự kiến: kỳ trước chưa kết thúc. Sang kỳ này nhớ xem lại.')
                : d === 0 ? t('Bạn tự nhập, khớp với sổ kỳ trước.')
                  : t('Bạn tự nhập. Sổ kỳ trước còn {v}, lệch {d}.', { v: fmt(book, '0'), d: `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}` })}
            </span>
            <Btn small className="h-10! shrink-0" data-carry-auto="" onClick={() => { setUndo({ p, msg: t('Đã trả về số app tự tính.'), items: [], carry: carryTyped }); setCarry(p, null); }}>{t('Dùng số tự tính')}</Btn>
          </div>
        </td>
      </tr>
    );
  };

  /** Ô "Thực tế" của kỳ đang chọn: danh mục chi chạm vào = đặt kế hoạch bằng đúng số này. */
  const actualCell = (r: Row): ReactNode => {
    const v = actualOf(r, p);
    if (v === undefined) return <span className="text-faint">–</span>;
    if (r.k === 'calc') {
      if (r.item === CARRY) return <span className="amt text-muted">{fmt(v, '0')}</span>;
      return <span className={`amt ${calcTone(r, v)}`}>{show(r, v)}</span>;
    }
    if (r.k !== 'cat') return null;
    const now = planNow(r), save = isSave(r);
    if (save && v === 0) return <span className="text-faint">–</span>;
    if (!isExpense(r) && !save) return <span className="amt">{fmt(v, '–')}</span>;
    if (v === 0 && now === 0) return <span className="text-faint">–</span>;
    if (v === now) return <span className="amt inline-flex items-center justify-end gap-1 text-muted" title={t('Đã khớp kế hoạch')}>{!phone && <Check size={12} aria-hidden="true" />}{fmt(v, '0')}</span>;
    const label = t('Đặt kế hoạch {c} = {v}', { c: cn(r.name), v: fmt(v, '0') });
    return (
      <button
        type="button" onClick={() => fillOne(r, v)} aria-label={label} title={label} data-fill-actual={save ? 'save' : ''}
        className={`amt inline-flex min-h-10 w-full cursor-pointer touch-manipulation items-center justify-end gap-1 rounded-lg bg-white/70 px-1 text-[12px] font-semibold ring-1 ring-inset ring-slate-900/10 transition hover:bg-brand-600/10 hover:ring-brand-600/30 active:scale-95 desk:min-h-8 desk:text-[13px] ${v > now && !save ? 'text-[var(--money-out)]' : 'text-ink'}`}
      >
        {!phone && <ArrowLeft size={12} className="shrink-0 text-faint" aria-hidden="true" />}{fmt(v, '0')}
      </button>
    );
  };
  /** Máy tính: còn lại = kế hoạch − thực tế (đỏ khi đã vượt). */
  const leftCell = (r: Row): ReactNode => {
    const v = actualOf(r, p);
    if (v === undefined || r.k !== 'cat' || !(isExpense(r) || isSave(r))) return <span className="text-faint">–</span>;
    const d = planNow(r) - v;
    if (d === 0) return <span className="text-faint">–</span>;
    // Tiết kiệm nhiều hơn kế hoạch là tốt
    if (d < 0 && isSave(r)) return <span className="amt amt-in font-semibold" data-left={d}>+{fmt(-d)}</span>;
    return <span className={`amt font-semibold ${d < 0 ? 'amt-out' : 'text-ink-2'}`} data-left={d}>{d < 0 ? '−' : ''}{fmt(Math.abs(d))}</span>;
  };

  const periodPicker = (
    <div className="glass flex w-full items-center gap-0.5 rounded-full p-1 desk:inline-flex desk:w-auto" data-plan-picker="">
      <button type="button" onClick={() => idx > 0 && goTo(choices[idx - 1])} disabled={idx <= 0} aria-label={t('Kỳ trước')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30 sm:h-11 sm:w-11"><ChevronLeft size={19} /></button>
      <label className="relative min-w-0 flex-1 desk:min-w-[13rem]">
        <span className="sr-only">{t('Chọn kỳ kế hoạch')}</span>
        <select
          value={p} onChange={(e) => goTo(e.target.value)} data-plan-select=""
          className="h-10 w-full cursor-pointer appearance-none rounded-full bg-transparent pl-2 pr-7 text-center font-display text-[15px] font-semibold sm:h-11 sm:pl-3 sm:pr-8 text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
        >
          {choices.map((q) => <option key={q} value={q}>{t(periodLabel(q))}{q === curP ? ` · ${t('Kỳ này')}` : ''}</option>)}
        </select>
        <ChevronDown size={15} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
      </label>
      <button type="button" onClick={() => idx < choices.length - 1 && goTo(choices[idx + 1])} disabled={idx >= choices.length - 1} aria-label={t('Kỳ sau')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30 sm:h-11 sm:w-11"><ChevronRight size={19} /></button>
      {p !== curP && (
        <IconAction label={t('Kỳ này')} kind="tint" onClick={() => goTo(curP)} className="ml-0.5 h-10! w-10!"><CalendarCheck size={19} aria-hidden="true" /></IconAction>
      )}
    </div>
  );

  return (
    <>
      <PageTitle
        title={t('Kế hoạch ngân sách theo kỳ lương')}
        hint={<Rich text={t('đơn vị: đồng · {cell} là ô bạn có thể sửa')} parts={{ cell: <span className="rounded-md bg-[#fff8e1] px-1.5 py-0.5 font-semibold text-amber-900 ring-1 ring-amber-300/60">{t('ô vàng')}</span> }} />}
        right={periodPicker}
      />

      {undo && (
        // Thanh nổi sát đáy (trên thanh điều hướng): bấm một ô ở cuối bảng vẫn thấy ngay, không phải cuộn lên đầu trang
        <div role="status" data-avg-undo="" className="fade-in fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-40 flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2 text-[13.5px] font-semibold text-emerald-900 shadow-[0_8px_24px_-8px_rgba(15,23,42,.35)] ring-1 ring-emerald-200 desk:inset-x-auto desk:bottom-6 desk:right-6 desk:w-[26rem]">
          <span className="min-w-0">{undo.msg}</span>
          <button type="button" onClick={() => { applyBudget(undo.p, undo.items); if (undo.carry !== undefined) setCarry(undo.p, undo.carry); setUndo(null); }} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-emerald-800 ring-1 ring-emerald-300 transition active:scale-95"><Undo2 size={15} aria-hidden="true" />{t('Hoàn tác')}</button>
        </div>
      )}

      <Card
        flush className="mb-4" icon={WalletCards}
        title={<><span className="hidden sm:inline">{t(periodLabel(p))} </span><span className="sm:font-normal sm:text-muted"><span className="hidden sm:inline">· </span>{fmtDM(periodStart(p))} – {fmtDM(periodEnd(p))}</span></>}
        hint={t('Kết quả chi = số đã chi thực tế của từng kỳ. Trung bình tính trên các kỳ đã kết thúc trong {n} kỳ liền trước. Take Average đặt kế hoạch chi của kỳ đang chọn bằng trung bình đó, làm tròn 10,000đ.', { n: AVG_N })}
        right={(
          <div className="flex flex-wrap items-center justify-end gap-2">
            <IconAction label={t('Lấy số chi thực tế')} onClick={() => { setMode('actual'); setConfirm(true); }} disabled={!canActual} data-take-actual=""><ClipboardCheck size={19} aria-hidden="true" /></IconAction>
            {canCopy && <IconAction label={t('Sao chép kỳ trước')} onClick={() => copyBudget(prevPeriod(p), p)} data-copy-prev=""><Copy size={18} aria-hidden="true" /></IconAction>}
            <IconAction label={t('Take Average')} kind="primary" onClick={() => { setMode('avg'); setConfirm(true); }} disabled={counted.length === 0} data-take-avg=""><Sigma size={19} aria-hidden="true" /></IconAction>
          </div>
        )}
      >
        <div className={`tbl-wrap tbl-compact scroll-thin overflow-auto overscroll-x-contain ${phone ? '' : 'max-h-[78vh]'}`} data-plan-table="">
          <table className="tbl">
            <thead>
              <tr>
                {/* Điện thoại: cột Khoản mục ≈45% (đủ cho phần lớn tên trên một dòng; tên dài chia đều hai dòng), hai cột số co theo nội dung */}
                <th className="sticky-col text-left" style={phone ? { width: '45%' } : undefined} data-col-name="">{t('Khoản mục')}</th>
                <th className="whitespace-normal md:whitespace-nowrap">{t('Kế hoạch')}</th>
                <th className="whitespace-normal md:whitespace-nowrap" data-actual-head="">{phone ? t('Thực tế') : t('Thực tế kỳ này')}</th>
                {!phone && <th className="whitespace-nowrap">{t('Còn lại')}</th>}
                {!phone && prior.map((q) => {
                  const live = hasActual(q, first, today) && !isCountedPeriod(q, first, today);
                  return (
                    <th key={q} data-prior={q} className="whitespace-nowrap">
                      <div>{periodShort(q)}</div>
                      {live && <div className="text-[10.5px] font-medium text-amber-700">{t('đang chạy')}</div>}
                    </th>
                  );
                })}
                {!phone && <th className="whitespace-nowrap" data-avg-head="">{t('Trung bình {n} kỳ', { n: AVG_N })}</th>}
                {!phone && <th className="min-w-[14rem] text-left">{t('Ghi chú kế hoạch')}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                if (r.k === 'group') {
                  return (
                    <tr key={r.label} className="group">
                      <td colSpan={cols} style={{ background: groupRowBg(r.color), color: groupRowText(r.color) }}><span className="sticky left-3 inline-block">{t(phone && r.short ? r.short : r.label)}</span></td>
                    </tr>
                  );
                }
                const key = rowKey(r);
                const isOpen = open.has(key);
                const noteItem = noteOf(r);
                const avg = avgOf(r);
                const label = r.k === 'cat' ? cn(r.name) : t(phone && r.short ? r.short : r.label);
                const nameBg = r.k === 'cat' ? { background: mixWhite(r.color, 0.86) } : undefined;
                const strong = r.k === 'calc' && r.strong;
                return (
                  <Fragment key={key}>
                    <tr className={strong ? 'total' : ''} data-row={key}>
                      {/* Điện thoại: màu danh mục = dải màu sát mép trái ô (không chiếm chỗ như chấm tròn) */}
                      <td className="sticky-col" style={phone && r.k === 'cat' ? { ...nameBg, boxShadow: `inset 4px 0 0 ${r.color}, inset -1px 0 0 rgb(15 23 42 / .07)` } : nameBg}>
                        {phone ? (
                          <button type="button" onClick={() => toggle(key)} aria-expanded={isOpen} className={`flex min-h-8 w-full items-center gap-0.5 text-left leading-[1.2] ${r.k === 'cat' ? 'pl-1' : ''}`}>
                            <span className={`min-w-0 flex-1 ${strong ? 'font-bold' : 'font-semibold'}`}>{label}</span>
                            <ChevronDown size={13} className={`shrink-0 text-faint transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                          </button>
                        ) : (
                          <span className={`inline-flex items-center gap-2 ${strong ? 'font-bold' : 'font-semibold'}`}>
                            {r.k === 'cat' && <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />}{label}
                          </span>
                        )}
                      </td>
                      <td className="num !px-1 !py-1">{planCell(r)}</td>
                      <td className="num !px-1 !py-1" data-actual="">{actualCell(r)}</td>
                      {!phone && <td className="num">{leftCell(r)}</td>}
                      {!phone && prior.map((q) => {
                        const v = actualOf(r, q);
                        const tone = calcTone(r, v);
                        return <td key={q} className={`num ${tone} ${hasActual(q, first, today) && !isCountedPeriod(q, first, today) ? 'text-muted' : ''}`}>{show(r, v)}</td>;
                      })}
                      {!phone && <td className={`num font-semibold whitespace-nowrap! ${calcTone(r, avg)}`} data-avg={avg === undefined ? '' : Math.round(avg)}>{show(r, avg)}</td>}
                      {!phone && <td>{noteItem ? <NoteCell item={noteItem} /> : null}</td>}
                    </tr>
                    {r.k === 'calc' && r.item === CARRY && carryNote()}
                    {r.k === 'calc' && r.short === CAN_SAVE && heldNote()}
                    {r.k === 'cat' && isSave(r) && saveNote(r.name)}
                    {phone && isOpen && (
                      <tr className="fade-in" data-detail={key}>
                        <td colSpan={3} className="!whitespace-normal bg-white/70">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 py-1 text-[12.5px]">
                            {prior.map((q) => (
                              <div key={q} className="flex items-baseline justify-between gap-2">
                                <span className="text-muted">{t('Kỳ')} {periodShort(q)}{hasActual(q, first, today) && !isCountedPeriod(q, first, today) ? ` (${t('đang chạy')})` : ''}</span>
                                <span className="amt font-semibold text-ink">{show(r, actualOf(r, q))}</span>
                              </div>
                            ))}
                            <div className="col-span-2 flex items-baseline justify-between gap-2 border-t border-slate-900/[.06] pt-1.5">
                              <span className="text-muted">{t('Trung bình {n} kỳ', { n: AVG_N })}</span>
                              <span className="amt font-semibold text-ink">{show(r, avg)}</span>
                            </div>
                          </div>
                          {r.k === 'cat' && (isExpense(r) || isSave(r)) && (() => {
                            const act = actualOf(r, p);
                            const avgV = avg === undefined ? undefined : roundStep(avg);
                            const now = planNow(r);
                            const chip = 'inline-flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-full bg-brand-600/10 px-3 text-[12.5px] font-semibold text-brand-800 ring-1 ring-inset ring-brand-600/15 transition active:scale-95 disabled:cursor-default disabled:opacity-40';
                            return (
                              <div className="mt-1.5 flex gap-2">
                                <button type="button" className={chip} disabled={act === undefined || act === now} onClick={() => act !== undefined && fillOne(r, act)} data-fill-actual-row="">{t('Dùng số thực tế')}</button>
                                <button type="button" className={chip} disabled={avgV === undefined || avgV === now} onClick={() => avgV !== undefined && fillOne(r, avgV)} data-fill-avg-row="">{t('Dùng trung bình')}</button>
                              </div>
                            );
                          })()}
                          {noteItem && <div className="mt-1"><span className="text-[12px] text-muted">{t('Ghi chú kế hoạch')}</span><NoteCell item={noteItem} full /></div>}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Hint>
        {t('Nhập nhanh: gõ 500k hoặc 1tr5, bấm Enter để lưu và sang ô kế hoạch kế tiếp. Chạm số ở cột Thực tế để đặt kế hoạch bằng đúng số đó.')}{' '}
        {t('Số dư chuyển sang tự lấy số cuối kỳ trước, bằng 0 khi kỳ trước chưa kết thúc. Muốn khác thì gõ tổng tiền bạn đang có (gồm cả tiền giữ hộ); xoá trống ô để app tự tính lại.')}{' '}
        {t('Gửi tiết kiệm: chưa nhập thì app lấy cả phần có thể tiết kiệm. Đã nhập thì Báo cáo để riêng số đó, không tính vào tiền tiêu được mỗi ngày.')}{' '}
        {t('Có thể tiết kiệm đã trừ tiền giữ hộ trong số dư chuyển sang. Còn lại cuối kỳ thì gồm cả tiền này, vì bạn vẫn đang cầm.')}{' '}
        {t('Tỷ lệ trả nợ > 20% tô vàng, > 30% tô đỏ. Quỹ Dịp đặc biệt cộng dồn phần chưa dùng sang kỳ sau.')}
      </Hint>

      <Modal
        open={confirm} onClose={() => setConfirm(false)} wide title={mode === 'actual' ? t('Lấy số chi thực tế') : t('Take Average')}
        footer={(
          <>
            <Btn className="flex-1" onClick={() => setConfirm(false)}>{t('Huỷ')}</Btn>
            <Btn kind="primary" className="flex-[2]" onClick={apply} disabled={changes.length === 0} data-avg-apply={mode === 'avg' ? '' : undefined} data-actual-apply={mode === 'actual' ? '' : undefined}>{t('Áp dụng cho {p}', { p: t(periodLabel(p)) })}</Btn>
          </>
        )}
      >
        <p className="mb-3 text-[14px] leading-relaxed text-ink-2">
          {mode === 'actual'
            ? (p === curP ? t('Đặt kế hoạch chi của {p} bằng số đã chi thực tế đến hết hôm nay của từng danh mục. Kỳ chưa hết nên số còn có thể tăng thêm. Nguồn tiền giữ nguyên.', { p: t(periodLabel(p)) }) : t('Đặt kế hoạch chi của {p} bằng số đã chi thực tế của từng danh mục. Nguồn tiền giữ nguyên.', { p: t(periodLabel(p)) }))
            : t('Lấy trung bình chi {n} kỳ gần nhất ({a}) làm kế hoạch chi của {p}, làm tròn 10,000đ. Nguồn tiền giữ nguyên.', { n: counted.length, a: counted.map(periodShort).join(', '), p: t(periodLabel(p)) })}
        </p>
        <ul className="divide-y divide-slate-900/[.06] overflow-hidden rounded-2xl bg-white/75 ring-1 ring-slate-900/[.06]" data-avg-preview={mode === 'avg' ? '' : undefined} data-actual-preview={mode === 'actual' ? '' : undefined}>
          {list.map((x) => (
            <li key={x.order} className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-3 py-2 text-[13.5px]">
              <span className="flex min-w-[9rem] flex-1 items-center gap-2.5">
                <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.color }} aria-hidden="true" />
                <span className="font-medium leading-tight text-ink">{cn(x.name)}</span>
              </span>
              <span className="ml-auto flex items-center gap-2 pl-5">
                <span className="amt text-muted">{fmt(x.now, '0')}</span>
                <span aria-hidden="true" className="text-faint">→</span>
                <span className={`amt min-w-[5.6rem] text-right font-semibold ${x.next === x.now ? 'text-faint' : 'text-ink'}`}>{fmt(x.next, '0')}</span>
              </span>
            </li>
          ))}
        </ul>
        {changes.length === 0 && <p className="mt-3 text-center text-[13.5px] text-faint">{mode === 'actual' ? t('Kế hoạch đã đúng bằng số chi thực tế, không có gì để đổi.') : t('Kế hoạch đã đúng bằng trung bình, không có gì để đổi.')}</p>}
      </Modal>
    </>
  );
}
