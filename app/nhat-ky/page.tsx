'use client';
import { Fragment, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Hash, Plus, ReceiptText, Scale, Search } from 'lucide-react';
import { Btn, Card, Empty, inputCls, KV, Money, PageTitle, PeriodNav, Stat, Swap } from '@/components/ui';
import { useQuick } from '@/components/Shell';
import { DataTable, type Col } from '@/components/table/DataTable';
import { amountCellBg, categoryCellBg, percentileRank } from '@/lib/domain/colorScale';
import { fmtDate, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodEnd, periodLabel, periodOf, periodStart } from '@/lib/domain/period';
import { reconcileCash } from '@/lib/domain/cash';
import type { Tx } from '@/lib/domain/types';
import { fmt, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { useMedia } from '@/lib/useMedia';

function CashInput({ account, amount }: { account: string; amount: number }) {
  const { setCash } = useApp();
  const [v, setV] = useState<string | null>(null);
  const commit = () => {
    if (v === null) return;
    const n = parseAmount(v);
    if (Number.isFinite(n) && n !== amount) setCash(account, n);
    setV(null);
  };
  return (
    <label className="flex items-center justify-between gap-2 py-1">
      <span className="text-[14px] font-semibold text-ink-2">{account}</span>
      <input
        inputMode="numeric"
        className="input-cell w-36 rounded-xl border border-amber-300/60 px-3 py-2 text-right text-[15px] font-semibold tabular outline-none transition focus:border-teal-600/60 focus:bg-white focus:ring-4 focus:ring-teal-500/15"
        value={v ?? fmt(amount, '0')} onFocus={(e) => { setV(String(amount)); e.currentTarget.select(); }}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        aria-label={`Số dư ${account}`}
      />
    </label>
  );
}

export default function JournalPage() {
  const { model, data, today } = useApp();
  const quick = useQuick();
  const desktop = useMedia('(min-width: 768px)');
  const [period, setPeriod] = useState(periodOf(today));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const S = periodStart(period), E = periodEnd(period);

  const rec = useMemo(() => reconcileCash(model, today), [model, today]);
  const catByName = useMemo(() => new Map(data.categories.map((c) => [c.name, c])), [data.categories]);
  const sortedByCat = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const t of data.transactions) m.set(t.category, [...(m.get(t.category) ?? []), t.amount]);
    return m;
  }, [data.transactions]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return model.txs
      .filter((t) => t.date >= S && t.date <= E && (!cat || t.category === cat) && (!ql || t.note.toLowerCase().includes(ql) || t.category.toLowerCase().includes(ql)))
      .reverse();
  }, [model.txs, S, E, cat, q]);
  const inflow = rows.filter((t) => catByName.get(t.category)?.flow === 'in').reduce((s, t) => s + t.amount, 0);
  const outflow = rows.filter((t) => catByName.get(t.category)?.flow !== 'in').reduce((s, t) => s + t.amount, 0);

  const color = (t: Tx) => catByName.get(t.category)?.color ?? '#999999';
  const amountBg = (t: Tx) => amountCellBg(color(t), percentileRank(t.amount, sortedByCat.get(t.category) ?? [t.amount]));

  const cols: Col<Tx>[] = [
    { key: 'd', header: 'Ngày', sticky: true, render: (t) => <>{fmtDate(t.date).slice(0, 5)} <span className="text-[11px] text-faint">{WEEKDAY_LABEL[weekday(t.date)]}</span></> },
    { key: 'c', header: 'Danh mục', render: (t) => <b>{t.category}</b>, style: (t) => ({ background: categoryCellBg(color(t)) }) },
    { key: 'a', header: 'Số tiền (đ)', num: true, render: (t) => <b>{fmt(t.amount)}</b>, style: (t) => ({ background: amountBg(t) }) },
    { key: 'n', header: 'Nội dung', render: (t) => <span className="inline-block max-w-[18rem] truncate align-bottom md:max-w-[32rem]">{t.note}</span> },
    { key: 'g', header: 'Nhóm', render: (t) => <span className="text-muted">{catByName.get(t.category)?.group ?? ''}</span> },
  ];

  return (
    <>
      <PageTitle
        title="Nhật ký thu chi"
        sub={`${periodLabel(period)} · ${fmtDate(S)} – ${fmtDate(E)}`}
        right={<PeriodNav label={periodLabel(period)} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        <Card title="Tiền đang có (đếm để đối soát)" icon={Scale}>
          <div className="divide-y divide-slate-900/[.06]">
            {rec.accounts.map((a) => <CashInput key={a.account} account={a.account} amount={a.amount} />)}
          </div>
          <dl className="mt-3 space-y-0.5 rounded-2xl bg-white/55 p-1.5 text-[13.5px] ring-1 ring-slate-900/[.05]">
            <KV k="Tổng thực có" v={<b>{fmt(rec.actualTotal)}</b>} />
            <KV k="Số dư đầu kỳ hiện tại" v={fmt(rec.open)} />
            <KV k="Tiền vào − tiền ra kỳ này (đến hôm nay)" v={<Money v={rec.net} />} />
            <KV k="Số dư sổ sách đến hôm nay" v={<Money v={rec.book} />} />
            <KV strong tone={rec.diff !== 0 ? 'warn' : undefined} k="Chênh lệch (thực có − sổ sách)" v={<Money v={rec.diff} zero="0" />} />
          </dl>
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          <Swap k={period + cat} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Stat icon={Hash} label="Số giao dịch" value={rows.length} className="col-span-2 sm:col-span-1" />
            <Stat icon={ArrowDownLeft} label="Tiền vào" value={fmt(inflow)} />
            <Stat icon={ArrowUpRight} label="Tiền ra" value={fmt(outflow)} />
          </Swap>
          <div className="glass flex flex-wrap gap-2 rounded-[20px] p-2">
            <div className="relative min-w-[12rem] flex-1">
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input className={`${inputCls} !py-2.5 pl-10`} placeholder="Tìm nội dung…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm" />
            </div>
            <select className={`${inputCls} !w-auto !py-2.5`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Lọc danh mục">
              <option value="">Mọi danh mục</option>
              {data.categories.map((c) => <option key={c.order} value={c.name}>{c.name}</option>)}
            </select>
            <Btn kind="primary" onClick={() => quick.open()}><Plus size={17} strokeWidth={2.5} />Nhập</Btn>
          </div>
        </div>
      </div>

      <Swap k={period + cat}>
        {rows.length === 0 ? <Empty icon={ReceiptText}>Chưa có giao dịch nào trong {periodLabel(period)}.</Empty> : desktop ? (
          <DataTable cols={cols} rows={rows} rowKey={(t) => t.id} onRowClick={(t) => quick.open(t)} maxHeight="70vh" />
        ) : (
          <TxList rows={rows} onPick={(t) => quick.open(t)} group={(t) => catByName.get(t.category)?.group ?? ''} catBg={(t) => categoryCellBg(color(t))} dot={color} amountBg={amountBg} />
        )}
      </Swap>
      <p className="mt-2.5 text-[12.5px] text-faint">Chạm vào một dòng để sửa hoặc xoá. Màu ô Số tiền: càng đậm = càng lớn so với các khoản cùng danh mục.</p>
    </>
  );
}

/** Danh sách gọn cho điện thoại: nhóm theo ngày. */
function TxList({ rows, onPick, group, catBg, dot, amountBg }: {
  rows: Tx[]; onPick: (t: Tx) => void; group: (t: Tx) => string; catBg: (t: Tx) => string; dot: (t: Tx) => string; amountBg: (t: Tx) => string;
}) {
  return (
    <div className="glass overflow-clip rounded-[22px]">
      {rows.map((t, i) => {
        const newDay = i === 0 || rows[i - 1].date !== t.date;
        return (
          <Fragment key={t.id}>
            {newDay && (
              <div className="sticky top-[calc(env(safe-area-inset-top)+56px)] z-[1] border-b border-slate-900/[.05] bg-[#f6f8fb] px-4 py-1.5 text-[12px] font-semibold text-muted">
                {WEEKDAY_LABEL[weekday(t.date)]}, {fmtDate(t.date)}
              </div>
            )}
            <button
              type="button" onClick={() => onPick(t)}
              className="flex w-full items-center gap-3 border-b border-slate-900/[.05] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-white/60 active:bg-white/80"
            >
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: dot(t) }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="inline-block rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-ink" style={{ background: catBg(t) }}>{t.category}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{t.note || <span className="text-faint">—</span>} <span className="text-faint">· {group(t)}</span></span>
              </span>
              <span className="shrink-0 rounded-lg px-2 py-1 font-display text-[15px] font-bold text-ink tabular" style={{ background: amountBg(t) }}>{fmt(t.amount)}</span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
