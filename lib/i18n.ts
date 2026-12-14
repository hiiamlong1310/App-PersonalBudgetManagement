// Song ngữ Việt/Anh. Khoá dịch CHÍNH LÀ câu tiếng Việt (mặc định), nên thiếu bản dịch thì vẫn hiện tiếng Việt.
// Dữ liệu người dùng (tên danh mục, ghi chú, sự kiện…) giữ nguyên, không dịch.
import { EN } from './i18n-en';
import type { Lang } from './prefs';

let current: Lang = 'vi';
/** Gọi bởi <I18nRoot> trước khi các trang vẽ lại. */
export const setCurrentLang = (l: Lang) => { current = l; };
export const currentLang = () => current;

type Params = Record<string, string | number>;

/** Chuỗi có phần thay đổi sinh ra từ lib/ (không đi qua t() lúc tạo). */
const PATTERNS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Kỳ (\d{2}\/\d{4})$/, (m) => `Period ${m[1]}`],
  [/^Chuyển sang Kỳ (\d{2}\/\d{4})$/, (m) => `Carried to period ${m[1]}`],
  [/^Còn (\d+) ngày$/, (m) => `${m[1]} day${m[1] === '1' ? '' : 's'} left`],
  [/^(.+): (\d+)% đã dùng$/, (m) => `${tr(m[1])}: ${m[2]}% used`],
  [/^(.+): chi ngoài ngân sách$/, (m) => `${tr(m[1])}: spent without budget`],
  [/^(.+): chưa có ngân sách$/, (m) => `${tr(m[1])}: no budget yet`],
  [/^(.+) · (-?[\d.]+)tr$/, (m) => `${tr(m[1])} · ${m[2]}M`],
  [/^GitHub (\d+) ghi (.+)$/, (m) => `GitHub ${m[1]} write ${m[2]}`],
  [/^Không ghi được (.+) sau (\d+) lần \(xung đột liên tục\)\.$/, (m) => `Could not write ${m[1]} after ${m[2]} tries (repeated conflicts).`],
];

/** Bản tiếng Anh của `s`, hoặc chính `s` nếu chưa có. Dùng trong test. */
export function tr(s: string): string {
  const hit = EN[s];
  if (hit !== undefined) return hit;
  for (const [re, f] of PATTERNS) {
    const m = re.exec(s);
    if (m) return f(m);
  }
  return s;
}

/** Dịch `s` (câu tiếng Việt) sang ngôn ngữ đang chọn. `{n}` trong câu được thay bằng `p.n`. */
export function t(s: string, p?: Params): string {
  const out = current === 'en' ? tr(s) : s;
  return p ? out.replace(/\{(\w+)\}/g, (all, k: string) => (k in p ? String(p[k]) : all)) : out;
}

/** Chọn theo ngôn ngữ cho câu cần ngữ pháp riêng (số nhiều…). */
export const pick = <T,>(vi: T, en: T): T => (current === 'en' ? en : vi);
