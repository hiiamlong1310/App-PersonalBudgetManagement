import { describe, expect, it } from 'vitest';
import { Model } from '@/lib/domain/model';
import { buildReport, rankStatus } from '@/lib/domain/report';
import { buildToday, statusOf } from '@/lib/domain/today';
import { buildBudget } from '@/lib/domain/budget';
import { reconcileCash } from '@/lib/domain/cash';
import { parseDataset } from '@/lib/storage/schema';
import { demoFiles } from '@/lib/storage/demoData';

const data = parseDataset(demoFiles());
const model = (today: string) => new Model(data, today);

describe('báo cáo kỳ (dữ liệu giả)', () => {
  const m = model('2026-12-10');
  const r = buildReport(m, '2026-11');
  it('số dư cuối sổ sách = đầu + vào − ra', () => {
    const a = r.actual;
    expect(a.close).toBe(a.open + a.income + a.loan + a.withdraw - a.fixed - a.flex - a.repay - a.deposit);
    expect(a.result).toBe(a.income - a.fixed - a.flex - a.repay);
  });
  it('kế hoạch: gửi tiết kiệm = (đầu + thu) − chi − nợ ⇒ cuối kỳ KH = 0', () => {
    expect(r.plan.close).toBe(0);
    expect(r.plan.deposit).toBe(r.plan.open + r.plan.income - r.plan.fixed - r.plan.flex - r.plan.repay);
  });
  it('thác nước có 9 bước, nền không âm', () => {
    expect(r.waterfall).toHaveLength(9);
    expect(r.waterfall.every((s) => s.base >= 0 && s.bar >= 0)).toBe(true);
  });
  it('xếp hạng giảm dần theo đã chi, 9 danh mục', () => {
    expect(r.ranking).toHaveLength(9);
    for (let i = 1; i < r.ranking.length; i++) expect(r.ranking[i - 1].spent).toBeGreaterThanOrEqual(r.ranking[i].spent);
  });
  it('11 vòng quỹ', () => expect(r.funds).toHaveLength(11));
  it('theo ngày: đường nhịp chi đều chạm 1 ở cuối kỳ, ngày tương lai không có %', () => {
    expect(r.daily).toHaveLength(r.days);
    expect(r.daily[r.daily.length - 1].pace).toBe(1);
    expect(r.daily.find((d) => d.isFuture)!.flexCumPct).toBeNull();
    expect(r.daily.filter((d) => d.isToday)).toHaveLength(1);
  });
  it('sự kiện có trạng thái', () => {
    const ev = r.events.find((e) => e.event === 'Sinh nhật bạn A')!;
    expect(ev.status).toMatch(/^Còn \d+ ngày$|^Đã qua$|^Hôm nay$/);
  });
});

describe('tình trạng danh mục', () => {
  it('thứ tự xét', () => {
    expect(rankStatus(0, 0)).toBe('Không phát sinh');
    expect(rankStatus(101, 100)).toBe('Vượt ngân sách');
    expect(rankStatus(100, 100)).toBe('Vừa đủ');
    expect(rankStatus(80, 100)).toBe('Sắp hết');
    expect(rankStatus(79, 100)).toBe('Ổn');
    expect(rankStatus(5, 0)).toBe('Vượt ngân sách');
  });
});

describe('Mục Tiêu Hôm Nay', () => {
  it('trạng thái theo thứ tự ưu tiên', () => {
    const base = { C: 100, Er: 50, J: 10, H: 10, F: 3, I: 0 };
    expect(statusOf({ ...base, C: 0 })).toBe('Không có ngân sách');
    expect(statusOf({ ...base, Er: 0 })).toBe('Hết quỹ, tạm dừng');
    expect(statusOf({ ...base, J: -1, H: 0 })).toBe('Ngoài kế hoạch');
    expect(statusOf({ ...base, J: -1 })).toBe('Vượt mức hôm nay');
    expect(statusOf({ ...base, F: 0 })).toBe('Chưa lên lịch');
    expect(statusOf({ ...base, H: 0, J: 0 })).toBe('Hôm nay không có lịch');
    expect(statusOf(base)).toBe('Chưa chi');
    expect(statusOf({ ...base, I: 5, J: 5 })).toBe('Trong mức');
  });
  it('mỗi hạng mục hằng ngày chỉ chia phần còn lại của chính nó', () => {
    const t = buildToday(model('2026-12-05'));
    expect(t.R).toBe(20);
    expect(t.rows).toHaveLength(6);
    const perDay = t.rows.filter((r) => r.kind === 'daily').reduce((s, r) => s + r.G * r.F, 0);
    const pos = t.rows.filter((r) => r.kind === 'daily').reduce((s, r) => s + Math.max(0, r.Er), 0);
    expect(perDay).toBeLessThanOrEqual(pos + 1);
    expect(t.projectedSaving).toBe(t.planSaving - t.overPlan);
  });
  it('ngày cuối kỳ: R = 1; sau kỳ: R = 0', () => {
    expect(buildToday(model('2026-12-24'), '2026-12-24').R).toBe(1);
  });
});

