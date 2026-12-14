'use client';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronUp, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { Advice } from '@/lib/domain/advice';
import { fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Một dòng ngắn cho mỗi cảnh báo: tên danh mục + con số. */
export function adviceText(a: Advice): string {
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

const keyOf = (a: Advice) => `${a.kind}-${a.order ?? a.name ?? ''}`;

/**
 * Cảnh báo chi tiêu: chỉ hiện khi có vấn đề; mặc định 1 dòng (nặng nhất).
 * Nút bên phải dòng đầu: "+n" để xổ hết, bấm lại (˄) để thu gọn.
 * Chạm 2 lần vào một cảnh báo → `onOpen` (xem vì sao). Bàn phím: Enter mở ngay.
 */
export function AdviceList({ items, max = 1, onOpen }: { items: Advice[]; max?: number; onOpen?: (a: Advice) => void }) {
  const [all, setAll] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (items.length === 0) return null;
  const more = items.length > max;
  const shown = all ? items : items.slice(0, max);

  const tap = (a: Advice, e: MouseEvent) => {
    const k = keyOf(a);
    window.clearTimeout(timer.current);
    // detail = 0: bấm bằng bàn phím → mở luôn; chạm lần 2 trong 2,5 giây → mở
    if (e.detail === 0 || armed === k) { setArmed(null); onOpen?.(a); return; }
    setArmed(k);
    timer.current = window.setTimeout(() => setArmed(null), 2500);
  };

  return (
    <ul className="stagger space-y-1.5" aria-label={t('Cảnh báo chi tiêu')}>
      {shown.map((a, i) => {
        const bad = a.tone === 'bad';
        const Icon = bad ? OctagonAlert : TriangleAlert;
        const on = armed === keyOf(a);
        return (
          <li
            key={keyOf(a)}
            className={`flex items-center rounded-2xl ring-inset transition-shadow duration-200 ${bad ? 'bg-red-50/90 text-red-900 ring-red-200/80' : 'bg-amber-50/90 text-amber-950 ring-amber-200/80'} ${on ? (bad ? 'ring-2 ring-red-400/70' : 'ring-2 ring-amber-400/80') : 'ring-1'}`}
          >
            <button
              type="button" onClick={(e) => tap(a, e)} title={t('Chạm 2 lần để xem vì sao')}
              className="flex min-h-11 min-w-0 flex-1 touch-manipulation select-none items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-[13.5px] font-semibold leading-snug active:scale-[.99]"
            >
              <Icon size={17} strokeWidth={2.2} aria-hidden="true" className={`shrink-0 ${bad ? 'text-red-600' : 'text-amber-600'}`} />
              {a.color && <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color }} aria-hidden="true" />}
              <span className="min-w-0 flex-1 text-pretty">
                {adviceText(a)}
                {on && <span className="fade-in block text-[12px] font-medium opacity-80" aria-live="polite">{t('Chạm lần nữa để xem vì sao')}</span>}
              </span>
            </button>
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
