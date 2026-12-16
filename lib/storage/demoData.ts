// Dữ liệu GIẢ (tổng hợp) dùng cho test và chế độ dùng thử. Không phải số liệu thật.
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { periodEnd, periodOf, periodStart, addPeriods } from '@/lib/domain/period';
import { addDays, type ISODate } from '@/lib/domain/dates';
import { GOAL_ITEM } from '@/lib/domain/types';
import { H, PATH } from './schema';
import { toCsv, toJson, type Row } from './csv';

const NOW = '2026-01-01T00:00:00Z';

export function demoFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  const first = '2026-11';
  files[PATH.settings] = toJson({ first_period: first, opening_balance: 1000000, yearly_goal: 60000000, pay_day: 25, schema_version: 1 });
  files[PATH.categories] = toCsv(H.categories, DEFAULT_CATEGORIES.map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v)])) as Row));

  const planned: Record<string, number> = {
    'Lương': 10000000, 'Tăng ca & thưởng': 1000000, 'Thu khác': 0, 'Nhà & điện nước': 2000000, 'Cước & ứng dụng': 300000,
    'Ăn uống': 2400000, 'Hẹn hò': 1500000, 'Xe & đi lại': 400000, 'Sinh hoạt & cá nhân': 500000, 'Bạn bè & hiếu hỉ': 300000,
    'Dịp đặc biệt': 500000, 'Khác': 200000, 'Trả nợ': 1000000, [GOAL_ITEM]: 2000000,
  };
  const brows: Row[] = [];
  for (let i = 0; i < 12; i++) {
    const p = addPeriods(first, i);
    for (const [item, amount] of Object.entries(planned)) brows.push({ period: p, item, amount: String(amount) });
  }
  files[PATH.budgets] = toCsv(H.budgets, brows);
  files[PATH.budgetNotes] = toCsv(H.budgetNotes, [{ item: 'Lương', note: 'Dữ liệu giả để thử' }]);

  // Lịch: Hẹn hò T7/CN, Xe thứ 4
  const S = periodStart(first), E = periodEnd(addPeriods(first, 2));
  const cal: Row[] = [];
  for (let d = S; d <= E; d = addDays(d, 1)) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay();
    const hh = wd === 6 || wd === 0, xe = wd === 3;
    if (hh || xe) cal.push({ date: d, hen_ho: hh ? '1' : '0', xe: xe ? '1' : '0', ban_be: '0', event: '' });
  }
  cal.push({ date: addDays(S, 20), hen_ho: '0', xe: '0', ban_be: '0', event: 'Sinh nhật bạn A' });
  files[PATH.calendar] = toCsv(H.calendar, cal);
  files[PATH.closings] = toCsv(H.closings, []);
  files[PATH.cash] = toCsv(H.cash, [
    { account: 'Tiền mặt', amount: '100000', updated_at: NOW },
    { account: 'Tài khoản', amount: '2000000', updated_at: NOW },
    { account: 'Ví Momo', amount: '300000', updated_at: NOW },
  ]);

  const tx: Row[] = [];
  let n = 0;
  const add = (date: string, category: string, amount: number, note = '') =>
    tx.push({ id: `demo${String(++n).padStart(4, '0')}`, date, category, amount: String(amount), note, created_at: NOW, updated_at: NOW });
  add(S, 'Lương', 10000000, 'Lương demo');
  add(addDays(S, 1), 'Nhà & điện nước', 2000000, 'Tiền trọ');
  add(addDays(S, 2), 'Trả nợ', 1000000, 'Trả nợ demo');
  add(addDays(S, 3), 'Gửi tiết kiệm', 3000000);
  for (let i = 0; i < 18; i++) {
    const d = addDays(S, i);
    add(d, 'Ăn uống', 50000 + ((i * 7919) % 8) * 10000, i % 2 ? 'Cơm trưa' : 'Ăn tối');
    if (i % 3 === 0) add(d, 'Xe & đi lại', 40000 + (i % 4) * 20000, 'Xăng');
    if (i % 4 === 1) add(d, 'Hẹn hò', 150000 + (i % 5) * 50000, 'Đi chơi');
    if (i % 6 === 2) add(d, 'Sinh hoạt & cá nhân', 60000 + (i % 3) * 30000);
  }
  add(addDays(S, 10), 'Dịp đặc biệt', 200000, 'Quà sinh nhật');
  add(addDays(S, 12), 'Bạn bè & hiếu hỉ', 350000, 'Mừng cưới');
  add(addDays(S, 5), 'Cước & ứng dụng', 120000, 'Cước điện thoại');
  files[PATH.tx(first)] = toCsv(H.tx, tx);
  return files;
}

