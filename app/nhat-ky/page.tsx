'use client';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, CircleCheck, Plus, ReceiptText, Search, TriangleAlert, X } from 'lucide-react';
import { Collapse, IconAction, Empty, inputCls, KV, Money, PageTitle, PeriodNav, Swap } from '@/components/ui';
import { useMoneyFx } from '@/components/MoneyFx';
import { useQuick } from '@/components/Shell';
import { DataTable, type Col } from '@/components/table/DataTable';
import { categoryCellBg, percentileRank } from '@/lib/domain/colorScale';
import { amountLevel, toneOf, type Tone } from '@/lib/domain/tone';
import { fmtDate, fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodEnd, periodLabel, periodOf, periodStart } from '@/lib/domain/period';
import { reconcileCash } from '@/lib/domain/cash';
import type { Group, Tx } from '@/lib/domain/types';
import { fmt, fmtK, parseAmount } from '@/lib/format';
import { cn, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';

function CashInput({ account, amount }: { account: string; amount: number }) {
  const { setCash } = useApp();
  const fx = useMoneyFx();
  const [v, setV] = useState<string | null>(null);
  const commit = () => {
    if (v === null) return;
    const n = parseAmount(v);
    if (Number.isFinite(n) && n !== amount) {
      setCash(account, n);
      // Ví tăng → xanh, ví giảm → đỏ
      fx({ dir: n > amount ? 'in' : 'out', amount: n - amount, label: account });
    }
    setV(null);
  };
  return (
    <label className="flex items-center justify-between gap-2 py-1">
      <span className="text-[14px] font-semibold text-ink-2">{account}</span>
      <input
        inputMode="numeric"
        className="input-cell w-36 rounded-xl border border-amber-300/60 px-3 py-2 text-right text-[15px] font-semibold tabular outline-none transition focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15"
        value={v ?? fmt(amount, '0')} onFocus={(e) => { setV(String(amount)); e.currentTarget.select(); }}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        aria-label={t('Số dư {x}', { x: account })}
      />
    </label>
  );
}

/** Bộ lọc danh mục: '' = tất cả, 'g:<nhóm>' = cả nhóm, 'c:<tên>' = một danh mục. */
type CatFilter = '' | `g:${string}` | `c:${string}`;

export default function JournalPage() {
  const { model, data, today } = useApp();
  const quick = useQuick();
  const desktop = !usePhone();
  const [period, setPeriod] = useState(periodOf(today));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CatFilter>('');
  const [day, setDay] = useState('');
  const [openSum, setOpenSum] = useState(false);
  const S = periodStart(period), E = periodEnd(period);
  // Mở từ chi tiết cảnh báo: /nhat-ky/?c=<tên danh mục> → lọc sẵn danh mục đó
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('c');
    if (c && data.categories.some((x) => x.name === c)) setCat(`c:${c}`);
  }, [data.categories]);

  const rec = useMemo(() => reconcileCash(model, today), [model, today]);
  const catByName = useMemo(() => new Map(data.categories.map((c) => [c.name, c])), [data.categories]);
  const groups = useMemo(() => {
    const m = new Map<Group, string[]>();
    for (const c of data.categories) m.set(c.group, [...(m.get(c.group) ?? []), c.name]);
    return [...m];
  }, [data.categories]);
  const sortedByCat = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of data.transactions) m.set(x.category, [...(m.get(x.category) ?? []), x.amount]);
    return m;
  }, [data.transactions]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const okCat = (x: Tx) => !cat
      || (cat.startsWith('c:') ? x.category === cat.slice(2) : catByName.get(x.category)?.group === cat.slice(2));
    return model.txs
      .filter((x) => (day ? x.date === day : x.date >= S && x.date <= E) && okCat(x)
        && (!ql || x.note.toLowerCase().includes(ql) || x.category.toLowerCase().includes(ql) || cn(x.category).toLowerCase().includes(ql)))
      .reverse();
  }, [model.txs, S, E, day, cat, q, catByName]);
  const isIn = (x: Tx) => catByName.get(x.category)?.flow === 'in';
  const inflow = rows.filter(isIn).reduce((s, x) => s + x.amount, 0);
  const outflow = rows.filter((x) => !isIn(x)).reduce((s, x) => s + x.amount, 0);

  const color = (x: Tx) => catByName.get(x.category)?.color ?? '#999999';
  const level = (x: Tx) => amountLevel(percentileRank(x.amount, sortedByCat.get(x.category) ?? [x.amount]));
  const amount = (x: Tx) => <Amount v={x.amount} tone={toneOf(catByName.get(x.category))} level={level(x)} color={color(x)} />;

  const cols: Col<Tx>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (x) => <>{fmtDate(x.date).slice(0, 5)} <span className="text-[11px] text-faint">{t(WEEKDAY_LABEL[weekday(x.date)])}</span></> },
    { key: 'c', header: t('Danh mục'), render: (x) => <b>{cn(x.category)}</b>, style: (x) => ({ background: categoryCellBg(color(x)) }) },
    { key: 'a', header: t('Số tiền (đ)'), num: true, render: amount },
    { key: 'n', header: t('Nội dung'), render: (x) => <span className="inline-block max-w-[18rem] truncate align-bottom md:max-w-[32rem]">{x.note}</span> },
  ];

  const goPeriod = (p: string) => { setDay(''); setPeriod(p); };
  const pickDay = (v: string) => { setDay(v); if (v) setPeriod(periodOf(v)); };
  const filtered = !!(q.trim() || cat || day);
  const diffOk = rec.diff === 0;

  return (
    <>
      <PageTitle
        title={t('Nhật ký thu chi')}
        right={<PeriodNav label={t(periodLabel(period))} sub={`${fmtDM(S)} – ${fmtDM(E)}`} onPrev={() => goPeriod(addPeriods(period, -1))} onNext={() => goPeriod(addPeriods(period, 1))} onToday={() => goPeriod(periodOf(today))} />}
      />

      {/* Tìm kiếm + lọc: luôn hiện */}
      <div className="glass mb-3 grid gap-2 rounded-[20px] p-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="relative min-w-0">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input className={`${inputCls} !py-2.5 pl-10`} placeholder={t('Tìm nội dung…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Tìm')} type="search" />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-2 sm:contents">
          <div className="relative min-w-0">
            {/* Ô ngày tự vẽ (gọn, giống nhau trên mọi máy); ô chọn ngày thật nằm đè lên, trong suốt */}
            <label className={`${inputCls} relative flex h-11 cursor-pointer items-center gap-1.5 !py-0 !pl-2.5 sm:gap-2 sm:!pl-3.5 ${day ? '!pr-10' : ''}`}>
              <CalendarDays size={17} className="shrink-0 text-faint" aria-hidden="true" />
              <span className={`truncate ${day ? 'font-semibold text-ink' : 'text-slate-400'}`}>{day ? `${t(WEEKDAY_LABEL[weekday(day)])}, ${fmtDM(day)}` : t('Ngày')}</span>
              <input
                type="date" aria-label={t('Lọc theo ngày')} value={day} onChange={(e) => pickDay(e.target.value)}
                onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* trình duyệt cũ: tự mở khi chạm */ } }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            {day && (
              <button type="button" onClick={() => setDay('')} aria-label={t('Bỏ lọc ngày')} className="absolute right-1 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-slate-900/[.06]">
                <X size={16} />
              </button>
            )}
          </div>
          <select className={`${inputCls} h-11 min-w-0 !py-2 !pl-2.5 !pr-1 sm:!pl-3.5`} value={cat} onChange={(e) => setCat(e.target.value as CatFilter)} aria-label={t('Lọc danh mục')}>
            <option value="">{t('Mọi danh mục')}</option>
            {groups.map(([g, names]) => (
              <optgroup key={g} label={t(g)}>
                <option value={`g:${g}`}>{t('Cả nhóm {g}', { g: t(g) })}</option>
                {names.map((n) => <option key={n} value={`c:${n}`}>{cn(n)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="hidden desk:block"><IconAction label={t('Nhập')} kind="primary" onClick={() => quick.open()}><Plus size={20} strokeWidth={2.5} aria-hidden="true" /></IconAction></div>
      </div>

      {/* Tóm tắt 1 dòng: tiền vào / ra + đối soát; chạm để mở */}
      <section className="glass mb-3 overflow-hidden rounded-[20px]">
        <button
          type="button" onClick={() => setOpenSum((o) => !o)} aria-expanded={openSum} aria-controls="journal-sum"
          className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left sm:min-h-[52px] sm:gap-3 sm:px-4 transition-colors hover:bg-white/40"
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-0.5 font-display text-[15px] font-bold">
            <span className="inline-flex items-center gap-1 amt-in"><ArrowDownLeft size={16} strokeWidth={2.4} aria-hidden="true" /><span className="sr-only">{t('Tiền vào')}</span><span className="amt">{fmtK(inflow)}</span></span>
            <span className="inline-flex items-center gap-1 amt-out"><ArrowUpRight size={16} strokeWidth={2.4} aria-hidden="true" /><span className="sr-only">{t('Tiền ra')}</span><span className="amt">{fmtK(outflow)}</span></span>
            <span className="text-[12.5px] font-medium text-faint">{t('{n} giao dịch', { n: rows.length })}</span>
          </span>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${diffOk ? 'bg-emerald-100/80 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
            {diffOk ? <CircleCheck size={14} aria-hidden="true" /> : <TriangleAlert size={14} aria-hidden="true" />}
            {diffOk ? t('Ví khớp sổ') : t('Lệch {x}', { x: fmtK(rec.diff) })}
          </span>
        </button>
        <Collapse open={openSum} id="journal-sum">
          <div className="grid gap-x-6 gap-y-3 border-t border-[var(--hairline)] px-3 pb-3 pt-3 sm:px-4 sm:pb-4 md:grid-cols-2">
            <dl className="space-y-0.5 text-[13.5px]">
              <KV k={t('Tiền vào')} v={<Money v={inflow} tone="in" zero="0" />} />
              <KV k={t('Tiền ra')} v={<Money v={outflow} tone="out" zero="0" />} />
              <KV k={t('Số giao dịch')} v={rows.length} />
            </dl>
            <div>
              <div className="mb-1 text-[13px] font-semibold text-muted">{t('Tiền đang có (đếm để đối soát)')}</div>
              <div className="divide-y divide-slate-900/[.06]">
                {rec.accounts.map((a) => <CashInput key={a.account} account={a.account} amount={a.amount} />)}
              </div>
              <dl className="mt-2 space-y-0.5 rounded-2xl bg-white/55 p-1.5 text-[13.5px] ring-1 ring-slate-900/[.05]">
                <KV k={t('Tổng thực có')} v={<b>{fmt(rec.actualTotal)}</b>} />
                <KV k={t('Số dư đầu kỳ hiện tại')} v={fmt(rec.open)} />
                <KV k={t('Tiền vào − tiền ra kỳ này (đến hôm nay)')} v={<Money v={rec.net} tone="signed" />} />
                <KV k={t('Số dư sổ sách đến hôm nay')} v={<Money v={rec.book} />} />
                <KV strong tone={rec.diff !== 0 ? 'warn' : undefined} k={t('Chênh lệch (thực có − sổ sách)')} v={<Money v={rec.diff} zero="0" />} />
              </dl>
            </div>
            <p className="text-[12.5px] leading-relaxed text-faint md:col-span-2">{t('Chạm vào một dòng để sửa hoặc xoá. Số tiền xanh = tiền vào, tiết kiệm; đỏ = tiền ra, trả nợ. Vạch màu dưới số tiền: càng nhiều vạch = càng lớn so với các khoản cùng danh mục.')}</p>
          </div>
        </Collapse>
      </section>

      <Swap k={`${period}|${cat}|${day}`}>
        {rows.length === 0 ? (
          <Empty icon={ReceiptText}>{filtered ? t('Không có giao dịch phù hợp.') : t('Chưa có giao dịch nào trong {p}.', { p: t(periodLabel(period)) })}</Empty>
        ) : desktop ? (
          <DataTable cols={cols} rows={rows} rowKey={(x) => x.id} onRowClick={(x) => quick.open(x)} maxHeight="70vh" />
        ) : (
          <TxList rows={rows} onPick={(x) => quick.open(x)} isIn={isIn} catBg={(x) => categoryCellBg(color(x))} dot={color} amount={amount} />
        )}
      </Swap>
    </>
  );
}

/** Số tiền + 4 vạch màu danh mục: càng nhiều vạch = càng lớn so với các khoản cùng danh mục. */
function Amount({ v, tone, level, color }: { v: number; tone?: Tone; level: number; color: string }) {
  return (
    <span className="inline-flex flex-col items-end gap-1 align-middle">
      <Money v={v} tone={tone} className="font-bold" />
      <span className="flex gap-[3px]" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => <i key={i} className="h-[3px] w-2.5 rounded-full" style={{ background: i <= level ? color : 'rgb(15 23 42 / .09)' }} />)}
      </span>
    </span>
  );
}

/** Danh sách gọn cho điện thoại: nhóm theo ngày, đầu mỗi ngày có tổng chi của ngày đó. */
function TxList({ rows, onPick, isIn, catBg, dot, amount }: {
  rows: Tx[]; onPick: (x: Tx) => void; isIn: (x: Tx) => boolean; catBg: (x: Tx) => string; dot: (x: Tx) => string; amount: (x: Tx) => ReactNode;
}) {
  const dayOut = new Map<string, number>();
  for (const x of rows) if (!isIn(x)) dayOut.set(x.date, (dayOut.get(x.date) ?? 0) + x.amount);
  return (
    <div className="glass overflow-clip rounded-[22px]">
      {rows.map((x, i) => {
        const newDay = i === 0 || rows[i - 1].date !== x.date;
        return (
          <Fragment key={x.id}>
            {newDay && (
              <div className="sticky top-[var(--app-top)] z-[1] flex items-center justify-between gap-2 border-b border-slate-900/[.05] bg-[var(--th-bg)] px-3 py-1.5 text-[12px] font-semibold text-muted sm:px-4">
                <span>{t(WEEKDAY_LABEL[weekday(x.date)])}, {fmtDate(x.date)}</span>
                {(dayOut.get(x.date) ?? 0) > 0 && <Money v={dayOut.get(x.date)} tone="out" className="text-[12.5px]" />}
              </div>
            )}
            <button
              type="button" onClick={() => onPick(x)} data-tx-row=""
              className="flex w-full items-center gap-2.5 border-b border-slate-900/[.05] px-3 py-2 text-left sm:gap-3 sm:px-4 sm:py-3 transition-colors last:border-b-0 hover:bg-white/60 active:bg-white/80"
            >
              <span className="h-8 w-1.5 shrink-0 rounded-full sm:h-9" style={{ background: dot(x) }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="inline-block rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-ink" style={{ background: catBg(x) }}>{cn(x.category)}</span>
                {x.note && <span className="mt-0.5 block truncate text-[13px] text-muted">{x.note}</span>}
              </span>
              <span className="shrink-0 pl-1 font-display text-[15.5px] text-ink">{amount(x)}</span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
