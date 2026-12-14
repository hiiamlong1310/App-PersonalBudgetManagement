'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { PlanCumulative, PlanStack } from '@/components/charts/YearCharts';
import { Card, PageTitle, PeriodNav } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { buildBudget, type BudgetColumn } from '@/lib/domain/budget';
import { groupRowBg, groupRowText } from '@/lib/domain/colorScale';
import { addPeriods, periodLabel, periodOf, prevPeriod } from '@/lib/domain/period';
import { GOAL_ITEM } from '@/lib/domain/types';
import { fmt, fmtPct, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { Money } from '@/components/ui';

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
      className="input-cell w-[6.4rem] rounded-sm border border-[#d6c98a] px-1.5 py-0.5 text-right text-[14px] tabular-nums outline-none focus:border-[#404040]"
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
      className="h-8 w-[22rem] resize-y rounded border border-transparent bg-transparent px-1.5 py-1 text-[13px] leading-tight text-[#595959] hover:border-[#bfbfbf] focus:h-24 focus:border-[#404040] focus:bg-white"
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

  return (
    <>
      <PageTitle
        title="Kế hoạch ngân sách theo kỳ lương"
        sub={`${periodLabel(start)} – ${periodLabel(lastP)} · đơn vị: đồng · ô vàng là ô bạn có thể sửa`}
        right={<PeriodNav label="Năm kế hoạch" sub={`${periodLabel(start)} – ${periodLabel(lastP)}`} onPrev={() => setYear(Math.max(0, year - 1))} onNext={() => setYear(year + 1)} />}
      />

      <Card className="mb-3 !p-0">
        <div className="max-h-[78vh] overflow-auto">
          <table className="tbl" style={{ minWidth: 1400 }}>
            <thead>
              <tr>
                <th className="sticky-col min-w-[15rem] text-left">Khoản mục</th>
                {sheet.periods.map((p) => (
                  <th key={p} className="min-w-[7.6rem]">
                    <div>{periodLabel(p)}</div>
                    {!model.hasBudget(p) && p > first && model.hasBudget(prevPeriod(p)) && (
                      <button className="mt-0.5 rounded bg-white/20 px-1.5 text-[11px] font-normal hover:bg-white/30" onClick={() => copyBudget(prevPeriod(p), p)}>Sao chép kỳ trước</button>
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
                      <td colSpan={sheet.periods.length + 3} className="sticky-col" style={{ background: groupRowBg(s.color), color: groupRowText(s.color) }}>{s.label}</td>
                    </tr>
                  );
                }
                if (s.t === 'input') {
                  const total = s.order === null ? T.goal : T.byOrder[s.order];
                  return (
                    <tr key={ri}>
                      <td className="sticky-col">{s.label}</td>
                      {sheet.periods.map((p) => (
                        <td key={p} className="num !p-0.5"><NumCell value={s.order === null ? model.goal(p) : model.budget(p, s.order)} onCommit={(n) => setBudget(p, s.item, n ?? 0)} /></td>
                      ))}
                      <td className="num font-bold">{fmt(total)}</td>
                      <td><NoteCell item={s.item} /></td>
                    </tr>
                  );
                }
                if (s.t === 'calc') {
                  const rate = s.label.startsWith('Tỷ lệ trả nợ');
                  return (
                    <tr key={ri} className={s.strong ? 'total' : ''}>
                      <td className="sticky-col">{s.label}</td>
                      {sheet.columns.map((c) => <td key={c.period} className={`num ${rate ? debtTone(c) : ''}`}>{s.get(c)}</td>)}
                      <td className="num font-bold">{s.total ?? ''}</td>
                      <td>{s.item ? <NoteCell item={s.item} /> : null}</td>
                    </tr>
                  );
                }
                return (
                  <tr key={ri}>
                    <td className="sticky-col">{s.label}</td>
                    {sheet.periods.map((p) => (
                      <td key={p} className="num !p-0.5"><NumCell allowEmpty value={model.closing(p)} onCommit={(n) => setClosing(p, n)} /></td>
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

      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,420px)_1fr]">
        <Card title="Mục tiêu năm">
          <dl className="space-y-1 text-[14px]">
            <div className="flex items-center justify-between gap-2"><dt>Mục tiêu tiết kiệm mỗi năm</dt><dd><NumCell value={goalYear} onCommit={(n) => patchSettings({ yearly_goal: n ?? 0 })} /></dd></div>
            <Line k={`Tiết kiệm kế hoạch 12 kỳ (${periodLabel(start)} – ${periodLabel(lastP)})`} v={fmt(sheet.yearly.plan12)} />
            <Line k="Còn thiếu, cần bù bằng tăng ca / thưởng" v={fmt(sheet.yearly.missing)} />
            <Line k="Bình quân cần thêm mỗi kỳ" v={fmt(sheet.yearly.avgNeeded)} />
            <Line k={`Tiết kiệm/năm khi đã gần hết nợ (12 × ${periodLabel(lastP)})`} v={fmt(sheet.yearly.last12)} />
            <Line k="Tăng ca / thưởng cần thêm mỗi năm khi đã hết nợ" v={fmt(sheet.yearly.extraNeeded)} />
          </dl>
        </Card>
        <Card><PlanCumulative cols={sheet.columns} /></Card>
      </div>
      <Card className="mb-3"><PlanStack cols={sheet.columns} /></Card>
      <p className="text-xs text-[#7f7f7f]">
        Số dư chuyển sang tự lấy số cuối kỳ trước (số thực tế nếu đã chốt, chưa chốt thì lấy sổ sách) và bằng 0 khi kỳ trước chưa kết thúc.
        Tỷ lệ trả nợ &gt; 20% tô vàng, &gt; 30% tô đỏ. Quỹ Dịp đặc biệt cộng dồn phần chưa dùng sang kỳ sau.
      </p>
    </>
  );
}

function Line({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex justify-between gap-3"><dt className="text-[#595959]">{k}</dt><dd className="font-bold tabular-nums">{v}</dd></div>;
}
