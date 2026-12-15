'use client';
import { useEffect, useRef, useState } from 'react';
import { CalendarChips, CalendarEditor } from '@/components/CalendarEditor';
import { Modal, PeriodNav, Swap } from '@/components/ui';
import { addPeriods, periodLabel, periodOf } from '@/lib/domain/period';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

/**
 * Cửa sổ "Lịch chi & nhắc việc": đánh dấu ngày định chi cho khoản theo lịch + ghi nhắc việc.
 * Mở từ nút nổi (điện thoại) / thanh bên (máy tính). Mở ra là tự cuộn tới hôm nay.
 */
export function CalendarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { today } = useApp();
  const cur = periodOf(today);
  const [p, setP] = useState(cur);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setP(cur); }, [open, cur]);

  // Cuộn tới hàng hôm nay (chỉ khi đang xem kỳ hiện tại), sau khi cửa sổ trượt lên xong
  useEffect(() => {
    if (!open || p !== cur) return;
    const go = () => {
      const row = body.current?.querySelector<HTMLElement>('[data-cal-today], tr.is-today');
      const box = row?.closest<HTMLElement>('.scroll-thin');
      if (!row || !box) return;
      const rb = row.getBoundingClientRect(), cb = box.getBoundingClientRect();
      box.scrollTop += rb.top - cb.top - cb.height / 3;
    };
    const ids = [window.setTimeout(go, 60), window.setTimeout(go, 320)];
    return () => ids.forEach(window.clearTimeout);
  }, [open, p, cur]);

  return (
    <Modal open={open} onClose={onClose} wide="xl" fixedHeight title={t('Lịch chi & nhắc việc')}>
      <div ref={body} data-cal-sheet="">
        <p className="mb-2 text-[13px] leading-snug text-muted">{t('Đánh dấu ngày định chi cho khoản theo lịch · Mục Tiêu Hôm Nay chia ngân sách theo số lần đã đánh dấu.')}</p>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <CalendarChips period={p} />
          <PeriodNav label={t(periodLabel(p))} onPrev={() => setP(addPeriods(p, -1))} onNext={() => setP(addPeriods(p, 1))} onToday={p !== cur ? () => setP(cur) : undefined} />
        </div>
        <Swap k={p}><CalendarEditor period={p} inSheet /></Swap>
      </div>
    </Modal>
  );
}
