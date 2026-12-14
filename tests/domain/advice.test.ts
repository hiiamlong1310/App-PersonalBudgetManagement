import { describe, expect, it } from 'vitest';
import { buildAdvice } from '@/lib/domain/advice';
import { buildToday, statusOf, type TodayReport, type TodayRow } from '@/lib/domain/today';
import { Model } from '@/lib/domain/model';
import { parseDataset } from '@/lib/storage/schema';
import { demoFiles } from '@/lib/storage/demoData';

// Kỳ 30 ngày: 25/11 → 24/12. Hôm nay 05/12 → đã qua 10 ngày (1/3 kỳ).
const row = (p: Partial<TodayRow> & { order: number; name: string }): TodayRow => {
  const r = { color: '#888888', kind: 'daily' as const, how: 'Mỗi ngày', C: 300, Dt: 100, Er: 200, F: 20, G: 10, H: 10, I: 0, J: 10, next: 'Hằng ngày' as const, ...p };
  return { ...r, status: p.status ?? statusOf(r) };
};
const report = (rows: TodayRow[], p: Partial<TodayReport> = {}): TodayReport => ({
  date: '2026-12-05', period: '2026-12', start: '2026-11-25', end: '2026-12-24', R: 20, rows,
  total: { C: 0, Dt: 0, Er: 0, H: 0, I: 0, J: 0 }, allowed: 0, spent: 0, left: 0,
  planSaving: 1000, overPlan: 0, projectedSaving: 1000, specialFund: 0, schedule: [], reminders: [], ...p,
});

describe('cảnh báo chi tiêu', () => {
  it('đúng nhịp: không cảnh báo gì', () => {
    expect(buildAdvice(report([row({ order: 1, name: 'Ăn uống' })]))).toEqual([]);
  });

  it('chi nhanh hơn nhịp ≥ 10% ngân sách kỳ → nhắc mức mỗi ngày từ nay', () => {
    // 10/30 ngày (33%) mà đã chi 130/300 (43%) → nhanh hơn 10%
    const a = buildAdvice(report([row({ order: 1, name: 'Ăn uống', Dt: 130, Er: 170, G: 8.5 })]));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'fast', tone: 'warn', name: 'Ăn uống', per: 'day', level: 8.5, plan: 10 });
    expect(a[0].gap).toBeCloseTo(0.1);
    // nhanh hơn 9% thì chưa nhắc
    expect(buildAdvice(report([row({ order: 1, name: 'Ăn uống', Dt: 127, Er: 173 })]))).toEqual([]);
  });

  it('khoản theo lịch: so với số lần đã qua', () => {
    const r = row({ order: 2, name: 'Hẹn hò', kind: 'hen_ho', C: 400, Dt: 300, Er: 100, F: 2, G: 50, H: 0, J: 0 });
    const sched = [{ order: 2, name: 'Hẹn hò', total: 4, passed: 2, left: 2, perTime: 100, current: 50 }];
    const a = buildAdvice(report([r], { schedule: sched }));
    expect(a[0]).toMatchObject({ kind: 'fast', per: 'time', level: 50, plan: 100 });
    expect(a[0].gap).toBeCloseTo(0.25);
  });

  it('khoản vượt xếp theo số tiền vượt giảm dần, đứng trước cảnh báo vàng', () => {
    const a = buildAdvice(report([
      row({ order: 1, name: 'Ăn uống', Dt: 130, Er: 170 }),                         // nhanh (vàng)
      row({ order: 3, name: 'Xe', I: 30, J: -20 }),                                   // vượt mức hôm nay 20
      row({ order: 4, name: 'Sinh hoạt', Dt: 350, Er: -50, J: 0 }),                   // vượt ngân sách kỳ 50
      row({ order: 5, name: 'Bạn bè', kind: 'ban_be', H: 0, I: 15, J: -15 }),          // chi ngoài lịch 15
    ]));
    expect(a.map((x) => [x.kind, x.tone, x.amount ?? null])).toEqual([
      ['over-period', 'bad', 50], ['over-today', 'bad', 20], ['off-plan', 'bad', 15], ['fast', 'warn', null],
    ]);
  });

  it('chưa lên lịch, quỹ Dịp đặc biệt âm, tổng vượt kế hoạch', () => {
    const a = buildAdvice(report(
      [row({ order: 2, name: 'Hẹn hò', kind: 'hen_ho', F: 0, G: 0, H: 0, J: 0, Dt: 0, Er: 300 })],
      { specialFund: -40, overPlan: 70, projectedSaving: 930 },
    ));
    expect(a.map((x) => x.kind)).toEqual(['over-plan', 'special', 'unscheduled']);
    expect(a[2].amount).toBe(300);
    expect(a[0]).toMatchObject({ amount: 70, saving: 930 });
  });

  it('ngày đầu kỳ: chưa đủ dữ liệu để nói nhanh hay chậm', () => {
    const a = buildAdvice(report([row({ order: 1, name: 'Ăn uống', Dt: 0, Er: 300 })], { date: '2026-11-25' }));
    expect(a).toEqual([]);
  });

  it('chạy được trên dữ liệu giả', () => {
    const m = new Model(parseDataset(demoFiles()), '2026-12-10');
    const a = buildAdvice(buildToday(m));
    expect(Array.isArray(a)).toBe(true);
    for (const x of a) expect(['bad', 'warn']).toContain(x.tone);
  });
});
