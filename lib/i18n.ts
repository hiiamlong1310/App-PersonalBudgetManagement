// Đa ngôn ngữ Việt / Anh / Hàn / Trung. Khoá dịch CHÍNH LÀ câu tiếng Việt (mặc định), nên thiếu bản dịch thì rơi về
// tiếng Anh rồi tiếng Việt. Dữ liệu người dùng (ghi chú, sự kiện, tên tài khoản…) giữ nguyên, không dịch.
// Tên danh mục là dữ liệu nhưng có bản hiển thị riêng (cn) theo cài đặt “Tên danh mục”; dữ liệu gốc không đổi.
import { DEFAULT_BY_ORDER, DEFAULT_ORDER, type CatNameOverrides } from './i18n-cat';
import { EN } from './i18n-en';
import { KO } from './i18n-ko';
import { ZH } from './i18n-zh';
import type { CatLang, Lang } from './prefs';

let current: Lang = 'vi';
let currentCat: CatLang = 'auto';
/** Gọi bởi <PrefsRoot> trước khi các trang vẽ lại. */
export const setCurrentLang = (l: Lang) => { current = l; };
export const currentLang = () => current;
export const setCurrentCatLang = (l: CatLang) => { currentCat = l; };
/** Ngôn ngữ thực tế của tên danh mục (“auto” = theo ngôn ngữ app). */
export const catLang = (): Lang => (currentCat === 'auto' ? current : currentCat);

let nameToOrder: ReadonlyMap<string, number> = new Map();
let overrides: CatNameOverrides = {};
/** Danh sách danh mục hiện có (tên → mã order), gọi từ store mỗi khi dữ liệu đổi: để tìm tên tuỳ chỉnh dù danh mục đã bị đổi tên gốc. */
export const setCategoryIndex = (cats: readonly { name: string; order: number }[]) => { nameToOrder = new Map(cats.map((c) => [c.name, c.order])); };
/** Tên danh mục người dùng tự sửa theo ngôn ngữ (từ <PrefsRoot>). */
export const setCurrentCatNames = (o: CatNameOverrides) => { overrides = o; };
const orderOf = (name: string): number | undefined => nameToOrder.get(name) ?? DEFAULT_ORDER.get(name);

const DICT: Record<Exclude<Lang, 'vi'>, Record<string, string>> = { en: EN, ko: KO, zh: ZH };

/** Mã locale cho toLocaleString / Intl. */
export const LOCALE: Record<Lang, string> = { vi: 'vi-VN', en: 'en-GB', ko: 'ko-KR', zh: 'zh-CN' };
export const localeOf = (l: Lang = current): string => LOCALE[l];

/**
 * Tên hiển thị của danh mục `name` (tên trong dữ liệu) ở ngôn ngữ tên danh mục: tên người dùng tự sửa, nếu không thì tên mặc định
 * cứng trong code. Tiếng Việt = tên gốc trong dữ liệu. Danh mục tự thêm chưa có tên ở ngôn ngữ đó: giữ nguyên.
 */
export function cn(name: string): string {
  const l = catLang();
  if (l === 'vi') return name;
  const order = orderOf(name);
  return order === undefined ? name : (overrides[l]?.[order] || DEFAULT_BY_ORDER[order]?.[l] || name);
}

type Params = Record<string, string | number>;
type Build = (m: RegExpExecArray) => string;
interface Pat { re: RegExp; cat?: true; vi?: Build; en: Build; ko: Build; zh: Build }

/** Tên có thể là danh mục (theo cài đặt Tên danh mục) hoặc nhóm (“Cố định”: theo ngôn ngữ app). */
const nm = (s: string, l: Lang): string => (orderOf(s) !== undefined ? cn(s) : tr(s, l));
const plural = (n: string) => (n === '1' ? '' : 's');

