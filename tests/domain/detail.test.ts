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

  it('Dịp đặc biệt: ngân sách = quỹ cộng dồn; đã chi = chi trong kỳ trước hôm nay', () => {
    const s = rows.find((r) => r.order === ROLE.special)!;
    expect(s.how).toBe('Quỹ cộng dồn');
    expect(s.C).toBe(m.fundBudget(d.period));
    expect(s.Dt).toBe(m.sum(ROLE.special, d.start, '2026-12-14'));
  });

  it('danh mục khác: ngân sách kỳ và đã chi trước hôm nay khớp bảng cũ', () => {
    for (const r of d.rows) {
      const x = rows.find((y) => y.order === r.order)!;
      expect([x.C, x.Dt]).toEqual([r.C, r.Dt]);
    }
    const repay = rows.find((r) => r.order === ROLE.repay)!;
    expect(repay.C).toBe(m.budget(d.period, ROLE.repay));
  });
});
