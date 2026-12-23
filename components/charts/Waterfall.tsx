'use client';
import { ChevronRight } from 'lucide-react';
import type { FlowKey, WaterfallStep } from '@/lib/domain/report';
import { toneClass, type Tone } from '@/lib/domain/tone';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Màu chữ số tiền của từng bước: Vay cam, Gửi tiết kiệm xanh nước biển, thu/rút xanh lá, chi đỏ; đầu/cuối kỳ giữ màu thường. */
const TONE: Partial<Record<FlowKey, Tone>> = {
  income: 'in', loan: 'loan', withdraw: 'in', fixed: 'out', flex: 'out', repay: 'out', deposit: 'save', holdIn: 'loan', holdOut: 'out',
};

export type PickKey = Exclude<FlowKey, 'open' | 'close'>;

/**
 * Dòng tiền kỳ: từ đầu kỳ đến cuối kỳ. Mỗi bước là một dòng: tên ở hàng trên, số tiền ở hàng dưới,
 * thanh thác nước bên phải. Chạm vào một dòng (trừ Đầu kỳ / Cuối kỳ) để xem lịch sử theo ngày của riêng hạng mục đó.
 */
export function Waterfall({ steps, onPick }: { steps: WaterfallStep[]; onPick: (k: PickKey) => void }) {
  const top = Math.max(1, ...steps.map((s) => s.base + s.bar));
  return (
    <div className="min-w-0" data-flow="">
      <div className="chart-title text-[14.5px] leading-snug">{t('Dòng tiền kỳ: từ đầu kỳ đến cuối kỳ')}</div>
      <ol className="mt-2 divide-y divide-slate-900/[.06]">
        {steps.map((s) => {
          const amount = Math.abs(s.value);
          const clickable = s.key !== 'open' && s.key !== 'close' && amount > 0;
          const left = (s.base / top) * 100;
          const width = amount > 0 ? Math.max(1.5, (s.bar / top) * 100) : 0;
          const label = (
            <span className="min-w-0 text-left leading-tight">
              <span className="block truncate text-[12.5px] font-semibold text-ink-2">{t(s.name)}</span>
              <span className={`amt block text-[14px] font-bold ${TONE[s.key] ? toneClass(amount, TONE[s.key]) : 'text-ink'}`} data-flow-amount={s.key}>{fmt(amount, '0')}</span>
            </span>
          );
          const bar = (
            <span className="relative block h-3.5 min-w-0 flex-1 rounded-full bg-slate-900/[.045]" aria-hidden="true">
              <i className="absolute top-0 h-full rounded-full" style={{ left: `${left}%`, width: `${width}%`, background: s.color }} />
            </span>
          );
          const cls = 'flex min-h-11 w-full items-center gap-3 px-1.5 py-1 sm:min-h-[52px] sm:py-1.5';
          return (
            <li key={s.key} data-flow-step={s.key}>
              {clickable ? (
                <button
                  type="button" onClick={() => onPick(s.key as PickKey)}
                  aria-label={t('Xem lịch sử {n} theo ngày, {v}', { n: t(s.name), v: fmt(amount, '0') })}
                  className={`${cls} touch-manipulation rounded-xl transition-colors duration-150 hover:bg-slate-900/[.04] active:bg-slate-900/[.07] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600`}
                >
                  <span className="w-[7.4rem] shrink-0">{label}</span>
                  {bar}
                  <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                </button>
              ) : (
                <div className={cls}>
                  <span className="w-[7.4rem] shrink-0">{label}</span>
                  {bar}
                  <span className="w-4 shrink-0" aria-hidden="true" />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-[12px] text-muted">{t('Chạm vào một dòng để xem lịch sử theo ngày của hạng mục đó')}</p>
    </div>
  );
}
