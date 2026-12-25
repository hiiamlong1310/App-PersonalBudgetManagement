import { describe, expect, it } from 'vitest';
import { HOLD_CATEGORIES } from '@/lib/domain/categories';
import { buildBudget } from '@/lib/domain/budget';
import { reconcileCash } from '@/lib/domain/cash';
import { buildDebt } from '@/lib/domain/debt';
import { Model } from '@/lib/domain/model';
import { buildOwn } from '@/lib/domain/own';
import { planOf } from '@/lib/domain/plan';
import { buildReport } from '@/lib/domain/report';
import { buildToday } from '@/lib/domain/today';
import type { Balance, Dataset } from '@/lib/domain/types';
import { parseCsv } from '@/lib/storage/csv';
import { demoFiles } from '@/lib/storage/demoData';
import { applyOpsToFiles } from '@/lib/storage/ops';
import { ops, parseDataset, renameCategoryInFiles } from '@/lib/storage/schema';

/** Sổ nhỏ, số tròn: đầu kỳ 1tr, lương 10tr, kỳ 25/11 → 24/12 (30 ngày). */
const NOW = '2026-11-25T00:00:00Z';
function book(tx: [string, string, number, string?, string?][], over: Partial<Dataset> = {}): Dataset {
  const base = parseDataset({});
  const plan = (period: string, o: Record<string, number>) => Object.entries(o).map(([item, amount]) => ({ period, item, amount }));
  return {
    ...base,
    settings: { ...base.settings, first_period: '2026-11', opening_balance: 1_000_000 },
    budgets: [
      ...plan('2026-11', { 'Lương': 10_000_000, 'Nhà & điện nước': 2_000_000, 'Ăn uống': 3_000_000, 'Trả nợ': 1_000_000 }),
      ...plan('2026-12', { 'Lương': 10_000_000, 'Nhà & điện nước': 2_000_000, 'Ăn uống': 3_000_000, 'Trả nợ': 1_000_000 }),
    ],
    transactions: tx.map(([date, category, amount, note = '', created_at = NOW], i) => ({ id: `t${i}`, date, category, amount, note, created_at, updated_at: created_at })),
    ...over,
  };
}
const debt = (x: Partial<Balance>): Balance => ({ id: 'b1', kind: 'debt', name: 'Cửa hàng', amount: 5_000_000, due: '', updated_at: '2026-12-01T00:00:00Z', ...x });

describe('danh mục giữ hộ', () => {
  it('sổ cũ chỉ có 16 danh mục: app tự ghép thêm 2, không đụng tới file', () => {
    const files = demoFiles();
    const old = { ...files, 'categories.csv': files['categories.csv'].split('\n').filter((l) => !/^9[12],/.test(l)).join('\n') };
    expect(parseCsv(old['categories.csv'])).toHaveLength(16);
    const d = parseDataset(old);
    expect(d.categories.map((c) => c.name).slice(-2)).toEqual(['Nhận giữ hộ', 'Trả giữ hộ']);
    expect(parseDataset(files).categories).toHaveLength(18); // đã có trong file thì không ghép trùng
    // Đổi tên danh mục chưa có trong file: dòng của nó được ghi vào file để tên mới giữ lại
    const out = renameCategoryInFiles(old, 'Nhận giữ hộ', 'Cầm hộ');
    expect(parseDataset({ ...old, ...out }).categories.filter((c) => c.group === 'Giữ hộ').map((c) => c.name)).toEqual(['Cầm hộ', 'Trả giữ hộ']);
  });

  it('nằm trong số dư sổ, nhưng không vào thu nhập, chi tiêu hay kết quả kỳ', () => {
    const plain = book([['2026-11-25', 'Lương', 10_000_000], ['2026-11-26', 'Ăn uống', 1_000_000]]);
    const hold = book([['2026-11-25', 'Lương', 10_000_000], ['2026-11-26', 'Ăn uống', 1_000_000], ['2026-11-27', 'Nhận giữ hộ', 7_000_000], ['2026-11-28', 'Trả giữ hộ', 2_000_000]]);
    const a = buildReport(new Model(plain, '2026-12-10'), '2026-11'), b = buildReport(new Model(hold, '2026-12-10'), '2026-11');
    expect(b.actual.income).toBe(a.actual.income);
    expect(b.actual.result).toBe(a.actual.result);
    expect(b.actual.close).toBe(a.actual.close + 5_000_000);
    expect(a.waterfall).toHaveLength(9);
    expect(b.waterfall.map((s) => s.key)).toEqual(['open', 'income', 'loan', 'withdraw', 'holdIn', 'fixed', 'flex', 'repay', 'deposit', 'holdOut', 'close']);
    const c = reconcileCash(new Model(hold, '2026-12-10'));
    expect(c.book).toBe(b.actual.close);
    expect(HOLD_CATEGORIES.map((h) => h.flow)).toEqual(['in', 'out']);
  });

  it('còn cầm qua kỳ sau: vẫn trừ khỏi tiền của mình', () => {
    const m = new Model(book([['2026-11-25', 'Lương', 10_000_000], ['2026-12-20', 'Nhận giữ hộ', 7_000_000], ['2026-12-25', 'Lương', 10_000_000], ['2026-12-26', 'Trả giữ hộ', 3_000_000]]), '2026-12-28');
    const o = buildOwn(m, '2026-12');
    expect([o.book, o.held, o.own]).toEqual([25_000_000, 4_000_000, 21_000_000]);
  });
});

