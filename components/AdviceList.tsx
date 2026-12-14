'use client';
import { useState } from 'react';
import { OctagonAlert, TriangleAlert } from 'lucide-react';
import type { Advice } from '@/lib/domain/advice';
import { fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Một dòng ngắn cho mỗi cảnh báo: tên danh mục + con số. */
function text(a: Advice): string {
  const x = fmtK(a.amount ?? 0);
  switch (a.kind) {
    case 'over-today': return t('{name}: vượt mức hôm nay {x}', { name: a.name!, x });
    case 'off-plan': return t('{name}: chi ngoài lịch {x}', { name: a.name!, x });
    case 'empty': return t('{name}: hết ngân sách kỳ', { name: a.name! });
    case 'over-period': return t('{name}: vượt ngân sách kỳ {x}', { name: a.name!, x });
    case 'unscheduled': return t('{name}: còn {x}, chưa lên lịch', { name: a.name!, x });
    case 'special': return t('Quỹ Dịp đặc biệt âm {x}', { x });
    case 'over-plan': return t('Chi vượt kế hoạch {x} · tiết kiệm dự kiến {y}', { x, y: fmtK(a.saving ?? 0) });
    case 'fast': {
      const p = Math.round((a.gap ?? 0) * 100);
      const v = { name: a.name!, p, x: fmtK(a.level ?? 0), k: fmtK(a.plan ?? 0) };
      return a.per === 'time'
        ? t('{name}: nhanh hơn kế hoạch {p}% → còn {x}/lần (KH {k})', v)
        : t('{name}: nhanh hơn kế hoạch {p}% → còn {x}/ngày (KH {k})', v);
    }
  }
}

/** Cảnh báo chi tiêu: chỉ hiện khi có vấn đề; mặc định 1 dòng (nặng nhất), bấm "+n" để xem hết. */
export function AdviceList({ items, max = 1 }: { items: Advice[]; max?: number }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, max);
  return (
    <div className="space-y-1.5">
      <ul className="stagger space-y-1.5" aria-label={t('Cảnh báo chi tiêu')}>
        {shown.map((a, i) => {
          const bad = a.tone === 'bad';
          const Icon = bad ? OctagonAlert : TriangleAlert;
          return (
            <li
              key={`${a.kind}-${a.name ?? ''}-${i}`}
              className={`flex min-h-11 items-center gap-2.5 rounded-2xl px-3 py-2 text-[13.5px] font-semibold leading-snug ring-1 ring-inset ${bad ? 'bg-red-50/90 text-red-900 ring-red-200/80' : 'bg-amber-50/90 text-amber-950 ring-amber-200/80'}`}
            >
              <Icon size={17} strokeWidth={2.2} aria-hidden="true" className={`shrink-0 ${bad ? 'text-red-600' : 'text-amber-600'}`} />
              {a.color && <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color }} aria-hidden="true" />}
              <span className="min-w-0 flex-1 text-pretty">{text(a)}</span>
              {i === 0 && !all && items.length > max && (
                <button
                  type="button" onClick={() => setAll(true)} aria-expanded={false} aria-label={t('+{n} cảnh báo khác', { n: items.length - max })}
                  className={`-my-1 -mr-1 h-9 min-w-9 shrink-0 rounded-full px-2.5 text-[13px] font-bold transition active:scale-95 ${bad ? 'bg-white/80 text-red-800 hover:bg-white' : 'bg-white/80 text-amber-900 hover:bg-white'}`}
                >
                  +{items.length - max}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {all && items.length > max && (
        <button
          type="button" onClick={() => setAll(false)} aria-expanded
          className="min-h-10 rounded-full px-3 text-[13px] font-semibold text-muted transition hover:bg-white/60 hover:text-ink"
        >
          {t('Thu gọn')}
        </button>
      )}
    </div>
  );
}
