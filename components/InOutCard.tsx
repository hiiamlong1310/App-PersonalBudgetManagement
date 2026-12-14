'use client';
import { Scale } from 'lucide-react';
import { Card } from '@/components/ui';
import { fmt, fmtPct } from '@/lib/format';
import { t } from '@/lib/i18n';

/**
 * Thu – Chi kỳ: Thu nhập (Lương + Tăng ca + Thu khác) so với Chi & trả nợ (= Chi tiêu + Trả nợ).
 * Chênh lệch = thu − chi & trả nợ: xanh khi thu vẫn nhiều hơn, còn lại đỏ. Không tính Vay, Rút / Gửi tiết kiệm.
 */
export function InOutCard({ income, spend, repay }: { income: number; spend: number; repay: number }) {
  const out = spend + repay;
  const gap = income - out;
  const empty = income === 0 && out === 0;
  const good = gap > 0;
  const max = Math.max(income, out, 1);
  const w = (v: number) => `${Math.max(0, (v / max) * 100)}%`;
  const share = (v: number) => (out > 0 ? fmtPct(v / out) : '-');
  const sign = gap > 0 ? '+' : gap < 0 ? '−' : '';
  const box = empty
    ? 'bg-slate-50/90 ring-slate-200 text-ink-2'
    : good ? 'bg-emerald-50/90 ring-emerald-200/90 text-[var(--money-in)]' : 'bg-red-50/90 ring-red-200/90 text-[var(--money-out)]';

  return (
    <Card
      title={t('Thu – Chi kỳ')} icon={Scale}
      hint={t('Thu nhập = Lương + Tăng ca & thưởng + Thu khác. Chi & trả nợ = chi tiêu (cố định + linh động) + trả nợ. Không tính tiền vay, gửi hay rút tiết kiệm. Chênh lệch xanh khi thu vẫn nhiều hơn chi, còn lại đỏ.')}
    >
      <div className="space-y-3" data-inout={empty ? 'empty' : good ? 'in' : 'out'}>
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13.5px] font-semibold text-ink-2">{t('Thu nhập')}</span>
            <span className="amt amt-in font-display text-[18px] font-bold" data-k="income">{fmt(income, '0')}</span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-900/[.06]">
            <div className="grow-x h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-[width] duration-700 ease-out" style={{ width: w(income) }} />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13.5px] font-semibold text-ink-2">{t('Chi & trả nợ')}</span>
            <span className="amt amt-out font-display text-[18px] font-bold" data-k="out">{fmt(out, '0')}</span>
          </div>
          <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-slate-900/[.06]" role="img" aria-label={t('Chi tiêu {a}, trả nợ {b}', { a: fmt(spend, '0'), b: fmt(repay, '0') })}>
            <div className="grow-x h-full bg-gradient-to-r from-rose-400 to-red-500 transition-[width] duration-700 ease-out" style={{ width: w(spend) }} />
            <div className="grow-x h-full bg-slate-400 transition-[width] duration-700 ease-out" style={{ width: w(repay) }} />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/65 px-3 py-2 ring-1 ring-slate-900/[.05]">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><i className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" />{t('Chi tiêu')} · {share(spend)}</div>
              <div className="amt amt-out mt-0.5 font-display text-[15px] font-bold" data-k="spend">{fmt(spend, '0')}</div>
            </div>
            <div className="rounded-xl bg-white/65 px-3 py-2 ring-1 ring-slate-900/[.05]">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><i className="h-2.5 w-2.5 rounded-full bg-slate-400" aria-hidden="true" />{t('Trả nợ')} · {share(repay)}</div>
              <div className="amt amt-out mt-0.5 font-display text-[15px] font-bold" data-k="repay">{fmt(repay, '0')}</div>
            </div>
          </div>
        </div>

        <div className={`flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 ring-1 ring-inset ${box}`}>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold">{t('Chênh lệch')}</div>
            <div className="text-[12px] font-medium opacity-85">
              {empty ? t('Chưa có thu hay chi trong kỳ') : good ? t('Thu nhiều hơn chi & trả nợ') : t('Chi & trả nợ nhiều hơn hoặc bằng thu')}
            </div>
          </div>
          <span className="amt shrink-0 font-display text-[22px] font-bold leading-none" data-k="gap">{sign}{fmt(Math.abs(gap), '0')}</span>
        </div>
      </div>
    </Card>
  );
}
