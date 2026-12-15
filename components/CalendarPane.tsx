'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CalendarChips, CalendarEditor } from '@/components/CalendarEditor';
import { PeriodNav, Swap } from '@/components/ui';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

/**
 * Thẻ "Lịch chi" trong cửa sổ Nhập nhanh: đánh dấu ngày định chi cho khoản theo lịch + ghi nhắc việc.
 * Hiện ra là tự cuộn tới hôm nay. `open` = cửa sổ đang mở.
 */
export function CalendarPane({ open }: { open: boolean }) {
  const { today } = useApp();
  const cur = periodOf(today);
  const [p, setP] = useState(cur);
  const body = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [headH, setHeadH] = useState(0);
  useEffect(() => { if (open) setP(cur); }, [open, cur]);
  // Hàng Kỳ + ngân sách đi kèm được ghim ở đầu; đo chiều cao để tiêu đề cột của bảng dính ngay bên dưới
  useLayoutEffect(() => {
    const el = head.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeadH(el.offsetHeight));
    ro.observe(el);
    setHeadH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  // Cuộn tới hàng hôm nay (chỉ khi đang xem kỳ hiện tại), sau khi cửa sổ trượt lên xong
  useEffect(() => {
    if (!open || p !== cur) return;
    const go = () => {
      const row = body.current?.querySelector<HTMLElement>('[data-cal-today], tr.is-today');
      const box = row?.closest<HTMLElement>('.scroll-thin');
      if (!row || !box) return;
      const rb = row.getBoundingClientRect(), cb = box.getBoundingClientRect();
      // Khung cuộn chứa cả hàng ghim (điện thoại): đặt hàng hôm nay ngay dưới hàng ghim + tiêu đề cột
      const covered = head.current && box.contains(head.current)
        ? head.current.offsetHeight + (body.current?.querySelector<HTMLElement>('[data-cal-colhead]')?.offsetHeight ?? 0) + 8
        : cb.height / 3;
      box.scrollTop += rb.top - cb.top - covered;
    };
    const ids = [window.setTimeout(go, 60), window.setTimeout(go, 320)];
    return () => ids.forEach(window.clearTimeout);
  }, [open, p, cur]);

  return (
    <div ref={body} data-cal-sheet="" style={{ '--cal-head': `${headH}px` } as CSSProperties}>
        <p className="mb-2 text-[12.5px] leading-snug text-muted sm:text-[13px]">{t('Đánh dấu ngày định chi cho khoản theo lịch · Mục Tiêu Hôm Nay chia ngân sách theo số lần đã đánh dấu.')}</p>
        {/* Kỳ đang xem + ngân sách đi kèm: luôn thấy kể cả khi cuộn bảng */}
        <div ref={head} data-cal-head="" className="sticky -top-1 z-[3] -mx-4 mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 bg-white px-4 pb-2 pt-1 sm:-mx-5 sm:px-5 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-2 after:bg-gradient-to-b after:from-white after:to-transparent">
          {/* Điện thoại: Kỳ ở trên, ngân sách đi kèm (số lần · mức mỗi lần) ngay dưới */}
          <div className="order-first w-full sm:order-none sm:w-auto"><PeriodNav label={t(periodLabel(p))} onPrev={() => setP(addPeriods(p, -1))} onNext={() => setP(addPeriods(p, 1))} onToday={p !== cur ? () => setP(cur) : undefined} /></div>
          <CalendarChips period={p} dense />
        </div>
        <Swap k={p}><CalendarEditor period={p} inSheet /></Swap>
    </div>
  );
}