describe('tiết kiệm trong ngân sách kế hoạch', () => {
  const S = 'Gửi tiết kiệm';
  const withSave = (amount: number | null, tx: [string, string, number][] = [], today = '2026-12-10', period = '2026-11') => {
    const b = book([['2026-11-25', 'Lương', 10_000_000], ...tx]);
    return new Model(amount === null ? b : { ...b, budgets: [...b.budgets, { period, item: S, amount }] }, today);
  };
  it('chưa nhập: mọi số như cũ (cả phần có thể tiết kiệm coi như gửi hết, dự báo không giữ lại đồng nào)', () => {
    const m = withSave(null), p = planOf(m, '2026-11'), r = buildReport(m, '2026-11'), o = buildOwn(m, '2026-11');
    expect([p.saving, p.deposit, p.rest]).toEqual([5_000_000, 5_000_000, 0]); // 1 + 10 − 2 − 3 − 1
    expect(p.savingRate).toBe(5 / 11);
    expect([r.plan.deposit, r.plan.close]).toEqual([5_000_000, 0]);
    expect(o.saveLeft).toBe(0);
  });
  it('kế hoạch bị hụt mà chưa nhập: không gửi tiết kiệm số âm, phần hụt hiện ở Còn lại', () => {
    const m = new Model(book([], { budgets: [{ period: '2026-11', item: 'Ăn uống', amount: 3_000_000 }] }), '2026-12-10');
    expect(planOf(m, '2026-11')).toMatchObject({ saving: -2_000_000, deposit: 0, rest: -2_000_000 });
  });
  it('đã nhập: phần còn lại chuyển sang cuối kỳ, số nhập là 0 cũng được tôn trọng', () => {
    const m = withSave(2_000_000), p = planOf(m, '2026-11'), r = buildReport(m, '2026-11');
    expect([p.saving, p.deposit, p.rest, p.savingRate]).toEqual([5_000_000, 2_000_000, 3_000_000, 2 / 11]);
    expect([r.plan.deposit, r.plan.close]).toEqual([2_000_000, 3_000_000]);
    expect(planOf(withSave(0), '2026-11')).toMatchObject({ deposit: 0, rest: 5_000_000 });
    expect(planOf(withSave(6_000_000), '2026-11').rest).toBe(-1_000_000);
  });
  it('tiền tiêu được mỗi ngày trừ phần tiết kiệm chưa gửi; gửi rồi thì không trừ hai lần', () => {
    const a = buildOwn(withSave(null), '2026-11'), b = buildOwn(withSave(3_000_000), '2026-11');
    expect([b.saveLeft, b.free, b.end]).toEqual([3_000_000, a.free - 3_000_000, a.end - 3_000_000]);
    const c = buildOwn(withSave(3_000_000, [['2026-12-01', S, 1_000_000]]), '2026-11');
    expect([c.saveLeft, c.free, c.end]).toEqual([2_000_000, b.free, b.end]);
    expect(buildOwn(withSave(3_000_000, [['2026-12-01', S, 4_000_000]]), '2026-11').saveLeft).toBe(0);
  });
  it('đường hết nợ: tiền để tiết kiệm ở kỳ tới không tính là tiền trả nợ', () => {
    const b = book([['2026-11-25', 'Lương', 10_000_000]], { balances: [debt({ due: '2027-01-20', amount: 20_000_000 })] });
    const a = buildDebt(new Model(b, '2026-12-10'));
    const c = buildDebt(new Model({ ...b, budgets: [...b.budgets, { period: '2026-12', item: S, amount: 1_500_000 }] }, '2026-12-10'));
    expect(c.gap - a.gap).toBe(1_500_000);
  });
  it('tiền giữ hộ còn trong số dư chuyển sang không tính là tiết kiệm được, nhưng vẫn nằm ở Còn lại', () => {
    // Kỳ 11 còn 11tr, trong đó 7tr giữ hộ; Kỳ 12: 18 + 10 − 6 = 22tr, của mình 15tr
    const tx: [string, string, number][] = [['2026-11-25', 'Lương', 10_000_000], ['2026-12-20', 'Nhận giữ hộ', 7_000_000]];
    const m = new Model(book(tx), '2026-12-28'), p = planOf(m, '2026-12'), r = buildReport(m, '2026-12');
    expect([p.carry, p.held, p.saving, p.deposit, p.rest]).toEqual([18_000_000, 7_000_000, 15_000_000, 15_000_000, 7_000_000]);
    expect(p.savingRate).toBe(15 / 21);
    expect([r.plan.deposit, r.plan.close]).toEqual([15_000_000, 7_000_000]);
    // Cộng dồn nhiều kỳ: tiền giữ hộ không bị trừ lặp (Kỳ 11 dư 5tr, Kỳ 12 thêm 10 − 6 = 4tr)
    const b = buildBudget(m, '2026-11', 2);
    expect([b.total.saving, b.columns[1].cumSaving]).toEqual([9_000_000, 9_000_000]);
    // Trả lại trong kỳ hay nhận thêm trong kỳ: số dư đầu kỳ vẫn gồm 7tr đó nên phần của mình không đổi
    for (const extra of [['2026-12-26', 'Trả giữ hộ', 7_000_000], ['2026-12-26', 'Nhận giữ hộ', 2_000_000]] as [string, string, number][]) {
      expect(planOf(new Model(book([...tx, extra]), '2026-12-28'), '2026-12').saving).toBe(15_000_000);
    }
    // Trả hết trước kỳ mới, hoặc kỳ trước chưa kết thúc (số dư chuyển sang đang là 0): không trừ gì
    expect(planOf(new Model(book([...tx, ['2026-12-21', 'Trả giữ hộ', 7_000_000]]), '2026-12-28'), '2026-12')).toMatchObject({ held: 0, saving: 15_000_000 });
    expect(planOf(new Model(book(tx), '2026-12-22'), '2026-12')).toMatchObject({ carry: 0, held: 0 });
    // Tự nhập số dư chuyển sang (gồm cả tiền giữ hộ) cho kỳ chưa tới: vẫn trừ
    expect(planOf(new Model(book(tx, { closings: [{ period: '2026-11', actual_balance: 9_000_000 }] }), '2026-12-22'), '2026-12')).toMatchObject({ carry: 9_000_000, held: 7_000_000, saving: 6_000_000 });
  });
  it('kế hoạch lấn vào tiền giữ hộ: có thể tiết kiệm âm, không đề nghị gửi số âm', () => {
    const m = new Model(book([['2026-12-20', 'Nhận giữ hộ', 7_000_000]], { budgets: [{ period: '2026-12', item: 'Ăn uống', amount: 3_000_000 }] }), '2026-12-28');
    expect(planOf(m, '2026-12')).toMatchObject({ carry: 8_000_000, held: 7_000_000, saving: -2_000_000, deposit: 0, rest: 5_000_000 });
    expect(buildReport(m, '2026-12').plan).toMatchObject({ deposit: 0, close: 5_000_000 });
  });
  it('lưu / bỏ số đã nhập chỉ đụng tới budgets.csv', () => {
    const files = demoFiles();
    const next = applyOpsToFiles(files, [ops.budgetSet('2026-11', S, 1_000_000)]);
    expect(Object.keys(next).filter((k) => next[k] !== files[k])).toEqual(['budgets.csv']);
    expect(new Model(parseDataset(next), '2026-12-10').budgetTyped('2026-11', 15)).toBe(1_000_000);
    const back = parseDataset(applyOpsToFiles(next, [ops.budgetSet('2026-11', S, null)]));
    expect(back.budgets).toEqual(parseDataset(files).budgets);
  });
});

