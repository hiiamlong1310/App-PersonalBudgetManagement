import { describe, expect, it } from 'vitest';
import { addPeriods, listPeriods, periodEnd, periodLabel, periodOf, periodStart } from '@/lib/domain/period';
import { addDays, parseDate } from '@/lib/domain/dates';

describe('kỳ 25 → 24', () => {
  it('xác định kỳ của một ngày', () => {
    expect(periodOf('2026-11-25')).toBe('2026-11');
    expect(periodOf('2026-12-24')).toBe('2026-11');
    expect(periodOf('2026-12-25')).toBe('2026-12');
    expect(periodOf('2027-01-24')).toBe('2026-12');
    expect(periodOf('2027-01-25')).toBe('2027-01');
    expect(periodOf('2027-02-01')).toBe('2027-01');
  });
  it('đầu / cuối kỳ, nhãn', () => {
    expect(periodStart('2026-11')).toBe('2026-11-25');
    expect(periodEnd('2026-11')).toBe('2026-12-24');
    expect(periodEnd('2026-12')).toBe('2027-01-24');
    expect(periodLabel('2026-11')).toBe('Kỳ 11/2026');
  });
  it('liệt kê & cộng kỳ qua năm', () => {
    expect(addPeriods('2026-11', 2)).toBe('2027-01');
    expect(addPeriods('2027-01', -2)).toBe('2026-11');
    const l = listPeriods('2026-11');
    expect(l).toHaveLength(12);
    expect(l[11]).toBe('2027-10');
  });
  it('ngày: parse & cộng', () => {
    expect(parseDate('05/12/2026')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
