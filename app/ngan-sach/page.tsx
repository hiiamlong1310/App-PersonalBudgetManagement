'use client';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Copy, Sigma, Undo2, WalletCards } from 'lucide-react';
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

function NumCell({ value, onCommit, allowEmpty, tone, label, compact }: { value: number | undefined; onCommit: (n: number | null) => void; allowEmpty?: boolean; tone?: Tone; label?: string; compact?: boolean }) {
  const [v, setV] = useState<string | null>(null);
  const commit = () => {
    if (v === null) return;
    if (v.trim() === '') { if (allowEmpty && value !== undefined) onCommit(null); }
    else {
      const n = parseAmount(v);
      if (Number.isFinite(n) && n !== value) onCommit(n);
    }
    setV(null);
  };
  return (
    <input
      inputMode="numeric" value={v ?? (value === undefined ? '' : fmt(value, '0'))} aria-label={label}
      onFocus={(e) => { const el = e.currentTarget; setV(value === undefined ? '' : String(value)); window.setTimeout(() => el.select(), 0); /* chọn hết SAU khi ô vẽ lại số thô, kẻo gõ số mới bị nối vào số cũ */ }}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`input-cell amt rounded-lg border border-amber-300/50 text-right font-medium outline-none transition hover:border-amber-400/70 focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15 ${compact ? 'h-8 w-[5.4rem] px-1 text-[12.5px]' : 'w-[6.8rem] px-2 py-0.5 text-[13.5px]'} ${toneClass(value, tone)}`}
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
  | { k: 'calc'; label: string; plan: (c: Plan) => number; actual: (q: string) => number; pct?: boolean; strong?: boolean; tone?: Tone; item?: string; avg?: boolean; short?: string }
  | { k: 'closing'; label: string; short?: string };

export default function BudgetPage() {
  const { model, data, today, setBudget, setClosing, copyBudget, applyBudget, patchSettings } = useApp();
  const first = data.settings.first_period;
  const phone = usePhone();
  const curP = periodOf(today);
  const [p, setP] = useState(curP); // mặc định: kỳ của ngày hiện tại
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [undo, setUndo] = useState<{ p: string; items: { item: string; amount: number }[] } | null>(null);

  // Kỳ để chọn: từ kỳ đầu tiên của dữ liệu đến 12 kỳ sau kỳ hiện tại
  const choices = useMemo(() => {
    let n = 1;
    while (addPeriods(first, n) <= addPeriods(curP, 12)) n++;
    return listPeriods(first, n);
  }, [first, curP]);
  const idx = choices.indexOf(p);

  const prior = useMemo(() => priorPeriods(p), [p]);
  const counted = prior.filter((q) => isCountedPeriod(q, first, today));
  const plan = useMemo(() => planOf(model, p), [model, p]);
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
  const rows: Row[] = [
    { k: 'group', label: 'NGUỒN TIỀN', color: COLORS.income },
    { k: 'calc', label: 'Số dư chuyển sang', short: 'Dư chuyển sang', plan: (c) => c.carry, actual: (q) => model.carry(q), item: 'Số dư chuyển sang', avg: false },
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
    { k: 'group', label: 'KẾT QUẢ', color: COLORS.saving },
    { k: 'calc', label: 'Tiết kiệm kế hoạch (nguồn tiền − chi − trả nợ)', plan: (c) => c.saving, actual: (q) => srcActual(q) - outActual(q), strong: true, tone: 'in', short: 'Tiết kiệm kế hoạch' },
    { k: 'calc', label: 'Tỷ lệ tiết kiệm / nguồn tiền', short: 'Tỷ lệ tiết kiệm', pct: true, plan: (c) => c.savingRate, actual: (q) => (srcActual(q) ? (srcActual(q) - outActual(q)) / srcActual(q) : 0) },
    { k: 'calc', label: 'Tỷ lệ trả nợ / thu nhập (nên ≤ 30%)', short: 'Tỷ lệ trả nợ (≤ 30%)', pct: true, plan: (c) => c.repayRate, actual: (q) => (flowsOf(q).income ? flowsOf(q).repay / flowsOf(q).income : 0) },
    { k: 'group', label: 'CHỐT KỲ · nhập vào ngày 24 (cuối kỳ)', color: COLORS.balance },
    { k: 'closing', label: 'Số dư thực tế khi chốt (tài khoản + ví)', short: 'Số dư thực tế khi chốt' },
  ];

  const actualOf = (r: Row, q: string): number | undefined => {
    if (!hasActual(q, first, today)) return undefined;
    if (r.k === 'cat') return model.sum(r.order, periodStart(q), periodEnd(q));
    if (r.k === 'calc') return r.actual(q);
    if (r.k === 'closing') return model.closing(q);
    return undefined;
  };
  const avgOf = (r: Row): number | undefined => {
    if (!counted.length || (r.k === 'calc' && r.avg === false) || r.k === 'closing' || r.k === 'group') return undefined;
    const vals = counted.map((q) => actualOf(r, q) ?? 0);
    return vals.reduce((s, x) => s + x, 0) / vals.length;
  };
  const show = (r: Row, v: number | undefined): ReactNode => (v === undefined ? <span className="text-faint">–</span> : r.k === 'calc' && r.pct ? fmtPct(v, 1) : fmt(v, '–'));
  const debtTone = (v: number) => (v > 0.3 ? 'alert' : v > 0.2 ? 'warn' : '');

  const canCopy = !model.hasBudget(p) && p > first && model.hasBudget(prevPeriod(p));

  // Take Average: trung bình chi 4 kỳ gần nhất của từng danh mục chi, làm tròn 10,000đ
  const proposal = useMemo(() => AVG_ORDERS.map((o) => {
    const avg = averageSpend(model, o, prior, first, today);
    const now = model.budget(p, o);
    const next = avg === undefined ? now : roundStep(avg);
    return { order: o, name: model.name(o), color: data.categories.find((c) => c.order === o)?.color ?? '#999', now, next };
  }), [model, prior, first, today, p, data.categories]);
  const changes = proposal.filter((x) => x.next !== x.now);
  const apply = () => {
    setUndo({ p, items: changes.map((x) => ({ item: x.name, amount: x.now })) });
    applyBudget(p, changes.map((x) => ({ item: x.name, amount: x.next })));
    setConfirm(false);
  };

  const cols = phone ? 3 : 4 + AVG_N;
  const noteOf = (r: Row) => (r.k === 'cat' ? r.name : r.k === 'calc' ? r.item : r.k === 'closing' ? r.label : undefined);
  const toggle = (key: string) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const rowKey = (r: Row) => (r.k === 'cat' ? `c${r.order}` : r.label);

  const planCell = (r: Row): ReactNode => {
    if (r.k === 'cat') return <NumCell compact={phone} label={`${t('Kế hoạch')} ${cn(r.name)}`} value={model.budget(p, r.order)} onCommit={(n) => setBudget(p, r.name, n ?? 0)} tone={r.tone} />;
    if (r.k === 'closing') return <NumCell compact={phone} allowEmpty label={t(r.label)} value={model.closing(p)} onCommit={(n) => setClosing(p, n)} />;
    // Kỳ đầu tiên: số dư chuyển sang chính là số dư đầu kỳ do bạn nhập; các kỳ sau tự tính từ kỳ trước
    if (r.k === 'calc' && r.item === 'Số dư chuyển sang' && p <= first) return <NumCell compact={phone} label={t('Số dư chuyển sang')} value={model.carry(p)} onCommit={(n) => patchSettings({ opening_balance: n ?? 0 })} />;
    if (r.k === 'calc') {
      const v = r.plan(plan);
      return <span className={`${r.tone ? `amt-${r.tone}` : ''} ${r.label.startsWith('Tỷ lệ trả nợ') ? debtTone(v) : ''}`}>{r.pct ? fmtPct(v, 1) : fmt(v, '–')}</span>;
    }
    return null;
  };

  const periodPicker = (
    <div className="glass flex w-full items-center gap-0.5 rounded-full p-1 desk:inline-flex desk:w-auto" data-plan-picker="">
      <button type="button" onClick={() => idx > 0 && setP(choices[idx - 1])} disabled={idx <= 0} aria-label={t('Kỳ trước')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30 sm:h-11 sm:w-11"><ChevronLeft size={19} /></button>
      <label className="relative min-w-0 flex-1 desk:min-w-[13rem]">
        <span className="sr-only">{t('Chọn kỳ kế hoạch')}</span>
        <select
          value={p} onChange={(e) => setP(e.target.value)} data-plan-select=""
          className="h-10 w-full cursor-pointer appearance-none rounded-full bg-transparent pl-2 pr-7 text-center font-display text-[15px] font-semibold sm:h-11 sm:pl-3 sm:pr-8 text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50"
        >
          {choices.map((q) => <option key={q} value={q}>{t(periodLabel(q))}{q === curP ? ` · ${t('Kỳ này')}` : ''}</option>)}
        </select>
        <ChevronDown size={15} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
      </label>
      <button type="button" onClick={() => idx < choices.length - 1 && setP(choices[idx + 1])} disabled={idx >= choices.length - 1} aria-label={t('Kỳ sau')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30 sm:h-11 sm:w-11"><ChevronRight size={19} /></button>
      {p !== curP && (
        <IconAction label={t('Kỳ này')} kind="tint" onClick={() => setP(curP)} className="ml-0.5 h-10! w-10!"><CalendarCheck size={19} aria-hidden="true" /></IconAction>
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
        <div role="status" data-avg-undo="" className="fade-in mb-3 flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2 text-[13.5px] font-semibold text-emerald-900 ring-1 ring-emerald-200">
          <span className="min-w-0">{t('Đã áp dụng trung bình {n} kỳ cho {p}.', { n: counted.length, p: t(periodLabel(undo.p)) })}</span>
          <button type="button" onClick={() => { applyBudget(undo.p, undo.items); setUndo(null); }} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-emerald-800 ring-1 ring-emerald-300 transition active:scale-95"><Undo2 size={15} aria-hidden="true" />{t('Hoàn tác')}</button>
        </div>
      )}

      <Card
        flush className="mb-4" icon={WalletCards}
        title={<><span className="hidden sm:inline">{t(periodLabel(p))} </span><span className="sm:font-normal sm:text-muted"><span className="hidden sm:inline">· </span>{fmtDM(periodStart(p))} – {fmtDM(periodEnd(p))}</span></>}
        hint={t('Kết quả chi = số đã chi thực tế của từng kỳ. Trung bình tính trên các kỳ đã kết thúc trong {n} kỳ liền trước. Take Average đặt kế hoạch chi của kỳ đang chọn bằng trung bình đó, làm tròn 10,000đ.', { n: AVG_N })}
        right={(
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canCopy && <IconAction label={t('Sao chép kỳ trước')} onClick={() => copyBudget(prevPeriod(p), p)} data-copy-prev=""><Copy size={18} aria-hidden="true" /></IconAction>}
            <IconAction label={t('Take Average')} kind="primary" onClick={() => setConfirm(true)} disabled={counted.length === 0} data-take-avg=""><Sigma size={19} aria-hidden="true" /></IconAction>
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
                {!phone && prior.map((q) => {
                  const live = hasActual(q, first, today) && !isCountedPeriod(q, first, today);
                  return (
                    <th key={q} data-prior={q} className="whitespace-nowrap">
                      <div>{periodShort(q)}</div>
                      {live && <div className="text-[10.5px] font-medium text-amber-700">{t('đang chạy')}</div>}
                    </th>
                  );
                })}
                <th className="whitespace-normal md:whitespace-nowrap" data-avg-head="">{phone ? t('TB {n} kỳ', { n: AVG_N }) : t('Trung bình {n} kỳ', { n: AVG_N })}</th>
                {!phone && <th className="min-w-[14rem] text-left">{t('Ghi chú kế hoạch')}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                if (r.k === 'group') {
                  return (
                    <tr key={r.label} className="group">
                      <td colSpan={cols + (phone ? 0 : 1)} style={{ background: groupRowBg(r.color), color: groupRowText(r.color) }}><span className="sticky left-3 inline-block">{t(phone && r.short ? r.short : r.label)}</span></td>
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
                      {!phone && prior.map((q) => {
                        const v = actualOf(r, q);
                        const tone = r.k === 'calc' && r.tone ? `amt-${r.tone}` : '';
                        return <td key={q} className={`num ${tone} ${hasActual(q, first, today) && !isCountedPeriod(q, first, today) ? 'text-muted' : ''}`}>{show(r, v)}</td>;
                      })}
                      <td className={`num font-semibold whitespace-nowrap! ${r.k === 'calc' && r.tone ? `amt-${r.tone}` : ''}`} data-avg={avg === undefined ? '' : Math.round(avg)}>{show(r, avg)}</td>
                      {!phone && <td>{noteItem ? <NoteCell item={noteItem} /> : null}</td>}
                    </tr>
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
                          </div>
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
        {t('Số dư chuyển sang tự lấy số cuối kỳ trước (số thực tế nếu đã chốt, chưa chốt thì lấy sổ sách) và bằng 0 khi kỳ trước chưa kết thúc.')}{' '}
        {t('Tỷ lệ trả nợ > 20% tô vàng, > 30% tô đỏ. Quỹ Dịp đặc biệt cộng dồn phần chưa dùng sang kỳ sau.')}
      </Hint>

      <Modal
        open={confirm} onClose={() => setConfirm(false)} wide title={t('Take Average')}
        footer={(
          <>
            <Btn className="flex-1" onClick={() => setConfirm(false)}>{t('Huỷ')}</Btn>
            <Btn kind="primary" className="flex-[2]" onClick={apply} disabled={changes.length === 0} data-avg-apply="">{t('Áp dụng cho {p}', { p: t(periodLabel(p)) })}</Btn>
          </>
        )}
      >
        <p className="mb-3 text-[14px] leading-relaxed text-ink-2">
          {t('Lấy trung bình chi {n} kỳ gần nhất ({a}) làm kế hoạch chi của {p}, làm tròn 10,000đ. Nguồn tiền và Chốt kỳ giữ nguyên.', { n: counted.length, a: counted.map(periodShort).join(', '), p: t(periodLabel(p)) })}
        </p>
        <ul className="divide-y divide-slate-900/[.06] overflow-hidden rounded-2xl bg-white/75 ring-1 ring-slate-900/[.06]" data-avg-preview="">
          {proposal.map((x) => (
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
        {changes.length === 0 && <p className="mt-3 text-center text-[13.5px] text-faint">{t('Kế hoạch đã đúng bằng trung bình, không có gì để đổi.')}</p>}
      </Modal>
    </>
  );
}
