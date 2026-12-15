'use client';
import { Scale } from 'lucide-react';
import { Card } from '@/components/ui';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

const H = 200; // chiều cao vùng cột (px)
const MIN = 26; // khúc khác 0 luôn đủ cao để in số bên trong

/**
 * Thu – Chi kỳ dạng biểu đồ cột, số in sẵn trong cột:
 * Thu nhập | Chi & trả nợ (Chi tiêu + Trả nợ chồng lên nhau; khoảng còn trống tới mức thu = chênh lệch) | Tiết kiệm.
 * Chênh lệch = thu − chi & trả nợ: xanh khi thu vẫn nhiều hơn, còn lại đỏ. Tiết kiệm = gửi − rút tiết kiệm trong kỳ.
 */
export function InOutCard({ income, spend, repay, saving }: { income: number; spend: number; repay: number; saving: number }) {
  const out = spend + repay;
  const gap = income - out;
  const empty = income === 0 && out === 0;
  const good = gap > 0;
  const max = Math.max(income, out, saving, 1);
  const h = (v: number) => (v <= 0 ? 0 : Math.max(MIN, (v / max) * H));
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const gapCls = empty ? 'text-ink-2' : good ? 'text-[var(--money-in)]' : 'text-[var(--money-out)]';
  // Khoảng chênh lệch vẽ trên cột Chi: từ đỉnh cột chi tới mức thu (thu > chi) hoặc phần chi vượt mức thu
  const outH = h(spend) + h(repay);
  const incH = h(income);
  const gapBox = empty ? null : { bottom: Math.min(outH, incH), height: Math.max(Math.abs(incH - outH), MIN) };

  const Seg = ({ v, k, cls }: { v: number; k: string; cls: string }) => (v > 0 ? (
    <div className={`flex w-full items-center justify-center overflow-hidden px-0.5 ${cls}`} style={{ height: h(v) }}>
      <span className="amt text-[11.5px] font-bold leading-none" data-k={k}>{fmt(v)}</span>
    </div>
  ) : <span className="sr-only" data-k={k}>0</span>);

  return (
    <Card
      title={t('Thu – Chi kỳ')} icon={Scale}
      right={<span className={`amt font-display text-[15px] font-bold ${gapCls}`}>{t('Chênh lệch')} {sign(gap)}{fmt(Math.abs(gap), '0')}</span>}
      hint={t('Thu nhập = Lương + Tăng ca & thưởng + Thu khác. Chi & trả nợ = chi tiêu (cố định + linh động) + trả nợ. Phần nét đứt trên cột Chi = chênh lệch: xanh khi thu vẫn nhiều hơn chi, đỏ khi không. Tiết kiệm = gửi tiết kiệm − rút tiết kiệm trong kỳ.')}
    >
      <div data-inout={empty ? 'empty' : good ? 'in' : 'out'}>
        <div className="flex items-end gap-3 border-b border-slate-900/10 pt-6" style={{ height: H + 30 }} role="img"
          aria-label={t('Thu nhập {a}, chi tiêu {b}, trả nợ {c}, chênh lệch {d}, tiết kiệm {e}', { a: fmt(income, '0'), b: fmt(spend, '0'), c: fmt(repay, '0'), d: `${sign(gap)}${fmt(Math.abs(gap), '0')}`, e: fmt(saving, '0') })}>
          {/* Thu nhập */}
          <div className="flex flex-1 flex-col justify-end">
            <div className="grow-y w-full overflow-hidden rounded-t-xl">
              <Seg v={income} k="income" cls="bg-gradient-to-b from-emerald-400 to-emerald-600 text-white" />
            </div>
          </div>
          {/* Chi & trả nợ + chênh lệch */}
          <div className="relative flex flex-1 flex-col justify-end">
            {gapBox && (
              <div
                className={`absolute inset-x-0 flex items-center justify-center rounded-t-xl border-2 border-dashed ${good ? 'border-emerald-500/70 bg-emerald-50/80' : 'border-red-500/70 bg-red-50/70'}`}
                style={{ bottom: gapBox.bottom, height: gapBox.height }}
              >
                <span className={`amt text-[11.5px] font-bold leading-none ${gapCls}`} data-k="gap">{sign(gap)}{fmt(Math.abs(gap), '0')}</span>
              </div>
            )}
            {!gapBox && <span className="sr-only" data-k="gap">0</span>}
            <div className="grow-y relative w-full overflow-hidden rounded-t-xl">
              <Seg v={repay} k="repay" cls="bg-slate-400 text-white" />
              <Seg v={spend} k="spend" cls="bg-gradient-to-b from-rose-400 to-red-500 text-white" />
            </div>
          </div>
          {/* Tiết kiệm trong kỳ */}
          <div className="flex flex-1 flex-col justify-end">
            {saving > 0
              ? <div className="grow-y w-full overflow-hidden rounded-t-xl"><Seg v={saving} k="saving" cls="bg-gradient-to-b from-sky-400 to-blue-600 text-white" /></div>
              : <span className={`amt mb-1 text-center text-[11.5px] font-bold ${saving < 0 ? 'text-[var(--money-out)]' : 'text-faint'}`} data-k="saving">{saving < 0 ? `−${fmt(-saving)}` : '0'}</span>}
          </div>
        </div>
        <div className="mt-1.5 flex gap-3 text-center text-[12px] font-semibold leading-tight text-ink-2">
          <div className="flex-1">{t('Thu nhập')}</div>
          <div className="flex-1">
            {t('Chi & trả nợ')}
            <div className="amt amt-out mt-0.5 text-[12.5px] font-bold" data-k="out">{fmt(out, '0')}</div>
          </div>
          <div className="flex-1">{t('Tiết kiệm')}</div>
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-red-500" aria-hidden="true" />{t('Chi tiêu')}</span>
          <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-slate-400" aria-hidden="true" />{t('Trả nợ')}</span>
          <span className="inline-flex items-center gap-1"><i className={`h-2.5 w-2.5 rounded-sm border-2 border-dashed ${good || empty ? 'border-emerald-500' : 'border-red-500'}`} aria-hidden="true" />{t('Chênh lệch')}</span>
        </div>
      </div>
    </Card>
  );
}