describe('vay rồi trả ngay trong kỳ', () => {
  const tx: [string, string, number][] = [['2026-11-25', 'Lương', 10_000_000], ['2026-11-25', 'Trả nợ', 1_000_000], ['2026-12-07', 'Vay (tiền vào)', 2_000_000]];
  it('chưa trả: kết quả kỳ giữ nguyên như trước; trả rồi: không bị trừ và không báo vượt', () => {
    const before = new Model(book(tx), '2026-12-10');
    expect(before.loanReturned('2026-11-25', '2026-12-24')).toBe(0); // khoản trả 25/11 có trước khi vay
    expect(buildReport(before, '2026-11').actual.result).toBe(9_000_000);
    const after = new Model(book([...tx, ['2026-12-21', 'Trả nợ', 2_000_000]]), '2026-12-22');
    const r = buildReport(after, '2026-11');
    expect([r.actual.repay, r.actual.loanBack, r.actual.result]).toEqual([3_000_000, 2_000_000, 9_000_000]);
    expect(buildToday(after).overPlan).toBe(0);
  });
  it('trả nhiều hơn số vay thì phần dư vẫn tính là trả nợ', () => {
    const m = new Model(book([...tx, ['2026-12-21', 'Trả nợ', 2_500_000]]), '2026-12-22');
    expect(m.loanReturned('2026-11-25', '2026-12-24')).toBe(2_000_000);
    expect(buildToday(m).overPlan).toBe(500_000);
  });
});

