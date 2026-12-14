'use client';
import { Cell, Pie, PieChart } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { Fund } from '@/lib/domain/report';

export function FundDonut({ fund }: { fund: Fund }) {
  const parts = [
    { k: 'used', v: fund.used, fill: fund.color, stroke: COLORS.chartBorder, dash: undefined },
    { k: 'over', v: fund.over, fill: COLORS.red, stroke: COLORS.chartBorder, dash: undefined },
    { k: 'rest', v: fund.remaining, fill: 'none', stroke: COLORS.chartBorder, dash: '4 3' },
  ].filter((p) => p.v > 0);
  const data = parts.length ? parts : [{ k: 'empty', v: 1, fill: '#f2f2f2', stroke: COLORS.line, dash: undefined }];
  return (
    <div className="flex flex-col items-center">
      <div className="chart-title text-center text-[13px] leading-tight">{fund.title}</div>
      <PieChart width={150} height={130}>
        <Pie data={data} dataKey="v" innerRadius={34} outerRadius={56} startAngle={90} endAngle={-270} isAnimationActive={false} strokeWidth={0.75}>
          {data.map((d) => <Cell key={d.k} fill={d.fill} stroke={d.stroke} strokeDasharray={d.dash} />)}
        </Pie>
      </PieChart>
    </div>
  );
}
