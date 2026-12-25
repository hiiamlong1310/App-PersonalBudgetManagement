import { describe, expect, it } from 'vitest';
import { FIXED_ORDERS, FLEX_ORDERS, ROLE } from '@/lib/domain/categories';
import { Model } from '@/lib/domain/model';
import { buildToday, todayDetail } from '@/lib/domain/today';
import { demoFiles } from '@/lib/storage/demoData';
import { parseDataset } from '@/lib/storage/schema';

describe('Bảng chi tiết từng danh mục (Hôm nay)', () => {
  const D = '2026-12-15';
  const m = new Model(parseDataset(demoFiles()), D);
  const d = buildToday(m, D);
  const rows = todayDetail(m, d);

  it('đủ mọi danh mục chi: 2 cố định + 7 linh động (có Dịp đặc biệt) + 1 trả nợ', () => {
    expect(rows.filter((r) => r.group === 'fixed').map((r) => r.order)).toEqual(FIXED_ORDERS);
    expect(rows.filter((r) => r.group === 'flex').map((r) => r.order)).toEqual(FLEX_ORDERS);
    expect(rows.filter((r) => r.group === 'repay').map((r) => r.order)).toEqual([ROLE.repay]);
    expect(rows).toHaveLength(10);
  });

  it('Dịp đặc biệt: ngân sách = quỹ cộng dồn; đã chi = chi trong cả kỳ', () => {
    const s = rows.find((r) => r.order === ROLE.special)!;
    expect(s.how).toBe('Quỹ cộng dồn');
    expect(s.C).toBe(m.fundBudget(d.period));
    expect(s.spent).toBe(m.sum(ROLE.special, d.start, d.end));
  });

  it('danh mục khác: ngân sách kỳ khớp, đã chi = tổng cả kỳ', () => {
    for (const r of d.rows) {
      const x = rows.find((y) => y.order === r.order)!;
      expect([x.C, x.spent]).toEqual([r.C, m.sum(r.order, d.start, d.end)]);
      expect(x.spent).toBeGreaterThanOrEqual(r.Dt + r.I);
    }
    const repay = rows.find((r) => r.order === ROLE.repay)!;
    expect(repay.C).toBe(m.budget(d.period, ROLE.repay));
  });

  it('cộng mọi khoản đến ngày cuối kỳ, xem ngày nào trong kỳ cũng ra cùng một số; khoản của kỳ khác thì không', () => {
    const base = parseDataset(demoFiles());
    const at = '2026-12-25T00:00:00Z';
    const spentOn = (dates: string[], today: string) => {
      const x = new Model({ ...base, transactions: dates.map((date, i) => ({ id: `t${i}`, date, category: 'Ăn uống', amount: 10 ** i, note: '', created_at: at, updated_at: at })) }, today);
      return todayDetail(x, buildToday(x, today)).find((r) => r.name === 'Ăn uống')!.spent;
    };
    const dates = ['2026-12-24', '2026-12-25', '2027-01-10', '2027-01-24', '2027-01-25']; // 1, 10, 100, 1000, 10000; Kỳ 12 = 25/12 → 24/01
    expect(['2026-12-24', '2026-12-25', '2026-12-26', '2027-01-24', '2027-01-25'].map((t) => spentOn(dates, t))).toEqual([1, 1110, 1110, 1110, 10000]);
  });
});
