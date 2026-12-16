'use client';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Tooltip, XAxis } from 'recharts';
import type { TodayRow } from '@/lib/domain/today';
import { fmt, fmtK } from '@/lib/format';
import { A, bottomLabel, ChartBox, DASH, GRID, Legend, shortCat, TIP } from './common';
import { cn, t } from '@/lib/i18n';

const clip = (s: string, n = 9) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Hôm nay theo danh mục: khung nét đứt = được chi, cột màu = đã chi (số ở đáy cột).
 * Dưới tên danh mục là số còn được chi (đỏ khi đã vượt, "—" khi hôm nay không có lịch).
 */
export function TodayBars({ rows, slim, onPick }: { rows: TodayRow[]; slim?: boolean; onPick?: (name: string) => void }) {
  // Khoản chi bất cứ lúc nào: khung = ngân sách còn lại của cả kỳ (đầu ngày), số dưới tên = còn trong kỳ
  const data = rows.map((r) => {
    const any = r.kind === 'anytime';
    return {
      cat: r.name, name: shortCat(cn(r.name)), allowed: any ? Math.max(0, Math.round(r.Er)) : Math.round(r.H), spent: r.I, color: r.color,
      left: any ? Math.round(r.Er - r.I) : Math.round(r.J), idle: any ? r.C === 0 : r.H === 0 && r.I === 0,
    };
  });
  // Xếp từ nhỏ đến lớn: theo số được chi, bằng nhau thì theo số đã chi
  data.sort((a, b) => a.allowed - b.allowed || a.spent - b.spent);
  const hasAny = rows.some((r) => r.kind === 'anytime');
  const Tick = (p: { x?: number | string; y?: number | string; index?: number; payload?: { value?: unknown; index?: number } }) => {
    const i = p.payload?.index ?? p.index ?? data.findIndex((d) => d.name === p.payload?.value);
    const d = data[i];
    if (!d) return <g />;
    return (
      <g transform={`translate(${Number(p.x)},${Number(p.y)})`}>
        <text textAnchor="middle" fontSize={11}>
          <tspan x={0} dy={10} style={{ fill: '#64748b' }}>{clip(d.name)}</tspan>
          <tspan x={0} dy={15} fontWeight={700} fontSize={12} style={{ fill: d.left < 0 ? 'var(--money-out)' : '#0f172a' }}>
            {d.idle ? '—' : fmtK(d.left)}
          </tspan>
        </text>
      </g>
    );
  };
  return (
    <>
      <ChartBox height={slim ? 180 : 224}>
        <BarChart
          data={data} barGap={-30} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
          // Chạm vào cột (hoặc chỗ trống phía trên cột) → lịch sử theo ngày của danh mục đó
          onClick={onPick ? (s) => { const i = Number((s as unknown as { activeIndex?: string | number | null }).activeIndex); const d = Number.isInteger(i) ? data[i] : undefined; if (d) onPick(d.cat); } : undefined}
          style={onPick ? { cursor: 'pointer' } : undefined}
        >
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="name" interval={0} tick={Tick} tickLine={false} axisLine={false} height={38} />
          {!onPick && <Tooltip {...TIP} formatter={(v, n) => [fmt(Number(v)), n === 'allowed' ? t('Được chi') : t('Đã chi')]} />}
          <Bar dataKey="allowed" barSize={30} radius={[8, 8, 2, 2]} {...DASH} {...A} />
          <Bar dataKey="spent" barSize={30} radius={[8, 8, 2, 2]} {...A} animationBegin={150}>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            <LabelList dataKey="spent" content={bottomLabel(fmtK)} />
          </Bar>
        </BarChart>
      </ChartBox>
      <Legend items={[{ label: 'Được chi', box: 'dashed' }, { label: 'Đã chi', color: 'var(--color-brand-500)' }, ...(slim ? [] : [{ label: 'Số dưới tên: còn được chi' }, ...(hasAny ? [{ label: 'Sinh hoạt, Khác…: tính cả kỳ' }] : [])])]} />
      {onPick && <p className="mt-1.5 text-[12px] text-faint">{t('Chạm vào cột để xem lịch sử theo ngày.')}</p>}
    </>
  );
}
