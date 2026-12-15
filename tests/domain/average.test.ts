import { describe, expect, it } from 'vitest';
import { AVG_ORDERS, averageSpend, isCountedPeriod, priorPeriods, roundStep } from '@/lib/domain/average';

describe('Take Average', () => {
  it('4 kỳ liền trước, cũ → mới, qua mốc năm', () => {
    expect(priorPeriods('2027-02')).toEqual(['2026-10', '2026-11', '2026-12', '2027-01']);
  });
  it('làm tròn đến 10,000đ', () => {
    expect(roundStep(1_234_999)).toBe(1_230_000);
    expect(roundStep(1_235_000)).toBe(1_240_000);
    expect(roundStep(4_999)).toBe(0);
    expect(roundStep(5_000)).toBe(10_000);
  });
  it('chỉ tính kỳ đã kết thúc và nằm trong dữ liệu', () => {
    expect(isCountedPeriod('2026-11', '2026-01', '2026-12-14')).toBe(false); // đang chạy
    expect(isCountedPeriod('2026-10', '2026-01', '2026-12-14')).toBe(true);
    expect(isCountedPeriod('2025-12', '2026-01', '2026-12-14')).toBe(false); // trước kỳ đầu
  });
  it('gồm chi cố định, linh động, trả nợ', () => {
    expect(AVG_ORDERS.length).toBe(2 + 7 + 1);
    expect(typeof averageSpend).toBe('function');
  });
});
