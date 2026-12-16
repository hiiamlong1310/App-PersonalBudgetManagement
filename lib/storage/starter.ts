// Bộ file cho một sổ MỚI (tài khoản vừa tạo): chỉ cài đặt + danh mục mặc định; ngân sách và giao dịch người dùng tự nhập.
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { periodOf } from '@/lib/domain/period';
import type { ISODate } from '@/lib/domain/dates';
import { H, PATH } from './schema';
import { toCsv, toJson, type Row } from './csv';

export function starterFiles(today: ISODate, openingBalance = 0): Record<string, string> {
  return {
    [PATH.settings]: toJson({ first_period: periodOf(today), opening_balance: Math.round(openingBalance) || 0, yearly_goal: 0, pay_day: 25, schema_version: 1 }),
    [PATH.categories]: toCsv(H.categories, DEFAULT_CATEGORIES.map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v)])) as Row)),
  };
}
