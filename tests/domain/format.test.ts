import { describe, expect, it } from 'vitest';
import { fmt, fmtK, parseAmount } from '@/lib/format';

describe('định dạng số', () => {
  it('kiểu Excel', () => {
    expect(fmt(1234567)).toBe('1,234,567');
    expect(fmt(0)).toBe('-');
    expect(fmt(-500)).toBe('-500');
  });
  it('trục k / tr', () => {
    expect(fmtK(35000)).toBe('35k');
    expect(fmtK(1500000)).toBe('1.5tr');
    expect(fmtK(20000000)).toBe('20tr');
  });
  it('nhập nhanh: 35k, 1.5tr, 35,000', () => {
    expect(parseAmount('35k')).toBe(35000);
    expect(parseAmount('1.5tr')).toBe(1500000);
    expect(parseAmount('1tr2')).toBe(1200000);
    expect(parseAmount('35,000')).toBe(35000);
    expect(parseAmount('1.234.567')).toBe(1234567);
    expect(parseAmount('68000')).toBe(68000);
    expect(parseAmount('-20k')).toBe(-20000);
    expect(parseAmount('abc')).toBeNaN();
  });
});