describe('tiền của bạn đến ngày lương', () => {
  it('mỗi ngày = (tiền của mình − cố định và nợ còn phải trả) / số ngày còn lại', () => {
    const o = buildOwn(new Model(book([['2026-11-25', 'Lương', 10_000_000], ['2026-11-26', 'Nhà & điện nước', 1_500_000], ['2026-12-01', 'Ăn uống', 2_000_000]]), '2026-12-14'), '2026-11');
    expect([o.own, o.fixedLeft, o.repayLeft, o.daysLeft, o.payday]).toEqual([7_500_000, 500_000, 1_000_000, 11, '2026-12-25']);
    expect(o.perDay).toBe(Math.floor(6_000_000 / 11));
    expect(o.pace).toBe(100_000); // 2tr / 20 ngày
    expect(o.end).toBe(6_000_000 - 10 * 100_000);
    expect(o.runOut).toBeNull();
    expect(o.days).toHaveLength(30);
    expect(o.days[19]).toEqual({ date: '2026-12-14', own: 7_500_000, ahead: 7_500_000 });
  });
  it('báo ngày hết tiền và ngày thấp nhất', () => {
    const o = buildOwn(new Model(book([['2026-11-25', 'Lương', 10_000_000], ['2026-11-25', 'Nhà & điện nước', 2_000_000], ['2026-11-25', 'Trả nợ', 1_000_000], ['2026-12-01', 'Ăn uống', 7_600_000]]), '2026-12-14'), '2026-11');
    expect(o.own).toBe(400_000);
    expect(o.runOut).toBe('2026-12-16'); // 380k/ngày: 15/12 còn 20k, 16/12 âm
    expect(o.low).toMatchObject({ date: '2026-12-24', ahead: true });
  });
  it('sáng ngày lương chưa ghi lương: dùng lương kế hoạch; đầu kỳ dự báo theo ngân sách', () => {
    const o = buildOwn(new Model(book([]), '2026-11-25'), '2026-11');
    expect([o.own, o.salaryDue, o.byPlan, o.pace]).toEqual([1_000_000, 10_000_000, true, 100_000]);
    expect(o.runOut).toBeNull();
  });
  it('khoản đã ghi sẵn cho ngày sau: trừ khỏi phần tiêu được, vào dự báo đúng ngày, không tính trả hai lần', () => {
    const tx: [string, string, number][] = [['2026-11-25', 'Lương', 10_000_000], ['2026-12-01', 'Ăn uống', 2_000_000], ['2026-12-18', 'Nhà & điện nước', 2_000_000], ['2026-12-20', 'Ăn uống', 900_000]];
    const m = new Model(book(tx), '2026-12-14');
    const o = buildOwn(m, '2026-11');
    expect([o.own, o.booked, o.fixedLeft, o.repayLeft]).toEqual([9_000_000, -2_900_000, 0, 1_000_000]);
    expect(o.own + o.booked).toBe(buildReport(m, '2026-11').actual.close);
    expect(o.perDay).toBe(Math.floor(5_100_000 / 11));
    const at = (d: string) => o.days.find((x) => x.date === d)!.ahead;
    expect(at('2026-12-17')! - at('2026-12-18')!).toBe(2_100_000);
    expect(at('2026-12-19')! - at('2026-12-20')!).toBe(900_000);
    expect(o.end).toBe(9_000_000 - 1_000_000 - 2_000_000 - 900_000 - 9 * 100_000);
  });
  it('kỳ đã qua: chỉ có số thật, khớp số dư cuối kỳ của báo cáo', () => {
    const m = new Model(book([['2026-11-25', 'Lương', 10_000_000], ['2026-12-10', 'Ăn uống', 10_900_000], ['2026-12-20', 'Rút tiết kiệm', 500_000]]), '2027-01-05');
    const o = buildOwn(m, '2026-11');
    expect(o.state).toBe('past');
    expect(o.own).toBe(buildReport(m, '2026-11').actual.close);
    expect(o.low).toEqual({ date: '2026-12-10', amount: 100_000, ahead: false });
    expect(o.days.every((d) => d.ahead === null)).toBe(true);
  });
  it('ngày cuối kỳ và kỳ chưa tới không lỗi', () => {
    const m = new Model(book([['2026-11-25', 'Lương', 10_000_000]]), '2026-12-24');
    expect(buildOwn(m, '2026-11').daysLeft).toBe(1);
    expect(buildOwn(m, '2026-12').days).toHaveLength(0);
  });
});

