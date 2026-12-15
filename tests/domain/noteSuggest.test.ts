import { describe, expect, it } from 'vitest';
import { buildNoteIndex, fold, suggestNotes } from '@/lib/domain/noteSuggest';

const txs = [
  { category: 'Ăn uống', note: 'Ăn Sáng: bún bò' },
  { category: 'Ăn uống', note: 'Cà phê sữa' },
  { category: 'Hẹn hò', note: 'Xem phim: Avengers' },
  { category: 'Ăn uống', note: 'Ăn Sáng: bún bò' },
  { category: 'Ăn uống', note: 'Cơm tấm' },
  { category: 'Hẹn hò', note: 'Ăn tối nhà hàng' },
  { category: 'Xe & đi lại', note: 'Đổ xăng' },
  { category: 'Ăn uống', note: '   ' },
  { category: 'Ăn uống', note: '' },
];
const idx = buildNoteIndex(txs);
const allowed = new Set(['Ăn uống', 'Hẹn hò', 'Xe & đi lại']);
const S = (query: string, category = '', extra: object = {}) => suggestNotes(idx, { query, category, allowed, ...extra });
const flat = (g: ReturnType<typeof S>) => g.flatMap((x) => x.items.map((i) => `${x.category}|${i.note}`));

describe('fold', () => {
  it('bỏ dấu, hạ chữ thường, giữ nguyên độ dài', () => {
    expect(fold('Ăn Sáng: Đổ xăng')).toBe('an sang: do xang');
    for (const s of ['Ăn Sáng', 'Đ', 'Hẹn hò', 'ABC', '😀 x', 'Cà phê']) expect(fold(s).length).toBe(s.length);
  });
});

describe('buildNoteIndex', () => {
  it('gộp trùng, đếm số lần, bỏ ghi chú trống', () => {
    expect(idx).toHaveLength(6);
    const bun = idx.find((x) => x.note === 'Ăn Sáng: bún bò')!;
    expect(bun.count).toBe(2);
    expect(bun.last).toBe(3);
    expect(idx.some((x) => x.note === '')).toBe(false);
  });
  it('nhớ số tiền của lần nhập gần nhất', () => {
    const i = buildNoteIndex([
      { category: 'A', note: 'cà phê', amount: 25000 }, { category: 'A', note: 'cà phê', amount: 30000 }, { category: 'A', note: 'phở', amount: 50000 },
    ]);
    expect(i.find((x) => x.note === 'cà phê')!.amount).toBe(30000);
    const g = suggestNotes(i, { query: 'ca', category: 'A', allowed: new Set(['A']) });
    expect(g[0].items[0]).toMatchObject({ note: 'cà phê', amount: 30000, count: 2 });
  });
  it('cùng ghi chú ở hai danh mục thì tách riêng', () => {
    const i = buildNoteIndex([{ category: 'A', note: 'x' }, { category: 'B', note: 'x' }]);
    expect(i).toHaveLength(2);
  });
});

describe('suggestNotes', () => {
  it('chưa gõ + đã chọn danh mục: chỉ ghi chú của danh mục đó, mới nhất trước', () => {
    const g = S('', 'Ăn uống');
    expect(g).toHaveLength(1);
    expect(flat(g)).toEqual(['Ăn uống|Cơm tấm', 'Ăn uống|Ăn Sáng: bún bò', 'Ăn uống|Cà phê sữa']);
  });
  it('chưa gõ + chưa chọn danh mục: nhóm theo danh mục, mới nhất trước', () => {
    const g = S('');
    expect(g.map((x) => x.category)).toEqual(['Xe & đi lại', 'Hẹn hò', 'Ăn uống']);
  });
  it('gõ không dấu vẫn khớp có dấu', () => {
    expect(flat(S('an sang', 'Ăn uống'))[0]).toBe('Ăn uống|Ăn Sáng: bún bò');
    expect(flat(S('DO XANG'))).toEqual(['Xe & đi lại|Đổ xăng']);
  });
  it('nhiều từ: mọi từ phải có mặt, thứ tự tuỳ ý', () => {
    expect(flat(S('bo bun'))).toEqual(['Ăn uống|Ăn Sáng: bún bò']);
    expect(flat(S('bun xyz'))).toEqual([]);
  });
  it('danh mục đang chọn đứng trước, danh mục khác (cùng loại) đứng sau', () => {
    const g = S('an', 'Hẹn hò');
    expect(g[0].category).toBe('Hẹn hò');
    expect(g[0].items.map((i) => i.note)).toEqual(['Ăn tối nhà hàng']);
    expect(g.slice(1).map((x) => x.category)).toEqual(['Ăn uống']);
  });
  it('chỉ gợi ý trong các danh mục cùng loại', () => {
    const g = suggestNotes(idx, { query: 'an', category: 'Ăn uống', allowed: new Set(['Ăn uống']) });
    expect(g.map((x) => x.category)).toEqual(['Ăn uống']);
  });
  it('không gợi lại đúng chữ đã gõ', () => {
    expect(flat(S('Cơm tấm', 'Ăn uống'))).toEqual([]);
  });
  it('khớp đầu từ xếp trước khớp giữa từ; nhập nhiều lần xếp trước', () => {
    const i = buildNoteIndex([
      { category: 'A', note: 'bánh canh' }, { category: 'A', note: 'canh chua' }, { category: 'A', note: 'canh chua' },
    ]);
    const g = suggestNotes(i, { query: 'canh', category: 'A', allowed: new Set(['A']) });
    expect(g[0].items.map((x) => x.note)).toEqual(['canh chua', 'bánh canh']);
  });
  it('đánh dấu đoạn khớp theo vị trí trong chữ gốc', () => {
    const g = S('sang', 'Ăn uống');
    const it = g[0].items[0];
    expect(it.note.slice(it.marks[0][0], it.marks[0][1])).toBe('Sáng');
  });
  it('giới hạn số dòng', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ category: i % 2 ? 'A' : 'B', note: `mon ${i}` }));
    const i = buildNoteIndex(many);
    const g = suggestNotes(i, { query: 'mon', category: 'A', allowed: new Set(['A', 'B']), ownMax: 3, otherPerCategory: 2 });
    expect(g[0].items).toHaveLength(3);
    expect(g[1].items).toHaveLength(2);
  });
});
