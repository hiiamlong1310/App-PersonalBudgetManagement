'use client';
import { useMemo, useState } from 'react';
import { Btn, Card, Empty, inputCls, Money, PageTitle, PeriodNav, Stat } from '@/components/ui';
import { useQuick } from '@/components/Shell';
import { DataTable, type Col } from '@/components/table/DataTable';
import { amountCellBg, categoryCellBg, percentileRank } from '@/lib/domain/colorScale';
import { fmtDate, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodEnd, periodLabel, periodOf, periodStart } from '@/lib/domain/period';
import { reconcileCash } from '@/lib/domain/cash';
import type { Tx } from '@/lib/domain/types';
import { fmt, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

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
    <label className="flex items-center justify-between gap-2 border-b border-[#e3e3e3] py-1">
      <span className="font-bold">{account}</span>
      <input
        inputMode="numeric" className="input-cell w-32 rounded border border-[#bfbfbf] px-2 py-1 text-right tabular-nums"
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

  const cols: Col<Tx>[] = [
    { key: 'd', header: 'Ngày', sticky: true, render: (t) => <>{fmtDate(t.date).slice(0, 5)} <span className="text-[11px] text-[#7f7f7f]">{WEEKDAY_LABEL[weekday(t.date)]}</span></> },
    { key: 'c', header: 'Danh mục', render: (t) => <b>{t.category}</b>, style: (t) => ({ background: categoryCellBg(catByName.get(t.category)?.color ?? '#999999') }) },
    {
      key: 'a', header: 'Số tiền (đ)', num: true, render: (t) => <b>{fmt(t.amount)}</b>,
      style: (t) => ({ background: amountCellBg(catByName.get(t.category)?.color ?? '#999999', percentileRank(t.amount, sortedByCat.get(t.category) ?? [t.amount])) }),
    },
    { key: 'n', header: 'Nội dung', render: (t) => <span className="inline-block max-w-[18rem] truncate align-bottom md:max-w-[32rem]">{t.note}</span> },
    { key: 'g', header: 'Nhóm', render: (t) => catByName.get(t.category)?.group ?? '' },
  ];

  return (
    <>
      <PageTitle
        title="Nhật ký thu chi"
        sub={`${periodLabel(period)} · ${fmtDate(S)} – ${fmtDate(E)}`}
        right={<PeriodNav label={periodLabel(period)} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,340px)_1fr]">
        <Card title="Tiền đang có (đếm để đối soát)">
          {rec.accounts.map((a) => <CashInput key={a.account} account={a.account} amount={a.amount} />)}
          <dl className="mt-2 space-y-0.5 text-[14px]">
            <Row k="Tổng thực có" v={<b>{fmt(rec.actualTotal)}</b>} />
            <Row k="Số dư đầu kỳ hiện tại" v={fmt(rec.open)} />
            <Row k="Tiền vào − tiền ra kỳ này (đến hôm nay)" v={<Money v={rec.net} />} />
            <Row k="Số dư sổ sách đến hôm nay" v={<Money v={rec.book} />} />
            <div className={`flex justify-between rounded px-1.5 py-0.5 font-bold ${rec.diff !== 0 ? 'warn' : ''}`}><dt>Chênh lệch (thực có − sổ sách)</dt><dd><Money v={rec.diff} zero="0" /></dd></div>
          </dl>
        </Card>
        <div className="grid grid-cols-3 content-start gap-2">
          <Stat label="Số giao dịch" value={rows.length} />
          <Stat label="Tiền vào" value={fmt(inflow)} />
          <Stat label="Tiền ra" value={fmt(outflow)} />
          <div className="col-span-3 flex flex-wrap gap-2">
            <input className={`${inputCls} !w-auto min-w-0 flex-1`} placeholder="Tìm nội dung…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm" />
            <select className={`${inputCls} !w-auto`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Lọc danh mục">
              <option value="">Mọi danh mục</option>
              {data.categories.map((c) => <option key={c.order} value={c.name}>{c.name}</option>)}
            </select>
            <Btn kind="primary" onClick={() => quick.open()}>＋ Nhập</Btn>
          </div>
        </div>
      </div>

      {rows.length === 0 ? <Empty>Chưa có giao dịch nào trong {periodLabel(period)}.</Empty> : (
        <DataTable cols={cols} rows={rows} rowKey={(t) => t.id} onRowClick={(t) => quick.open(t)} maxHeight="70vh" />
      )}
      <p className="mt-2 text-xs text-[#7f7f7f]">Chạm vào một dòng để sửa hoặc xoá. Màu ô Số tiền: càng đậm = càng lớn so với các khoản cùng danh mục.</p>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-2 px-1.5"><dt className="text-[#595959]">{k}</dt><dd className="tabular-nums">{v}</dd></div>;
}