describe('đường hết nợ', () => {
  const m = (balances: Balance[], tx: Parameters<typeof book>[0] = []) => new Model(book([['2026-11-25', 'Lương', 10_000_000], ...tx], { balances }), '2026-12-14');
  it('khoản Trả nợ nhập sau có tên chủ nợ thì số nợ tự giảm; phí, lãi, tên khác và khoản nhập trước thì không', () => {
    const late = '2026-12-10T00:00:00Z';
    const v = buildDebt(m([debt({ name: 'Thẻ tín dụng' })], [
      ['2026-12-10', 'Trả nợ', 1_000_000, 'thẻ tín dụng – trả gốc', late], ['2026-12-10', 'Trả nợ', 500_000, 'Thẻ tín dụng – phí đáo hạn', late],
      ['2026-12-10', 'Trả nợ', 300_000, 'Cửa hàng', late], ['2026-11-25', 'Trả nợ', 900_000, 'Thẻ tín dụng'], ['2026-12-11', 'Vay (tiền vào)', 200_000, 'Quẹt THE TIN DUNG', late],
    ]));
    expect(v.rows[0]).toMatchObject({ paid: 800_000, left: 4_200_000 });
    expect(buildDebt(m([debt({ name: 'Hoa' })], [['2026-12-10', 'Trả nợ', 500_000, 'Trả lại Hoa', late]])).total).toBe(4_500_000);
  });
  it('đến hạn còn thiếu bao nhiêu: cộng phần dư của kỳ này và các kỳ tới hạn, không tính trả nợ hai lần', () => {
    const v = buildDebt(m([debt({ due: '2027-01-20', amount: 20_000_000 }), debt({ id: 'b2', name: 'Bình', amount: 700_000 }), debt({ id: 'b3', kind: 'asset', name: 'Vàng', amount: 30_000_000 })]));
    const own = buildOwn(m([]), '2026-11');
    expect(v.avail).toBe(own.end + own.repayLeft + (10_000_000 - 5_000_000)); // Kỳ 12 bắt đầu 25/12, trước hạn
    expect([v.total, v.need, v.undated, v.assetTotal, v.due]).toEqual([20_700_000, 20_000_000, 700_000, 30_000_000, '2027-01-20']);
    expect(v.gap).toBe(20_000_000 - v.avail);
    expect(buildDebt(m([debt({ due: '2027-02-15' })])).noPlan).toEqual(['2027-01']);
  });
  it('lưu / xoá khoản nợ chỉ đụng tới balances.csv', () => {
    const files = demoFiles();
    const next = applyOpsToFiles(files, [ops.balanceUpsert(debt({ due: '2027-02-15', name: 'Thẻ, "đen"' }))]);
    expect(Object.keys(next).filter((k) => next[k] !== files[k])).toEqual(['balances.csv']);
    expect(parseDataset(next).balances).toEqual([debt({ due: '2027-02-15', name: 'Thẻ, "đen"' })]);
    expect(parseDataset(applyOpsToFiles(next, [ops.balanceDelete('b1')])).balances).toEqual([]);
    expect(parseDataset(files).balances).toEqual([]);
  });
});
