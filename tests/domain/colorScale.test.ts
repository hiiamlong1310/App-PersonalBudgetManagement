import { describe, expect, it } from 'vitest';
import { amountCellBg, groupRowBg, groupRowText, mixWhite, percentileRank, scaleBg } from '@/lib/domain/colorScale';

describe('màu', () => {
  it('pha trắng', () => {
    expect(mixWhite('#000000', 0)).toBe('#000000');
    expect(mixWhite('#000000', 1)).toBe('#ffffff');
  });
  it('4 mức theo phân vị', () => {
    expect(amountCellBg('#000000', 0.9)).toBe(mixWhite('#000000', 0.5));
    expect(amountCellBg('#000000', 0.6)).toBe(mixWhite('#000000', 0.65));
    expect(amountCellBg('#000000', 0.3)).toBe(mixWhite('#000000', 0.78));
    expect(amountCellBg('#000000', 0.1)).toBe(mixWhite('#000000', 0.9));
  });
  it('phân vị', () => {
    const v = [10, 20, 30, 40, 50];
    expect(percentileRank(50, v)).toBe(1);
    expect(percentileRank(10, v)).toBe(0);
    expect(percentileRank(30, v)).toBe(0.5);
  });
  it('thang màu: 0 → trắng, max chỉ đạt 2/3', () => {
    expect(scaleBg('#ff0000', 0, 100)).toBe('#ffffff');
    expect(scaleBg('#ff0000', 100, 100)).toBe(mixWhite('#ff0000', 1 / 3));
  });
  it('dòng nhóm', () => {
    expect(groupRowBg('#000000')).toBe(mixWhite('#000000', 0.82));
    expect(groupRowText('#ffffff')).not.toBe('#ffffff');
  });
});
