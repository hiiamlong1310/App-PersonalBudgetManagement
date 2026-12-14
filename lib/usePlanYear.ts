'use client';
import { useState } from 'react';
import { addPeriods, periodOf, type PeriodKey } from '@/lib/domain/period';

/** Vị trí của ngày `today` trong các năm kế hoạch (12 kỳ, tính từ kỳ đầu tiên). */
function locate(first: PeriodKey, today: string) {
  const cur = periodOf(today);
  let y = 0;
  while (addPeriods(first, (y + 1) * 12) <= cur) y++;
  const s = addPeriods(first, y * 12);
  let i = 0;
  while (i < 11 && addPeriods(s, i + 1) <= cur) i++;
  return { y, i };
}

/**
 * Năm kế hoạch đang xem + kỳ đang xem trong năm đó (dùng cho chế độ điện thoại: xem từng kỳ).
 * Lùi/tiến kỳ qua mốc đầu/cuối năm thì tự chuyển năm.
 */
export function usePlanYear(first: PeriodKey, today: string) {
  const [pos, setPos] = useState(() => locate(first, today));
  const { y: year, i: idx } = pos;
  const start = addPeriods(first, year * 12);
  return {
    year, idx, start,
    period: addPeriods(start, idx),
    setYear: (y: number) => setPos((p) => ({ ...p, y: Math.max(0, y) })),
    prev: () => setPos((p) => (p.i > 0 ? { ...p, i: p.i - 1 } : p.y > 0 ? { y: p.y - 1, i: 11 } : p)),
    next: () => setPos((p) => (p.i < 11 ? { ...p, i: p.i + 1 } : { y: p.y + 1, i: 0 })),
    toToday: () => setPos(locate(first, today)),
  };
}
