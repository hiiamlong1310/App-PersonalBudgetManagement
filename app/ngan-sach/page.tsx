'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { Copy, Target } from 'lucide-react';
import { PlanCumulative, PlanStack } from '@/components/charts/YearCharts';
import { Card, Money, PageTitle, PeriodNav, Swap } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { buildBudget, type BudgetColumn } from '@/lib/domain/budget';
import { groupRowBg, groupRowText } from '@/lib/domain/colorScale';
import { addPeriods, periodLabel, periodOf, prevPeriod } from '@/lib/domain/period';
import { GOAL_ITEM } from '@/lib/domain/types';
import { fmt, fmtPct, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

const LABEL_CELL = 'sticky-col min-w-[10.5rem] max-w-[10.5rem] whitespace-normal! leading-snug md:min-w-[16rem] md:max-w-none md:whitespace-nowrap!';

function NumCell({ value, onCommit, allowEmpty }: { value: number | undefined; onCommit: (n: number | null) => void; allowEmpty?: boolean }) {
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
      inputMode="numeric" value={v ?? (value === undefined ? '' : fmt(value, '0'))}
      onFocus={(e) => { setV(value === undefined ? '' : String(value)); e.currentTarget.select(); }}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="input-cell w-[6.8rem] rounded-lg border border-amber-300/50 px-2 py-0.5 text-right text-[13.5px] tabular outline-none transition hover:border-amber-400/70 focus:border-teal-600/60 focus:bg-white focus:ring-4 focus:ring-teal-500/15"
    />
  );
}

function NoteCell({ item }: { item: string }) {
  const { data, setBudgetNote } = useApp();
  const cur = data.budgetNotes.find((n) => n.item === item)?.note ?? '';
  const [v, setV] = useState<string | null>(null);
  return (
    <textarea
      rows={1} value={v ?? cur} placeholder="…"
      onFocus={() => setV(cur)} onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v !== null && v !== cur) setBudgetNote(item, v.trim()); setV(null); }}
      className="h-8 w-[22rem] resize-y rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13px] leading-tight text-muted outline-none transition-[height,background-color,border-color] duration-200 hover:border-slate-900/10 focus:h-24 focus:border-teal-600/50 focus:bg-white focus:text-ink"
      aria-label={`Ghi chú ${item}`}
    />
  );
}

type Spec =
  | { t: 'group'; label: string; color: string }
  | { t: 'input'; label: string; order: number | null; item: string }
  | { t: 'calc'; label: string; get: (c: BudgetColumn) => ReactNode; total?: ReactNode; strong?: boolean; item?: string }
  | { t: 'closing'; label: string };

