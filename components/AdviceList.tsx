'use client';
import { useState } from 'react';
import { ChevronUp, OctagonAlert, TriangleAlert } from 'lucide-react';
import { adviceKey, type Advice } from '@/lib/domain/advice';
import { ReadBtn } from '@/components/ReadBtn';
import { fmtK } from '@/lib/format';
import { cn, t } from '@/lib/i18n';

/** Một dòng ngắn cho mỗi cảnh báo: tên danh mục + con số. */
export function adviceText(a: Advice): string {
  const x = fmtK(a.amount ?? 0);
  switch (a.kind) {
    case 'over-today': return t('{name}: vượt mức hôm nay {x}', { name: cn(a.name!), x });
    case 'off-plan': return t('{name}: chi ngoài lịch {x}', { name: cn(a.name!), x });
    case 'empty': return t('{name}: hết ngân sách kỳ', { name: cn(a.name!) });
    case 'over-period': return t('{name}: vượt ngân sách kỳ {x}', { name: cn(a.name!), x });
    case 'unscheduled': return t('{name}: còn {x}, chưa lên lịch', { name: cn(a.name!), x });
    case 'special': return t('Quỹ Dịp đặc biệt âm {x}', { x });
    case 'over-plan': return t('Chi vượt kế hoạch {x} · tiết kiệm dự kiến {y}', { x, y: fmtK(a.saving ?? 0) });
    case 'fast': {
      const p = Math.round((a.gap ?? 0) * 100);
      const v = { name: cn(a.name!), p, x: fmtK(a.level ?? 0), k: fmtK(a.plan ?? 0) };
      return a.per === 'time'
        ? t('{name}: nhanh hơn kế hoạch {p}% → còn {x}/lần (KH {k})', v)
        : t('{name}: nhanh hơn kế hoạch {p}% → còn {x}/ngày (KH {k})', v);
    }
  }
}

export { adviceKey };

/**
 * Cảnh báo chi tiêu: chỉ hiện khi có vấn đề; mặc định 1 dòng (nặng nhất).
 * Nút bên phải dòng đầu: "+n" để xổ hết, bấm lại (˄) để thu gọn.
 * Chạm vào một cảnh báo → `onOpen` (xem vì sao).
 */
export function AdviceList({ items, max = 1, onOpen, isRead, onToggleRead }: {
  items: Advice[]; max?: number; onOpen?: (a: Advice) => void;
  /** Đã đọc: dòng mờ đi + nút đánh dấu. */
  isRead?: (a: Advice) => boolean; onToggleRead?: (a: Advice) => void;
}) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const more = items.length > max;
  const shown = all ? items : items.slice(0, max);

  return (
    <ul className="stagger space-y-1.5" aria-label={t('Cảnh báo chi tiêu')}>
      {shown.map((a, i) => {
        const bad = a.tone === 'bad';
        const Icon = bad ? OctagonAlert : TriangleAlert;
        const read = isRead?.(a) ?? false;
        return (
          <li
            key={adviceKey(a)} data-read={read} data-advice=""
            className={`flex items-center rounded-2xl ring-inset transition-[box-shadow,opacity] duration-200 ${read ? 'opacity-60' : ''} ${bad ? 'bg-red-50/90 text-red-900 ring-red-200/80' : 'bg-amber-50/90 text-amber-950 ring-amber-200/80'} ring-1`}
          >
            <button
              type="button" onClick={() => onOpen?.(a)} title={t('Chạm để xem vì sao')}
              className="flex min-h-11 min-w-0 flex-1 touch-manipulation select-none items-center gap-2 rounded-2xl px-2.5 py-1.5 text-left text-[13.5px] sm:gap-2.5 sm:px-3 sm:py-2 font-semibold leading-snug active:scale-[.99]"
            >
              <Icon size={16} strokeWidth={2.2} aria-hidden="true" className={`shrink-0 ${bad ? 'text-red-600' : 'text-amber-600'}`} />
              {a.color && <i className="h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5" style={{ background: a.color }} aria-hidden="true" />}
              <span className="min-w-0 flex-1 text-pretty">
                {adviceText(a)}
              </span>
            </button>
            {onToggleRead && <ReadBtn read={read} onToggle={() => onToggleRead(a)} className="mr-1.5" />}
            {i === 0 && more && (
              <button
                type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
                aria-label={all ? t('Thu gọn') : t('+{n} cảnh báo khác', { n: items.length - max })}
                className={`mr-1.5 flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2.5 text-[13px] font-bold transition active:scale-95 ${bad ? 'bg-white/80 text-red-800 hover:bg-white' : 'bg-white/80 text-amber-900 hover:bg-white'}`}
              >
                {all ? <ChevronUp size={18} strokeWidth={2.4} aria-hidden="true" /> : `+${items.length - max}`}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
