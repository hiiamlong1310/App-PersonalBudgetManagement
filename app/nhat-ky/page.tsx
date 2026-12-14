'use client';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Hash, Plus, ReceiptText, Scale, Search } from 'lucide-react';
import { Btn, Card, Empty, inputCls, KV, Money, PageTitle, PeriodNav, Stat, Swap } from '@/components/ui';
import { useMoneyFx } from '@/components/MoneyFx';
import { useQuick } from '@/components/Shell';
import { DataTable, type Col } from '@/components/table/DataTable';
import { categoryCellBg, percentileRank } from '@/lib/domain/colorScale';
import { amountLevel, toneOf, type Tone } from '@/lib/domain/tone';
import { fmtDate, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { addPeriods, periodEnd, periodLabel, periodOf, periodStart } from '@/lib/domain/period';
import { reconcileCash } from '@/lib/domain/cash';
import type { Tx } from '@/lib/domain/types';
import { fmt, parseAmount } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { useMedia } from '@/lib/useMedia';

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
    for (const x of data.transactions) m.set(x.category, [...(m.get(x.category) ?? []), x.amount]);
    return m;
  }, [data.transactions]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return model.txs
      .filter((x) => x.date >= S && x.date <= E && (!cat || x.category === cat) && (!ql || x.note.toLowerCase().includes(ql) || x.category.toLowerCase().includes(ql)))
      .reverse();
  }, [model.txs, S, E, cat, q]);
  const inflow = rows.filter((x) => catByName.get(x.category)?.flow === 'in').reduce((s, x) => s + x.amount, 0);
  const outflow = rows.filter((x) => catByName.get(x.category)?.flow !== 'in').reduce((s, x) => s + x.amount, 0);

  const color = (x: Tx) => catByName.get(x.category)?.color ?? '#999999';
  const level = (x: Tx) => amountLevel(percentileRank(x.amount, sortedByCat.get(x.category) ?? [x.amount]));
  const amount = (x: Tx) => <Amount v={x.amount} tone={toneOf(catByName.get(x.category))} level={level(x)} color={color(x)} />;
  const groupOf = (x: Tx) => { const g = catByName.get(x.category)?.group; return g ? t(g) : ''; };

  const cols: Col<Tx>[] = [
    { key: 'd', header: t('Ngày'), sticky: true, render: (x) => <>{fmtDate(x.date).slice(0, 5)} <span className="text-[11px] text-faint">{t(WEEKDAY_LABEL[weekday(x.date)])}</span></> },
    { key: 'c', header: t('Danh mục'), render: (x) => <b>{x.category}</b>, style: (x) => ({ background: categoryCellBg(color(x)) }) },
    { key: 'a', header: t('Số tiền (đ)'), num: true, render: amount },
    { key: 'n', header: t('Nội dung'), render: (x) => <span className="inline-block max-w-[18rem] truncate align-bottom md:max-w-[32rem]">{x.note}</span> },
    { key: 'g', header: t('Nhóm'), render: (x) => <span className="text-muted">{groupOf(x)}</span> },
  ];

  return (
    <>
      <PageTitle
        title={t('Nhật ký thu chi')}
        sub={`${t(periodLabel(period))} · ${fmtDate(S)} – ${fmtDate(E)}`}
        right={<PeriodNav label={t(periodLabel(period))} onPrev={() => setPeriod(addPeriods(period, -1))} onNext={() => setPeriod(addPeriods(period, 1))} onToday={() => setPeriod(periodOf(today))} />}
      />

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        <Card title={t('Tiền đang có (đếm để đối soát)')} icon={Scale}>
          <div className="divide-y divide-slate-900/[.06]">
            {rec.accounts.map((a) => <CashInput key={a.account} account={a.account} amount={a.amount} />)}
          </div>
          <dl className="mt-3 space-y-0.5 rounded-2xl bg-white/55 p-1.5 text-[13.5px] ring-1 ring-slate-900/[.05]">
            <KV k={t('Tổng thực có')} v={<b>{fmt(rec.actualTotal)}</b>} />
            <KV k={t('Số dư đầu kỳ hiện tại')} v={fmt(rec.open)} />
            <KV k={t('Tiền vào − tiền ra kỳ này (đến hôm nay)')} v={<Money v={rec.net} tone="signed" />} />
            <KV k={t('Số dư sổ sách đến hôm nay')} v={<Money v={rec.book} />} />
            <KV strong tone={rec.diff !== 0 ? 'warn' : undefined} k={t('Chênh lệch (thực có − sổ sách)')} v={<Money v={rec.diff} zero="0" />} />
          </dl>
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          <Swap k={period + cat} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Stat icon={Hash} label={t('Số giao dịch')} value={rows.length} className="col-span-2 sm:col-span-1" />
            <Stat icon={ArrowDownLeft} money="in" label={t('Tiền vào')} value={fmt(inflow)} />
            <Stat icon={ArrowUpRight} money="out" label={t('Tiền ra')} value={fmt(outflow)} />
          </Swap>
          <div className="glass flex flex-wrap gap-2 rounded-[20px] p-2">
            <div className="relative min-w-[12rem] flex-1">
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input className={`${inputCls} !py-2.5 pl-10`} placeholder={t('Tìm nội dung…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Tìm')} />
            </div>
            <select className={`${inputCls} !w-auto !py-2.5`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('Lọc danh mục')}>
              <option value="">{t('Mọi danh mục')}</option>
              {data.categories.map((c) => <option key={c.order} value={c.name}>{c.name}</option>)}
            </select>
            <Btn kind="primary" onClick={() => quick.open()}><Plus size={17} strokeWidth={2.5} />{t('Nhập')}</Btn>
          </div>
        </div>
      </div>

      <Swap k={period + cat}>
        {rows.length === 0 ? <Empty icon={ReceiptText}>{t('Chưa có giao dịch nào trong {p}.', { p: t(periodLabel(period)) })}</Empty> : desktop ? (
          <DataTable cols={cols} rows={rows} rowKey={(x) => x.id} onRowClick={(x) => quick.open(x)} maxHeight="70vh" />
        ) : (
          <TxList rows={rows} onPick={(x) => quick.open(x)} group={groupOf} catBg={(x) => categoryCellBg(color(x))} dot={color} amount={amount} />
        )}
      </Swap>
      <p className="mt-2.5 text-[12.5px] text-faint">{t('Chạm vào một dòng để sửa hoặc xoá. Số tiền xanh = tiền vào, tiết kiệm; đỏ = tiền ra, trả nợ. Vạch màu dưới số tiền: càng nhiều vạch = càng lớn so với các khoản cùng danh mục.')}</p>
    </>
  );
}