export default function BudgetPage() {
  const { model, data, today, setBudget, setClosing, patchSettings, copyBudget } = useApp();
  const first = data.settings.first_period;
  const [year, setYear] = useState(() => {
    const cur = periodOf(today);
    let y = 0;
    while (addPeriods(first, (y + 1) * 12) <= cur) y++;
    return y;
  });
  const start = addPeriods(first, year * 12);
  const sheet = useMemo(() => buildBudget(model, start), [model, start]);
  const T = sheet.total;
  const name = (o: number) => model.name(o);
  const incomeRow = (o: number): Spec => ({ t: 'input', label: name(o), order: o, item: name(o) });

  const specs: Spec[] = [
    { t: 'group', label: 'NGUỒN TIỀN', color: COLORS.income },
    { t: 'calc', label: 'Số dư chuyển sang', get: (c) => <Money v={c.carry} />, total: <Money v={T.carry} />, item: 'Số dư chuyển sang' },
    ...INCOME_ORDERS.map(incomeRow),
    { t: 'calc', label: 'Tổng nguồn tiền', get: (c) => fmt(c.source), total: fmt(T.source), strong: true },
    { t: 'group', label: 'A. CHI PHÍ CỐ ĐỊNH · bắt buộc hằng tháng', color: COLORS.fixed },
    ...FIXED_ORDERS.map(incomeRow),
    { t: 'calc', label: 'Tổng chi cố định', get: (c) => fmt(c.fixed), total: fmt(T.fixed), strong: true },
    { t: 'group', label: 'B. CHI PHÍ LINH ĐỘNG · điều chỉnh được', color: COLORS.flex },
    ...FLEX_ORDERS.map(incomeRow),
    { t: 'calc', label: 'Tổng chi linh động', get: (c) => fmt(c.flex), total: fmt(T.flex), strong: true },
    { t: 'group', label: 'C. TRẢ NỢ · tiền gốc phải trả, không phải chi tiêu mới', color: COLORS.debt },
    incomeRow(ROLE.repay),
    { t: 'calc', label: 'TỔNG CHI & TRẢ NỢ (A + B + C)', get: (c) => fmt(c.outTotal), total: fmt(T.outTotal), strong: true, item: 'TỔNG CHI & TRẢ NỢ (A + B + C)' },
    { t: 'group', label: 'KẾT QUẢ', color: COLORS.saving },
    { t: 'calc', label: 'Tiết kiệm kế hoạch (nguồn tiền − chi − trả nợ)', get: (c) => <Money v={c.saving} />, total: <Money v={T.saving} />, strong: true },
    { t: 'input', label: GOAL_ITEM, order: null, item: GOAL_ITEM },
    { t: 'calc', label: 'Chênh lệch so với mục tiêu', get: (c) => <Money v={c.gap} />, total: <Money v={T.gap} /> },
    { t: 'calc', label: 'Tỷ lệ tiết kiệm / nguồn tiền', get: (c) => fmtPct(c.savingRate, 1), total: fmtPct(T.savingRate, 1) },
    { t: 'calc', label: 'Tỷ lệ trả nợ / thu nhập (nên ≤ 30%)', get: (c) => fmtPct(c.repayRate, 1), total: fmtPct(T.repayRate, 1) },
    { t: 'calc', label: 'Tiết kiệm kế hoạch cộng dồn', get: (c) => fmt(c.cumSaving) },
    { t: 'calc', label: 'Lộ trình mục tiêu năm (cộng dồn)', get: (c) => fmt(c.pathGoal) },
    { t: 'group', label: 'CHỐT KỲ · nhập vào ngày 24 (cuối kỳ)', color: COLORS.balance },
    { t: 'closing', label: 'Số dư thực tế khi chốt (tài khoản + ví)' },
  ];

  const debtTone = (c: BudgetColumn) => (c.repayRate > 0.3 ? 'alert' : c.repayRate > 0.2 ? 'warn' : '');
  const goalYear = data.settings.yearly_goal;
  const lastP = sheet.periods[sheet.periods.length - 1];
  const curP = periodOf(today);

  return (
    <>
      <PageTitle
        title="Kế hoạch ngân sách theo kỳ lương"
        sub={<>{periodLabel(start)} – {periodLabel(lastP)} · đơn vị: đồng · <span className="rounded-md bg-[#fff8e1] px-1.5 py-0.5 font-semibold text-amber-900 ring-1 ring-amber-300/60">ô vàng</span> là ô bạn có thể sửa</>}
        right={<PeriodNav label="Năm kế hoạch" sub={`${periodLabel(start)} – ${periodLabel(lastP)}`} onPrev={() => setYear(Math.max(0, year - 1))} onNext={() => setYear(year + 1)} />}
      />

      <Swap k={start}>
        <Card flush className="mb-4">
          <div className="tbl-wrap scroll-thin max-h-[78vh] overflow-auto overscroll-x-contain">
            <table className="tbl" style={{ minWidth: 1400 }}>
              <thead>
                <tr>
                  <th className={`${LABEL_CELL} text-left`}>Khoản mục</th>
                  {sheet.periods.map((p) => (
                    <th key={p} className={`min-w-[7.8rem] ${p === curP ? '!bg-teal-50 !text-teal-900' : ''}`}>
                      <div>{periodLabel(p)}</div>
                      {!model.hasBudget(p) && p > first && model.hasBudget(prevPeriod(p)) && (
                        <button className="mt-1 inline-flex items-center gap-1 rounded-md bg-teal-600/10 px-2 py-0.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-600/20 active:scale-95" onClick={() => copyBudget(prevPeriod(p), p)}>
                          <Copy size={11} />Sao chép kỳ trước
                        </button>
                      )}
                    </th>
                  ))}
                  <th className="min-w-[8rem]">Tổng 12 kỳ</th>
                  <th className="min-w-[22rem] text-left">Ghi chú kế hoạch</th>
                </tr>
              </thead>
              <tbody>
                {specs.map((s, ri) => {
                  if (s.t === 'group') {
                    return (
                      <tr key={ri} className="group">
                        <td colSpan={sheet.periods.length + 3} style={{ background: groupRowBg(s.color), color: groupRowText(s.color) }}>
                          <span className="sticky left-3 inline-block">{s.label}</span>
                        </td>
                      </tr>
                    );
                  }
                  if (s.t === 'input') {
                    const total = s.order === null ? T.goal : T.byOrder[s.order];
                    return (
                      <tr key={ri}>
                        <td className={LABEL_CELL}>{s.label}</td>
                        {sheet.periods.map((p) => (
                          <td key={p} className="num !px-1 !py-1"><NumCell value={s.order === null ? model.goal(p) : model.budget(p, s.order)} onCommit={(n) => setBudget(p, s.item, n ?? 0)} /></td>
                        ))}
                        <td className="num font-semibold">{fmt(total)}</td>
                        <td><NoteCell item={s.item} /></td>
                      </tr>
                    );
                  }
                  if (s.t === 'calc') {
                    const rate = s.label.startsWith('Tỷ lệ trả nợ');
                    return (
                      <tr key={ri} className={s.strong ? 'total' : ''}>
                        <td className={LABEL_CELL}>{s.label}</td>
                        {sheet.columns.map((c) => <td key={c.period} className={`num ${rate ? debtTone(c) : ''}`}>{s.get(c)}</td>)}
                        <td className="num font-semibold">{s.total ?? ''}</td>
                        <td>{s.item ? <NoteCell item={s.item} /> : null}</td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={ri}>
                      <td className={LABEL_CELL}>{s.label}</td>
                      {sheet.periods.map((p) => (
                        <td key={p} className="num !px-1 !py-1"><NumCell allowEmpty value={model.closing(p)} onCommit={(n) => setClosing(p, n)} /></td>
                      ))}
                      <td />
                      <td><NoteCell item="Số dư thực tế khi chốt (tài khoản + ví)" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,440px)_1fr]">
          <Card title="Mục tiêu năm" icon={Target}>
            <dl className="space-y-0.5 text-[13.5px]">
              <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5"><dt className="text-muted">Mục tiêu tiết kiệm mỗi năm</dt><dd><NumCell value={goalYear} onCommit={(n) => patchSettings({ yearly_goal: n ?? 0 })} /></dd></div>
              <Line k={`Tiết kiệm kế hoạch 12 kỳ (${periodLabel(start)} – ${periodLabel(lastP)})`} v={fmt(sheet.yearly.plan12)} />
              <Line k="Còn thiếu, cần bù bằng tăng ca / thưởng" v={fmt(sheet.yearly.missing)} />
              <Line k="Bình quân cần thêm mỗi kỳ" v={fmt(sheet.yearly.avgNeeded)} />
              <Line k={`Tiết kiệm/năm khi đã gần hết nợ (12 × ${periodLabel(lastP)})`} v={fmt(sheet.yearly.last12)} />
              <Line k="Tăng ca / thưởng cần thêm mỗi năm khi đã hết nợ" v={fmt(sheet.yearly.extraNeeded)} />
            </dl>
          </Card>
          <Card><PlanCumulative cols={sheet.columns} /></Card>
        </div>
        <Card className="mb-4"><PlanStack cols={sheet.columns} /></Card>
      </Swap>
      <p className="text-[12.5px] leading-relaxed text-faint">
        Số dư chuyển sang tự lấy số cuối kỳ trước (số thực tế nếu đã chốt, chưa chốt thì lấy sổ sách) và bằng 0 khi kỳ trước chưa kết thúc.
        Tỷ lệ trả nợ &gt; 20% tô vàng, &gt; 30% tô đỏ. Quỹ Dịp đặc biệt cộng dồn phần chưa dùng sang kỳ sau.
      </p>
    </>
  );
}

function Line({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/60"><dt className="text-muted">{k}</dt><dd className="font-semibold tabular text-ink">{v}</dd></div>;
}