/**
 * Sổ TẬP cho phần Hướng dẫn: dữ liệu giả dựng quanh ngày hôm nay (2 kỳ đã qua + kỳ này tới hôm qua), chỉ nằm trong bộ nhớ,
 * không bao giờ ghi lên GitHub/máy chủ. Kỳ này chưa có khoản nào của HÔM NAY để người dùng tự nhập và thấy số thay đổi.
 */
export function practiceFiles(today: ISODate): Record<string, string> {
  const cur = periodOf(today);
  const first = addPeriods(cur, -2);
  const files: Record<string, string> = {};
  files[PATH.settings] = toJson({ first_period: first, opening_balance: 2000000, yearly_goal: 0, pay_day: 25, schema_version: 1 });
  files[PATH.categories] = toCsv(H.categories, DEFAULT_CATEGORIES.map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v)])) as Row));

  const planned: Record<string, number> = {
    'Lương': 10000000, 'Tăng ca & thưởng': 1000000, 'Thu khác': 0, 'Nhà & điện nước': 2000000, 'Cước & ứng dụng': 300000,
    'Ăn uống': 2400000, 'Hẹn hò': 1500000, 'Xe & đi lại': 400000, 'Sinh hoạt & cá nhân': 500000, 'Bạn bè & hiếu hỉ': 300000,
    'Dịp đặc biệt': 500000, 'Khác': 200000, 'Trả nợ': 1000000, [GOAL_ITEM]: 2000000,
  };
  // Kỳ này có kế hoạch, kỳ sau để trống → có chỗ để tập "Sao chép kỳ trước"
  const brows: Row[] = [];
  for (let i = 0; i <= 2; i++) {
    const p = addPeriods(first, i);
    for (const [item, amount] of Object.entries(planned)) brows.push({ period: p, item, amount: String(amount) });
  }
  files[PATH.budgets] = toCsv(H.budgets, brows);
  files[PATH.budgetNotes] = toCsv(H.budgetNotes, []);

  const S = periodStart(first), E = periodEnd(addPeriods(cur, 1));
  const cal: Row[] = [];
  for (let d = S; d <= E; d = addDays(d, 1)) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay();
    const hh = wd === 6 || wd === 0, xe = wd === 3;
    const ev = d === addDays(today, 3) ? 'Sinh nhật bạn A' : '';
    if (hh || xe || ev) cal.push({ date: d, hen_ho: hh ? '1' : '0', xe: xe ? '1' : '0', ban_be: '0', event: ev });
  }
  files[PATH.calendar] = toCsv(H.calendar, cal);
  files[PATH.closings] = toCsv(H.closings, []);
  files[PATH.cash] = toCsv(H.cash, [
    { account: 'Tiền mặt', amount: '150000', updated_at: NOW },
    { account: 'Tài khoản', amount: '2500000', updated_at: NOW },
    { account: 'Ví Momo', amount: '300000', updated_at: NOW },
  ]);

  let n = 0;
  for (let k = 0; k <= 2; k++) {
    const p = addPeriods(first, k);
    const start = periodStart(p);
    const last = addDays(today, -1) < periodEnd(p) ? addDays(today, -1) : periodEnd(p);
    const tx: Row[] = [];
    const add = (date: string, category: string, amount: number, note = '') => {
      if (date > last) return;
      tx.push({ id: `tap${String(++n).padStart(4, '0')}`, date, category, amount: String(amount), note, created_at: NOW, updated_at: NOW });
    };
    add(start, 'Lương', 10000000, 'Lương');
    add(addDays(start, 1), 'Nhà & điện nước', 2000000, 'Tiền trọ');
    add(addDays(start, 2), 'Trả nợ', 1000000);
    add(addDays(start, 3), 'Gửi tiết kiệm', 2000000);
    add(addDays(start, 4), 'Cước & ứng dụng', 120000, 'Cước điện thoại');
    for (let i = 0; i < 30; i++) {
      const d = addDays(start, i);
      if (d > last) break;
      // Kỳ này ăn hơi nhiều để ngày hôm nay có một cảnh báo thật cho chương Thông báo
      add(d, 'Ăn uống', (k === 2 ? 90000 : 60000) + ((i * 7919) % 6) * 10000, i % 2 ? 'Cơm trưa' : 'Ăn tối');
      if (i % 3 === 0) add(d, 'Xe & đi lại', 40000 + (i % 4) * 20000, 'Xăng');
      const wd = new Date(d + 'T00:00:00Z').getUTCDay();
      if (wd === 6) add(d, 'Hẹn hò', 200000 + (i % 3) * 50000, 'Đi chơi');
      if (i % 6 === 2) add(d, 'Sinh hoạt & cá nhân', 60000 + (i % 3) * 30000);
    }
    if (tx.length) files[PATH.tx(p)] = toCsv(H.tx, tx);
  }
  return files;
}
