// Tên hiển thị MẶC ĐỊNH (cứng trong code) của 18 danh mục ở các ngôn ngữ khác. Khoá = tên danh mục trong dữ liệu (tiếng Việt, giữ
// nguyên vì ngân sách và giao dịch tham chiếu bằng tên này). Người dùng có thể sửa tên từng ngôn ngữ trong Cài đặt (lưu ở thiết bị);
// danh mục tự thêm không có tên mặc định → hiện nguyên tên.
// Dùng " & " để chia tên dài: các biểu đồ lấy phần đầu làm nhãn ngắn (xem shortCat).
import { DEFAULT_CATEGORIES } from './domain/categories';
import type { Lang } from './prefs';

export const CAT_NAMES: Record<string, Record<Exclude<Lang, 'vi'>, string>> = {
  'Lương': { en: 'Salary', ko: '급여', zh: '工资' },
  'Tăng ca & thưởng': { en: 'Overtime & bonus', ko: '초과근무 & 보너스', zh: '加班 & 奖金' },
  'Thu khác': { en: 'Other income', ko: '기타 수입', zh: '其他收入' },
  'Nhà & điện nước': { en: 'Housing & utilities', ko: '주거 & 공과금', zh: '住房 & 水电' },
  'Cước & ứng dụng': { en: 'Phone & apps', ko: '통신 & 앱', zh: '话费 & 应用' },
  'Ăn uống': { en: 'Food & drink', ko: '식비', zh: '餐饮' },
  'Hẹn hò': { en: 'Dating', ko: '데이트', zh: '约会' },
  'Xe & đi lại': { en: 'Transport', ko: '교통', zh: '交通' },
  'Sinh hoạt & cá nhân': { en: 'Living & personal', ko: '생활 & 개인', zh: '生活 & 个人' },
  'Bạn bè & hiếu hỉ': { en: 'Friends & gifts', ko: '친구 & 경조사', zh: '朋友 & 人情' },
  'Dịp đặc biệt': { en: 'Special occasions', ko: '특별한 날', zh: '特殊场合' },
  'Khác': { en: 'Other', ko: '기타', zh: '其他' },
  'Vay (tiền vào)': { en: 'Loan (money in)', ko: '대출 (입금)', zh: '借款(入账)' },
  'Trả nợ': { en: 'Debt repayment', ko: '부채 상환', zh: '还债' },
  'Gửi tiết kiệm': { en: 'Savings deposit', ko: '저축 입금', zh: '存入储蓄' },
  'Rút tiết kiệm': { en: 'Savings withdrawal', ko: '저축 인출', zh: '取出储蓄' },
  'Nhận giữ hộ': { en: 'Held for others (in)', ko: '맡아둔 돈 (입금)', zh: '代管款(收入)' },
  'Trả giữ hộ': { en: 'Held for others (out)', ko: '맡아둔 돈 (반환)', zh: '代管款(归还)' },
};

export type NameLang = Exclude<Lang, 'vi'>;
/** Tên danh mục do người dùng tự sửa theo từng ngôn ngữ (khoá = mã `order` của danh mục, nên đổi tên gốc không làm mất). */
export type CatNameOverrides = Partial<Record<NameLang, Record<number, string>>>;

/** Tên gốc (tiếng Việt) → mã `order` của 18 danh mục mặc định. */
export const DEFAULT_ORDER: ReadonlyMap<string, number> = new Map(DEFAULT_CATEGORIES.map((c) => [c.name, c.order]));
/** Tên mặc định theo mã `order` (cứng trong code) ở từng ngôn ngữ. */
export const DEFAULT_BY_ORDER: Readonly<Record<number, Record<NameLang, string>>> = Object.fromEntries(
  DEFAULT_CATEGORIES.map((c) => [c.order, CAT_NAMES[c.name]]),
);

/** Bản sao `o` với tên của danh mục `order` ở ngôn ngữ `lang` được đặt thành `name`; rỗng/null = xoá (về mặc định). */
export function withCatName(o: CatNameOverrides, lang: NameLang, order: number, name: string | null): CatNameOverrides {
  const rec = { ...(o[lang] ?? {}) };
  const v = name?.trim();
  if (v) rec[order] = v; else delete rec[order];
  const out: CatNameOverrides = { ...o, [lang]: rec };
  if (Object.keys(rec).length === 0) delete out[lang];
  return out;
}
