import { describe, expect, it } from 'vitest';
import { buildAdvice } from '@/lib/domain/advice';
import { ROLE, spendOf } from '@/lib/domain/categories';
import { dailySeries } from '@/lib/domain/daily';
import { Model } from '@/lib/domain/model';
import { periodOf } from '@/lib/domain/period';
import { buildToday } from '@/lib/domain/today';
import type { Dataset, SpendMode } from '@/lib/domain/types';
import { applyOp } from '@/lib/storage/ops';
import { ops, parseDataset, PATH } from '@/lib/storage/schema';
import { demoFiles } from '@/lib/storage/demoData';

const base = parseDataset(demoFiles());
const withSpend = (o: number, spend: SpendMode): Dataset => ({
  ...base, categories: base.categories.map((c) => (c.order === o ? { ...c, spend } : c)),
});

describe('"Lần chi tới" của danh mục', () => {
  it('mặc định: Ăn uống hằng ngày, Hẹn hò/Xe/Bạn bè theo lịch, Sinh hoạt và Khác bất cứ lúc nào', () => {
    expect(spendOf(undefined, ROLE.food)).toBe('daily');
    expect(spendOf(undefined, ROLE.dating)).toBe('calendar');
    expect(spendOf(undefined, ROLE.living)).toBe('anytime');
    expect(spendOf(undefined, ROLE.other)).toBe('anytime');
    // "Theo lịch" chỉ có ở danh mục có cột trong Lịch
    expect(spendOf({ order: ROLE.food, spend: 'calendar' })).toBe('daily');
  });

  it('lưu vào cột spend của categories.csv và đọc lại được', () => {
    const files = demoFiles();
    const c = base.categories.find((x) => x.order === ROLE.food)!;
    const text = applyOp(files[PATH.categories], ops.categoryUpsert({ ...c, spend: 'anytime' }));
    expect(text.split(/\r?\n/)[0]).toContain('spend');
    const d = parseDataset({ ...files, [PATH.categories]: text });
    expect(d.categories.find((x) => x.order === ROLE.food)!.spend).toBe('anytime');
    // dòng chưa chọn → để trống, vẫn dùng mặc định
    expect(d.categories.find((x) => x.order === ROLE.living)!.spend).toBeUndefined();
  });
});

describe('Mục Tiêu Hôm Nay với khoản "bất cứ lúc nào"', () => {
  it('cả phần còn lại của kỳ dùng được ngay; thẻ chính chỉ tính khoản hằng ngày/theo lịch', () => {
    const t = buildToday(new Model(base, '2026-12-05'));
    const living = t.rows.find((r) => r.order === ROLE.living)!;
    expect(living.kind).toBe('anytime');
    expect(living.F).toBe(1);
    expect(living.next).toBe('Bất cứ lúc nào');
    const day = t.rows.filter((r) => r.kind !== 'anytime');
    expect(t.allowed).toBeCloseTo(day.reduce((s, r) => s + r.H, 0));
    expect(t.spent).toBe(day.reduce((s, r) => s + r.I, 0));
  });

  it('đổi Ăn uống sang "bất cứ lúc nào" → không còn chia theo ngày', () => {
    const t = buildToday(new Model(withSpend(ROLE.food, 'anytime'), '2026-12-05'));
    const food = t.rows.find((r) => r.order === ROLE.food)!;
    expect(food.kind).toBe('anytime');
    if (food.Er > 0) expect(food.G).toBeGreaterThan(food.C / 30);
  });

  it('đổi Hẹn hò sang "hằng ngày" → không còn trong Khoản theo lịch', () => {
    const t = buildToday(new Model(withSpend(ROLE.dating, 'daily'), '2026-12-05'));
    expect(t.rows.find((r) => r.order === ROLE.dating)!.kind).toBe('daily');
    expect(t.schedule.some((s) => s.order === ROLE.dating)).toBe(false);
  });

  it('cảnh báo: chi dồn không bị nhắc "nhanh hơn kế hoạch"; chi quá quỹ thì báo vượt ngân sách kỳ', () => {
    const m = new Model(base, '2026-12-05');
    const t = buildToday(m);
    const i = t.rows.findIndex((r) => r.order === ROLE.living);
    const fast = { ...t, rows: t.rows.map((r, k) => (k === i ? { ...r, C: 300, Dt: 250, Er: 50, G: 50, H: 50, I: 0, J: 50, status: 'Chưa chi' as const } : r)) };
    expect(buildAdvice(fast).some((a) => a.order === ROLE.living)).toBe(false);
    const over = { ...t, rows: t.rows.map((r, k) => (k === i ? { ...r, C: 300, Dt: 250, Er: 50, G: 50, H: 50, I: 80, J: -30, status: 'Vượt quỹ' as const } : r)) };
    expect(buildAdvice(over).find((a) => a.order === ROLE.living)).toMatchObject({ kind: 'over-period', tone: 'bad', amount: 30 });
  });
});

describe('biểu đồ chi theo ngày của một danh mục', () => {
  it('% luỹ kế cuối = đã chi / ngân sách; ngày sau hôm nay để trống', () => {
    const m = new Model(base, '2026-12-05');
    const p = periodOf('2026-12-05');
    const budget = m.budget(p, ROLE.food);
    const pts = dailySeries(m, p, [ROLE.food], budget, '2026-12-05', 'even');
    const at = pts.findIndex((x) => x.date === '2026-12-05');
    expect(pts[at].isToday).toBe(true);
    if (budget > 0) expect(pts[at].cum).toBeCloseTo(m.sum(ROLE.food, '2026-11-25', '2026-12-05') / budget);
    expect(pts[at + 1].cum).toBeNull();
    expect(pts[pts.length - 1].pace).toBe(1);
  });

  it('khoản theo lịch: nhịp đều tăng theo số lần đã đánh dấu', () => {
    const m = new Model(base, '2026-12-05');
    const pts = dailySeries(m, periodOf('2026-12-05'), [ROLE.dating], 1000, '2026-12-05', 'calendar');
    const marks = m.marks('hen_ho', '2026-11-25', '2026-12-24');
    if (marks.length > 0) {
      expect(pts[pts.length - 1].pace).toBe(1);
      expect(pts.find((x) => x.date === marks[0])!.pace).toBeCloseTo(1 / marks.length);
    } else expect(pts.every((x) => x.pace === undefined)).toBe(true);
  });
});