/** Danh sách gọn cho điện thoại: nhóm theo ngày. */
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

function TxList({ rows, onPick, group, catBg, dot, amount }: {
  rows: Tx[]; onPick: (x: Tx) => void; group: (x: Tx) => string; catBg: (x: Tx) => string; dot: (x: Tx) => string; amount: (x: Tx) => ReactNode;
}) {
  return (
    <div className="glass overflow-clip rounded-[22px]">
      {rows.map((x, i) => {
        const newDay = i === 0 || rows[i - 1].date !== x.date;
        return (
          <Fragment key={x.id}>
            {newDay && (
              <div className="sticky top-[calc(env(safe-area-inset-top)+56px)] z-[1] border-b border-slate-900/[.05] bg-[var(--th-bg)] px-4 py-1.5 text-[12px] font-semibold text-muted">
                {t(WEEKDAY_LABEL[weekday(x.date)])}, {fmtDate(x.date)}
              </div>
            )}
            <button
              type="button" onClick={() => onPick(x)}
              className="flex w-full items-center gap-3 border-b border-slate-900/[.05] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-white/60 active:bg-white/80"
            >
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: dot(x) }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="inline-block rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-ink" style={{ background: catBg(x) }}>{x.category}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{x.note || <span className="text-faint">—</span>} <span className="text-faint">· {group(x)}</span></span>
              </span>
              <span className="shrink-0 pl-1 font-display text-[15.5px] text-ink">{amount(x)}</span>
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
