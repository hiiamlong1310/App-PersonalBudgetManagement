// Bảo đảm mọi câu tiếng Việt hiện trên giao diện đều có bản tiếng Anh.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EN } from '@/lib/i18n-en';
import { setCurrentLang, t, tr } from '@/lib/i18n';
import { fmtK } from '@/lib/format';

const ROOT = path.resolve(import.meta.dirname, '..');
const VI = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

/** Các file có chữ hiện lên giao diện. lib/: chỉ các file sinh ra nhãn, trạng thái, thông báo lỗi. */
const LIB_FILES = [
  'lib/domain/today.ts', 'lib/domain/report.ts', 'lib/domain/dates.ts', 'lib/domain/types.ts',
  'lib/storage/store.tsx', 'lib/storage/sync.ts', 'lib/storage/github.ts',
];
/** Chuỗi tiếng Việt cố ý không dịch. */
const ALLOW = new Set([
  'Sổ thu chi cá nhân theo kỳ lương 25 → 24', // metadata lúc build (trang tĩnh), không đổi theo ngôn ngữ
  'Tiếng Việt', // tên ngôn ngữ
  'Tỷ lệ trả nợ', // so sánh nội bộ (startsWith)
  'AppProvider thiếu', // lỗi lập trình, không bao giờ hiện cho người dùng
  'Gửi tiết kiệm', 'Rút tiết kiệm', // tên danh mục (dữ liệu người dùng) nhắc trong Hướng dẫn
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
    const missing = [...literals].filter(([k]) => !ALLOW.has(k) && !(k in EN) && tr(k) === k).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('bản dịch giữ đúng các chỗ {tham số}', () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const bad = Object.entries(EN).filter(([vi, en]) => ph(vi) !== ph(en)).map(([vi]) => vi);
    expect(bad).toEqual([]);
  });

  it('bản dịch không còn chữ tiếng Việt', () => {
    const bad = Object.entries(EN).filter(([, en]) => VI.test(en)).map(([vi]) => vi);
    expect(bad).toEqual([]);
  });
});

describe('t()', () => {
  afterEach(() => setCurrentLang('vi'));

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