/** Chuỗi có phần thay đổi sinh ra từ lib/ (không đi qua t() lúc tạo). `cat`: có chứa tên danh mục nên cả tiếng Việt cũng phải xử lý. */
const PATTERNS: Pat[] = [
  { re: /^Kỳ (\d{2}\/\d{4})$/, en: (m) => `Period ${m[1]}`, ko: (m) => `기간 ${m[1]}`, zh: (m) => `周期 ${m[1]}` },
  { re: /^Chuyển sang Kỳ (\d{2}\/\d{4})$/, en: (m) => `Carried to period ${m[1]}`, ko: (m) => `${m[1]} 기간으로 이월`, zh: (m) => `结转至 ${m[1]} 周期` },
  { re: /^Còn (\d+) ngày$/, en: (m) => `${m[1]} day${plural(m[1])} left`, ko: (m) => `${m[1]}일 남음`, zh: (m) => `剩 ${m[1]} 天` },
  {
    re: /^(.+): (\d+)% đã dùng$/, cat: true,
    vi: (m) => `${cn(m[1])}: ${m[2]}% đã dùng`, en: (m) => `${nm(m[1], 'en')}: ${m[2]}% used`,
    ko: (m) => `${nm(m[1], 'ko')}: ${m[2]}% 사용`, zh: (m) => `${nm(m[1], 'zh')}:已用 ${m[2]}%`,
  },
  {
    re: /^(.+): chi ngoài ngân sách$/, cat: true,
    vi: (m) => `${cn(m[1])}: chi ngoài ngân sách`, en: (m) => `${nm(m[1], 'en')}: spent without budget`,
    ko: (m) => `${nm(m[1], 'ko')}: 예산 외 지출`, zh: (m) => `${nm(m[1], 'zh')}:预算外支出`,
  },
  {
    re: /^(.+): chưa có ngân sách$/, cat: true,
    vi: (m) => `${cn(m[1])}: chưa có ngân sách`, en: (m) => `${nm(m[1], 'en')}: no budget yet`,
    ko: (m) => `${nm(m[1], 'ko')}: 예산 없음`, zh: (m) => `${nm(m[1], 'zh')}:尚无预算`,
  },
  {
    re: /^(.+) · (-?[\d.]+)tr$/, cat: true,
    vi: (m) => `${cn(m[1])} · ${m[2]}tr`, en: (m) => `${nm(m[1], 'en')} · ${m[2]}M`,
    ko: (m) => `${nm(m[1], 'ko')} · ${m[2]}M`, zh: (m) => `${nm(m[1], 'zh')} · ${m[2]}M`,
  },
  { re: /^GitHub (\d+) ghi (.+)$/, en: (m) => `GitHub ${m[1]} write ${m[2]}`, ko: (m) => `GitHub ${m[1]} 쓰기 ${m[2]}`, zh: (m) => `GitHub ${m[1]} 写入 ${m[2]}` },
  {
    re: /^Không ghi được (.+) sau (\d+) lần \(xung đột liên tục\)\.$/,
    en: (m) => `Could not write ${m[1]} after ${m[2]} tries (repeated conflicts).`,
    ko: (m) => `${m[1]}을(를) ${m[2]}번 시도했지만 저장하지 못했습니다 (계속 충돌).`,
    zh: (m) => `尝试 ${m[2]} 次后仍无法写入 ${m[1]}(持续冲突)。`,
  },
];

/** Bản dịch của `s` sang `l` (mặc định tiếng Anh; ko/zh thiếu thì rơi về tiếng Anh), hoặc chính `s` nếu chưa có. */
export function tr(s: string, l: Lang = 'en'): string {
  if (l !== 'vi') {
    const hit = DICT[l][s] ?? EN[s];
    if (hit !== undefined) return hit;
  } else if (catLang() === 'vi') return s; // tiếng Việt chỉ cần xử lý tên danh mục nằm trong chuỗi động
  for (const p of PATTERNS) {
    if (l === 'vi' && !p.cat) continue;
    const m = p.re.exec(s);
    if (m) return (l === 'vi' ? p.vi! : p[l])(m);
  }
  return s;
}

/** Dịch `s` (câu tiếng Việt) sang ngôn ngữ đang chọn. `{n}` trong câu được thay bằng `p.n`. */
export function t(s: string, p?: Params): string {
  const out = tr(s, current);
  return p ? out.replace(/\{(\w+)\}/g, (all, k: string) => (k in p ? String(p[k]) : all)) : out;
}

/** Chọn theo ngôn ngữ cho câu cần ngữ pháp riêng (số nhiều, thứ, tháng…). Hàn/Trung thiếu thì dùng bản tiếng Anh. */
export const pick = <T,>(vi: T, en: T, ko: T = en, zh: T = en): T => ({ vi, en, ko, zh })[current];
