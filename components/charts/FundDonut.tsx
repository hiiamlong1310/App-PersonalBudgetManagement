'use client';
import { Cell, Pie, PieChart } from 'recharts';
import { COLORS } from '@/lib/domain/categories';
import type { Fund } from '@/lib/domain/report';
import { A } from './common';
import { t } from '@/lib/i18n';

export function FundDonut({ fund }: { fund: Fund }) {
  const parts = [
    { k: 'used', v: fund.used, fill: fund.color, stroke: '#ffffff', dash: undefined },
    { k: 'over', v: fund.over, fill: COLORS.red, stroke: '#ffffff', dash: undefined },
    { k: 'rest', v: fund.remaining, fill: 'rgba(148,163,184,0.10)', stroke: '#94a3b8', dash: '4 3' },
  ].filter((p) => p.v > 0);
  const data = parts.length ? parts : [{ k: 'empty', v: 1, fill: 'rgba(15,23,42,0.05)', stroke: 'rgba(15,23,42,0.1)', dash: undefined }];
  const pct = fund.budget > 0 ? Math.round((fund.spent / fund.budget) * 100) : null;
  return (
    <div className="flex min-w-0 flex-col items-center rounded-[18px] bg-white/55 px-1 pb-2 pt-3 ring-1 ring-slate-900/[.05] transition duration-300 hover:-translate-y-0.5 hover:bg-white/80">
      <div className="relative">
        <PieChart width={132} height={118}>
          <Pie data={data} dataKey="v" innerRadius={36} outerRadius={55} startAngle={90} endAngle={-270} strokeWidth={1} cornerRadius={3} paddingAngle={parts.length > 1 ? 1.5 : 0} {...A}>
            {data.map((d) => <Cell key={d.k} fill={d.fill} stroke={d.stroke} strokeDasharray={d.dash} />)}
          </Pie>
        </PieChart>
        {pct !== null && (
          <div className={`pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[15px] font-bold tabular ${pct > 100 ? 'text-red-600' : 'text-ink'}`}>{pct}%</div>
        )}
      </div>
      <div className="mt-1 px-1 text-center text-[12.5px] font-medium leading-tight text-ink-2">{t(fund.title)}</div>
    </div>
  );
}