describe('ngân sách & số dư chuyển sang', () => {
  it('kỳ đầu = số dư mở đầu; kỳ sau = 0 khi kỳ trước chưa kết thúc', () => {
    const m = model('2026-12-10');
    expect(m.carry('2026-11')).toBe(1000000);
    expect(m.carry('2026-12')).toBe(0);
  });
  it('kỳ trước đã qua: chuyển sang = số sổ sách; nếu đã chốt thì lấy số thực tế', () => {
    const m = model('2026-12-30');
    expect(m.carry('2026-12')).toBe(m.bookEnd('2026-11'));
    const closed = new Model({ ...data, closings: [{ period: '2026-11', actual_balance: 123 }] }, '2026-12-10');
    expect(closed.carry('2026-12')).toBe(123);
  });
  it('tự nhập số dư chuyển sang: kỳ nào cũng nhập được, các kỳ sau tính tiếp từ số đó, xoá đi thì về số tự tính', () => {
    const auto = model('2027-02-10');
    expect(auto.carryTyped('2026-11')).toBe(1000000);
    expect(auto.carryTyped('2027-01')).toBeUndefined();
    expect(auto.carryBook('2027-01')).toBe(auto.carry('2027-01'));
    expect(auto.carryBook('2027-02')).toBeUndefined(); // kỳ 01/2027 chưa kết thúc
    const typed = new Model({ ...data, closings: [{ period: '2026-11', actual_balance: 777 }] }, '2027-02-10');
    expect(typed.carryTyped('2026-12')).toBe(777);
    expect(typed.carry('2026-12')).toBe(777);
    expect(typed.carryBook('2026-12')).toBe(auto.carry('2026-12'));
    expect(typed.carry('2027-01') - auto.carry('2027-01')).toBe(777 - auto.carry('2026-12'));
    // số 0 tự nhập vẫn là số tự nhập
    expect(new Model({ ...data, closings: [{ period: '2026-11', actual_balance: 0 }] }, '2027-02-10').carry('2026-12')).toBe(0);
  });
  it('cột Tổng: nguồn trừ Σ số dư chuyển sang từ kỳ 2', () => {
    const m = model('2027-12-01');
    const b = buildBudget(m);
    const carry2 = b.columns.slice(1).reduce((s, c) => s + c.carry, 0);
    expect(b.total.source).toBe(b.columns.reduce((s, c) => s + c.source, 0) - carry2);
    expect(b.columns[11].cumSaving).toBe(b.total.saving);
  });
  it('khối mục tiêu năm', () => {
    const b = buildBudget(model('2026-12-10'));
    expect(b.yearly.missing).toBe(Math.max(0, b.yearly.goal - b.yearly.plan12));
    expect(b.yearly.last12).toBe(b.columns[11].saving * 12);
  });
  it('quỹ Dịp đặc biệt cộng dồn', () => {
    const m = model('2026-12-30');
    // kỳ 12: ngân sách DĐB 2 kỳ − đã chi trước kỳ 12
    expect(m.fundBudget('2026-12')).toBe(1000000 - 200000);
  });
});

describe('tiền đang có', () => {
  it('đối soát tiền', () => {
    const c = reconcileCash(model('2026-12-10'), '2026-12-10');
    expect(c.actualTotal).toBe(2400000);
    expect(c.diff).toBe(c.actualTotal - c.book);
  });
});
