// Bảo đảm mọi câu tiếng Việt hiện trên giao diện đều có bản tiếng Anh.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EN } from '@/lib/i18n-en';
import { KO } from '@/lib/i18n-ko';
import { ZH } from '@/lib/i18n-zh';
import { CAT_NAMES, DEFAULT_BY_ORDER, withCatName } from '@/lib/i18n-cat';
import { DEFAULT_CATEGORIES } from '@/lib/domain/categories';
import { cn, localeOf, pick, setCategoryIndex, setCurrentCatLang, setCurrentCatNames, setCurrentLang, t, tr } from '@/lib/i18n';
import { fmtK } from '@/lib/format';

const ROOT = path.resolve(import.meta.dirname, '..');
const VI = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

/** Các file có chữ hiện lên giao diện. lib/: chỉ các file sinh ra nhãn, trạng thái, thông báo lỗi. */
const LIB_FILES = [
  'lib/domain/today.ts', 'lib/domain/report.ts', 'lib/domain/dates.ts', 'lib/domain/types.ts',
  'lib/storage/store.tsx', 'lib/storage/sync.ts', 'lib/storage/github.ts', 'lib/storage/cloud.ts', 'lib/storage/importZip.ts', 'lib/storage/biometric.ts',
];
/** Chuỗi tiếng Việt cố ý không dịch. */
const ALLOW = new Set([
  'Sổ thu chi cá nhân theo kỳ lương 25 → 24', // metadata lúc build (trang tĩnh), không đổi theo ngôn ngữ
  'Tiếng Việt', // tên ngôn ngữ
  'Tỷ lệ trả nợ', // so sánh nội bộ (startsWith)
  'AppProvider thiếu', // lỗi lập trình, không bao giờ hiện cho người dùng
  // Tên danh mục mặc định (dữ liệu người dùng) có bản dịch riêng trong lib/i18n-cat.ts (cn), nên không cần khoá EN.
]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.tsx?$/.test(f) && !f.includes('.test.') ? [p] : [];
  });
}
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}
const unescape = (s: string) => s.replace(/\\n/g, '\n').replace(/\\(['"`\\])/g, '$1');

/** Liệt kê chuỗi '…', "…" và `…` (bỏ qua template có ${…}, kể cả template lồng nhau). */
function strings(code: string): string[] {
  const out: string[] = [];
  let i = 0;
  const skipTemplate = (): boolean => { // code[i] === '`'; trả về true nếu có ${…}
    let expr = false;
    i++;
    while (i < code.length && code[i] !== '`') {
      if (code[i] === '\\') { i += 2; continue; }
      if (code[i] === '$' && code[i + 1] === '{') {
        expr = true; i += 2;
        for (let depth = 1; i < code.length && depth > 0; i++) {
          if (code[i] === '`') { skipTemplate(); continue; }
          if (code[i] === '{') depth++;
          else if (code[i] === '}') depth--;
        }
        continue;
      }
      i++;
    }
    i++;
    return expr;
  };
  while (i < code.length) {
    const c = code[i];
    if (c === "'" || c === '"') {
      const start = ++i;
      while (i < code.length && code[i] !== c && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1;
      if (code[i] === c) out.push(unescape(code.slice(start, i)));
      i++;
    } else if (c === '`') {
      const start = i + 1;
      if (!skipTemplate()) out.push(unescape(code.slice(start, i - 1)));
    } else i++;
  }
  return out;
}

const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'components')), ...LIB_FILES.map((f) => path.join(ROOT, f))];
const tKeys = new Map<string, string>();
const literals = new Map<string, string>();
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const code = stripComments(readFileSync(f, 'utf8'));
  for (const m of code.matchAll(/\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`([^`$]*)`)/g)) {
    tKeys.set(unescape(m[1] ?? m[2] ?? m[3]), rel);
  }
  for (const s of strings(code)) if (VI.test(s)) literals.set(s, rel);
}

describe('i18n EN coverage', () => {
  it('tìm thấy khoá để kiểm tra', () => {
    expect(tKeys.size).toBeGreaterThan(200);
    expect(literals.size).toBeGreaterThan(100);
    expect(literals.has('Vượt mức hôm nay')).toBe(true);
  });

  it("mọi t('…') đều có bản tiếng Anh", () => {
    const missing = [...tKeys].filter(([k]) => !(k in EN) && tr(k) === k && !ALLOW.has(k)).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('mọi chuỗi tiếng Việt khác trên giao diện đều có bản tiếng Anh', () => {
    const missing = [...literals].filter(([k]) => !ALLOW.has(k) && !(k in CAT_NAMES) && !(k in EN) && tr(k) === k).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  const DICTS = { EN, KO, ZH } as const;
  for (const [name, dict] of Object.entries(DICTS)) {
    it(`${name}: bản dịch giữ đúng các chỗ {tham số}`, () => {
      const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      const bad = Object.entries(dict).filter(([vi, out]) => ph(vi) !== ph(out)).map(([vi]) => vi);
      expect(bad).toEqual([]);
    });

    it(`${name}: bản dịch không còn chữ tiếng Việt`, () => {
      const bad = Object.entries(dict).filter(([, out]) => VI.test(out)).map(([vi]) => vi);
      expect(bad).toEqual([]);
    });
  }

  it('tiếng Hàn và tiếng Trung có đúng các khoá như tiếng Anh', () => {
    const en = Object.keys(EN).sort();
    expect(Object.keys(KO).sort()).toEqual(en);
    expect(Object.keys(ZH).sort()).toEqual(en);
  });

  it('không bản dịch nào để trống', () => {
    for (const dict of [EN, KO, ZH]) expect(Object.entries(dict).filter(([, v]) => v.trim() === '').map(([k]) => k)).toEqual([]);
  });
});

describe('t()', () => {
  afterEach(() => { setCurrentLang('vi'); setCurrentCatLang('auto'); });

  it('mặc định tiếng Việt, giữ nguyên câu gốc', () => {
    expect(t('Hôm nay')).toBe('Hôm nay');
    expect(t('Còn {n} ngày', { n: 3 })).toBe('Còn 3 ngày');
  });

  it('tiếng Anh: tra từ điển, thay tham số, chuỗi động từ lib/', () => {
    setCurrentLang('en');
    expect(t('Hôm nay')).toBe('Today');
    expect(t('Đã nhập {n} khoản · vừa rồi {x}', { n: 2, x: '35,000 đ' })).toBe('Added 2 · last 35,000 đ');
    expect(t('Kỳ 11/2026')).toBe('Period 11/2026');
    expect(t('Còn 1 ngày')).toBe('1 day left');
    expect(t('Còn 5 ngày')).toBe('5 days left');
    expect(t('Cố định: 80% đã dùng')).toBe('Fixed: 80% used');
    expect(t('− Trả nợ · 1.5tr')).toBe('− Debt repayment · 1.5M');
    expect(t('Tên lạ không có')).toBe('Tên lạ không có');
  });

  it('fmtK đổi "tr" thành "M" khi dùng tiếng Anh', () => {
    expect(fmtK(1_500_000)).toBe('1.5tr');
    setCurrentLang('en');
    expect(fmtK(1_500_000)).toBe('1.5M');
    expect(fmtK(35_000)).toBe('35k');
  });
});

describe('tiếng Hàn / tiếng Trung', () => {
  afterEach(() => { setCurrentLang('vi'); setCurrentCatLang('auto'); });

  it('tra từ điển, thay tham số, chuỗi động từ lib/', () => {
    setCurrentLang('ko');
    expect(t('Hôm nay')).toBe('오늘');
    expect(t('Đã nhập {n} khoản · vừa rồi {x}', { n: 2, x: '35,000 đ' })).toBe('2건 입력됨 · 방금 35,000 đ');
    expect(t('Kỳ 11/2026')).toBe('기간 11/2026');
    expect(t('Còn 5 ngày')).toBe('5일 남음');
    expect(t('Cố định: 80% đã dùng')).toBe('고정: 80% 사용');
    setCurrentLang('zh');
    expect(t('Hôm nay')).toBe('今天');
    expect(t('Kỳ 11/2026')).toBe('周期 11/2026');
    expect(t('Còn 5 ngày')).toBe('剩 5 天');
    expect(t('Cố định: 80% đã dùng')).toBe('固定:已用 80%');
  });

  it('chuỗi chưa có bản dịch Hàn/Trung rơi về tiếng Anh, rồi tiếng Việt', () => {
    setCurrentLang('ko');
    expect(t('Tên lạ không có')).toBe('Tên lạ không có');
    expect(tr('Hôm nay', 'ko')).toBe('오늘');
  });

  it('fmtK dùng "M" cho mọi ngôn ngữ trừ tiếng Việt', () => {
    for (const l of ['en', 'ko', 'zh'] as const) {
      setCurrentLang(l);
      expect(fmtK(1_500_000)).toBe('1.5M');
    }
  });

  it('pick chọn đúng ngôn ngữ, Hàn/Trung thiếu thì dùng tiếng Anh', () => {
    expect(pick('a', 'b', 'c', 'd')).toBe('a');
    setCurrentLang('ko');
    expect(pick('a', 'b', 'c', 'd')).toBe('c');
    expect(pick('a', 'b')).toBe('b');
    setCurrentLang('zh');
    expect(pick('a', 'b', 'c', 'd')).toBe('d');
  });

  it('locale theo ngôn ngữ', () => {
    expect([localeOf('vi'), localeOf('en'), localeOf('ko'), localeOf('zh')]).toEqual(['vi-VN', 'en-GB', 'ko-KR', 'zh-CN']);
  });
});

describe('tên danh mục (cn)', () => {
  afterEach(() => { setCurrentLang('vi'); setCurrentCatLang('auto'); setCurrentCatNames({}); setCategoryIndex([]); });

  it('có bản dịch cho đủ danh mục mặc định, đủ 3 ngôn ngữ, không còn chữ Việt', () => {
    for (const c of DEFAULT_CATEGORIES) {
      const m = CAT_NAMES[c.name];
      expect(m, c.name).toBeTruthy();
      for (const l of ['en', 'ko', 'zh'] as const) {
        expect(m[l].trim(), c.name + ' ' + l).not.toBe('');
        expect(VI.test(m[l]), c.name + ' ' + l).toBe(false);
      }
    }
  });

  it('mặc định theo ngôn ngữ app; tiếng Việt giữ nguyên', () => {
    expect(cn('Ăn uống')).toBe('Ăn uống');
    setCurrentLang('en');
    expect(cn('Ăn uống')).toBe('Food & drink');
    setCurrentLang('ko');
    expect(cn('Ăn uống')).toBe('식비');
    setCurrentLang('zh');
    expect(cn('Ăn uống')).toBe('餐饮');
  });

  it('chọn riêng ngôn ngữ cho tên danh mục, không phụ thuộc ngôn ngữ app', () => {
    setCurrentCatLang('en');
    expect(cn('Hẹn hò')).toBe('Dating'); // app vẫn tiếng Việt
    expect(t('Hôm nay')).toBe('Hôm nay');
    setCurrentLang('en');
    setCurrentCatLang('ko');
    expect(cn('Hẹn hò')).toBe('데이트');
    expect(t('Hôm nay')).toBe('Today');
    setCurrentCatLang('vi');
    expect(cn('Hẹn hò')).toBe('Hẹn hò');
  });

  it('danh mục tự thêm / đổi tên: giữ nguyên', () => {
    setCurrentLang('en');
    expect(cn('Cà phê sáng')).toBe('Cà phê sáng');
  });

  it('chuỗi động có tên danh mục theo ngôn ngữ danh mục (kể cả khi app là tiếng Việt)', () => {
    setCurrentCatLang('en');
    expect(t('Ăn uống: 80% đã dùng')).toBe('Food & drink: 80% đã dùng');
    expect(t('Ăn uống: chi ngoài ngân sách')).toBe('Food & drink: chi ngoài ngân sách');
    expect(t('Kỳ 11/2026')).toBe('Kỳ 11/2026');
    setCurrentLang('ko');
    expect(t('Ăn uống: 80% đã dùng')).toBe('Food & drink: 80% 사용');
    setCurrentCatLang('auto');
    expect(t('Ăn uống: 80% đã dùng')).toBe('식비: 80% 사용');
    expect(t('Trả nợ · 1.5tr')).toBe('부채 상환 · 1.5M');
  });
});

describe('tên danh mục do người dùng sửa theo ngôn ngữ', () => {
  afterEach(() => { setCurrentLang('vi'); setCurrentCatLang('auto'); setCurrentCatNames({}); setCategoryIndex([]); });

  it('withCatName: đặt, ghi đè, xoá (rỗng/null) và dọn ngôn ngữ trống', () => {
    let o = withCatName({}, 'en', 6, '  Meals  ');
    expect(o).toEqual({ en: { 6: 'Meals' } });
    o = withCatName(o, 'ko', 6, '밥');
    o = withCatName(o, 'en', 7, 'Date night');
    expect(o).toEqual({ en: { 6: 'Meals', 7: 'Date night' }, ko: { 6: '밥' } });
    o = withCatName(o, 'en', 6, null);
    expect(o.en).toEqual({ 7: 'Date night' });
    o = withCatName(o, 'en', 7, '   ');
    expect(o).toEqual({ ko: { 6: '밥' } });
  });

  it('tên tự sửa thắng tên mặc định, chỉ ở đúng ngôn ngữ; ô trống về mặc định', () => {
    setCurrentCatNames({ en: { 6: 'Meals' }, ko: { 6: '밥' } });
    setCurrentLang('en');
    expect(cn('Ăn uống')).toBe('Meals');
    expect(cn('Hẹn hò')).toBe(DEFAULT_BY_ORDER[7].en);
    setCurrentLang('ko');
    expect(cn('Ăn uống')).toBe('밥');
    setCurrentLang('zh');
    expect(cn('Ăn uống')).toBe(CAT_NAMES['Ăn uống'].zh);
    setCurrentLang('vi');
    expect(cn('Ăn uống')).toBe('Ăn uống'); // tiếng Việt = tên gốc trong dữ liệu
  });

  it('theo mã danh mục: đổi tên gốc (tiếng Việt) vẫn giữ tên mặc định / tên tự sửa của ngôn ngữ khác', () => {
    setCategoryIndex([{ name: 'Ăn uống (mới)', order: 6 }, { name: 'Cà phê sáng', order: 17 }]);
    setCurrentLang('en');
    expect(cn('Ăn uống (mới)')).toBe('Food & drink');
    setCurrentCatNames({ en: { 6: 'Meals', 17: 'Morning coffee' } });
    expect(cn('Ăn uống (mới)')).toBe('Meals');
    expect(cn('Cà phê sáng')).toBe('Morning coffee'); // danh mục tự thêm cũng sửa được tên từng ngôn ngữ
    setCurrentCatNames({});
    expect(cn('Cà phê sáng')).toBe('Cà phê sáng'); // chưa sửa: giữ nguyên
  });

  it('chuỗi động dùng tên tự sửa', () => {
    setCurrentCatNames({ en: { 6: 'Meals' } });
    setCurrentLang('en');
    expect(t('Ăn uống: 80% đã dùng')).toBe('Meals: 80% used');
  });
});
