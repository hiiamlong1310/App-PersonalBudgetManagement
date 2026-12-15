import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { amountLevel, toneClass, toneOf } from '@/lib/domain/tone';

describe('màu số tiền', () => {
  const tone = (name: string) => toneOf(DEFAULT_CATEGORIES.find((c) => c.name === name));
  it('thu nhập, tiền vào, tiết kiệm = xanh; chi tiêu, trả nợ = đỏ', () => {
    expect(['Lương', 'Thu khác', 'Rút tiết kiệm'].map(tone)).toEqual(Array(3).fill('in'));
    expect(['Nhà & điện nước', 'Ăn uống', 'Hẹn hò', 'Khác', 'Trả nợ'].map(tone)).toEqual(Array(5).fill('out'));
  });
  it('Vay = cam, Gửi tiết kiệm = xanh nước biển', () => {
    expect(tone('Vay (tiền vào)')).toBe('loan');
    expect(tone('Gửi tiết kiệm')).toBe('save');
    expect(toneClass(5, 'loan')).toBe('amt-loan');
    expect(toneClass(5, 'save')).toBe('amt-save');
  });
  it('số âm luôn đỏ, số 0 không tô, signed: dương xanh', () => {
    expect(toneClass(-5, 'in')).toBe('amt-out');
    expect(toneClass(0, 'in')).toBe('');
    expect(toneClass(5, 'signed')).toBe('amt-in');
    expect(toneClass(5)).toBe('');
    expect(toneClass(5, 'out')).toBe('amt-out');
  });
  it('mức độ lớn 1–4 theo phân vị', () => {
    expect([0, 0.3, 0.6, 0.9].map(amountLevel)).toEqual([1, 2, 3, 4]);
  });
});
