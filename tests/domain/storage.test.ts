import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/lib/storage/csv';
import { applyOp, applyOps, applyOpsToFiles } from '@/lib/storage/ops';
import { H, ops, parseDataset, renameCategoryInFiles } from '@/lib/storage/schema';
import { demoFiles } from '@/lib/storage/demoData';

const tx = (id: string, date: string, amount = 1000) => ({
  id, date, category: 'Ăn uống', amount, note: 'a, "b"\nc', created_at: 't', updated_at: 't',
});

describe('CSV', () => {
  it('BOM, dấu phẩy, ngoặc kép, xuống dòng; đi và về giống nhau', () => {
    const rows = [{ id: '1', note: 'a, "b"\nc', date: 'x' }];
    const text = toCsv(['id', 'date', 'note'], rows);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(parseCsv(text)).toEqual(rows);
  });
});

describe('thao tác theo dòng', () => {
  it('thêm → sửa → xoá theo id, sắp theo ngày', () => {
    let t = applyOp(undefined, ops.txUpsert(tx('b', '2026-11-26')));
    t = applyOp(t, ops.txUpsert(tx('a', '2026-11-25')));
    expect(parseCsv(t).map((r) => r.id)).toEqual(['a', 'b']);
    t = applyOp(t, ops.txUpsert(tx('a', '2026-11-25', 5)));
    expect(parseCsv(t).find((r) => r.id === 'a')!.amount).toBe('5');
    t = applyOp(t, ops.txDelete({ id: 'b', date: '2026-11-26' }));
    expect(parseCsv(t)).toHaveLength(1);
  });
  it('idempotent: áp lại không nhân đôi dòng', () => {
    const o = ops.txUpsert(tx('a', '2026-11-25'));
    const once = applyOps(undefined, [o])!;
    expect(applyOps(once, [o, o])).toBe(once);
    const del = ops.txDelete({ id: 'zzz', date: '2026-11-25' });
    expect(applyOp(once, del)).toBe(once);
  });
  it('ngân sách theo (kỳ, khoản); lịch rỗng thì xoá dòng; chốt kỳ', () => {
    let b = applyOp(toCsv(H.budgets, []), ops.budgetSet('2026-11', 'Lương', 5));
    b = applyOp(b, ops.budgetSet('2026-11', 'Lương', 7));
    expect(parseCsv(b)).toEqual([{ period: '2026-11', item: 'Lương', amount: '7' }]);
    let c = applyOp(undefined, ops.calendarSet({ date: '2026-11-26', hen_ho: true, xe: false, ban_be: false, event: '' }));
    expect(parseCsv(c)).toHaveLength(1);
    c = applyOp(c, ops.calendarSet({ date: '2026-11-26', hen_ho: false, xe: false, ban_be: false, event: '' }));
    expect(parseCsv(c)).toHaveLength(0);
    const cl = applyOp(undefined, ops.closingSet('2026-11', 100));
    expect(parseCsv(applyOp(cl, ops.closingSet('2026-11', null)))).toHaveLength(0);
  });
  it('settings.json: vá từng phần', () => {
    const t = applyOp('{"a":1,"b":2}', ops.settingsPatch({ yearly_goal: 9 }));
    expect(JSON.parse(t)).toEqual({ a: 1, b: 2, yearly_goal: 9 });
  });
});

describe('dataset & đổi tên danh mục', () => {
  const files = demoFiles();
  it('parse dữ liệu giả', () => {
    const d = parseDataset(files);
    expect(d.categories).toHaveLength(16);
    expect(d.transactions.length).toBeGreaterThan(20);
    expect(d.budgets).toHaveLength(14 * 12);
  });
  it('đổi tên đổi ở mọi file giao dịch, ngân sách, ghi chú — một lượt', () => {
    const changed = renameCategoryInFiles(files, 'Ăn uống', 'Ăn & uống');
    expect(Object.keys(changed).sort()).toEqual(['budgets.csv', 'categories.csv', 'transactions/2026-11.csv']);
    const merged = applyOpsToFiles(files, []);
    Object.assign(merged, changed);
    const d = parseDataset(merged);
    expect(d.transactions.some((t) => t.category === 'Ăn uống')).toBe(false);
    expect(d.budgets.some((b) => b.item === 'Ăn & uống')).toBe(true);
  });
});
