// Kho câu trích dẫn ở màn hình chờ: đủ số lượng, không trùng, có bản tiếng Anh, xáo trộn không lặp.
import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentLang } from '@/lib/i18n';
import { nextQuote, QUOTES, quoteBy, quoteText } from '@/lib/quotes';

const VI = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

describe('kho câu trích dẫn', () => {
  it('có ít nhất 100 câu', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(100);
  });

  it('mã số liền nhau từ 0, không câu nào trống', () => {
    QUOTES.forEach((q, i) => {
      expect(q.id).toBe(i);
      expect(q.vi.trim().length).toBeGreaterThan(5);
      expect(q.en.trim().length).toBeGreaterThan(5);
    });
  });

  it('không trùng câu (cả tiếng Việt lẫn tiếng Anh)', () => {
    const dup = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);
    expect(dup(QUOTES.map((q) => q.vi.toLowerCase()))).toEqual([]);
    expect(dup(QUOTES.map((q) => q.en.toLowerCase()))).toEqual([]);
  });

  it('bản tiếng Anh không lẫn chữ tiếng Việt (kể cả tên nguồn)', () => {
    for (const q of QUOTES) {
      expect(VI.test(q.en), q.en).toBe(false);
      if (q.by) expect(VI.test(q.by[1]), q.by[1]).toBe(false);
    }
  });

  it('bản tiếng Việt thật sự là tiếng Việt', () => {
    for (const q of QUOTES) expect(VI.test(q.vi), q.vi).toBe(true);
  });

  it('đủ ngắn để đọc trên màn hình 330px (không tràn khung)', () => {
    for (const q of QUOTES) {
      expect(q.vi.length, q.vi).toBeLessThanOrEqual(130);
      expect(q.en.length, q.en).toBeLessThanOrEqual(190);
      if (q.by) expect(q.by[0].length, q.by[0]).toBeLessThanOrEqual(28);
    }
  });

  it('nguồn: nhãn # đã được đổi thành tên; câu khuyết danh không có nguồn', () => {
    for (const q of QUOTES) if (q.by) { expect(q.by[0].startsWith('#')).toBe(false); expect(q.by[1].startsWith('#')).toBe(false); }
    expect(QUOTES.some((q) => q.by === null)).toBe(true);
    expect(QUOTES.filter((q) => q.by?.[0] === 'Tục ngữ Việt Nam').length).toBeGreaterThanOrEqual(10);
  });
});

describe('chọn câu theo ngôn ngữ', () => {
  afterEach(() => setCurrentLang('vi'));

  it('tiếng Việt / tiếng Anh', () => {
    const q = QUOTES.find((x) => x.by?.[0] === 'Lão Tử')!;
    expect(quoteText(q)).toBe(q.vi);
    expect(quoteBy(q)).toBe('Lão Tử');
    setCurrentLang('en');
    expect(quoteText(q)).toBe(q.en);
    expect(quoteBy(q)).toBe('Lao Tzu');
  });

  it('câu khuyết danh: nguồn rỗng', () => {
    const q = QUOTES.find((x) => x.by === null)!;
    expect(quoteBy(q)).toBe('');
  });
});

describe('nextQuote (túi xáo trộn)', () => {
  it('hiện hết mọi câu đúng một lần rồi mới lặp lại', () => {
    const n = QUOTES.length;
    const seen = Array.from({ length: n }, () => nextQuote().id);
    expect(new Set(seen).size).toBe(n);
  });

  it('không bao giờ hiện cùng một câu hai lần liền, kể cả khi sang túi mới', () => {
    let prev = nextQuote().id;
    for (let i = 0; i < QUOTES.length * 5; i++) {
      const cur = nextQuote().id;
      expect(cur).not.toBe(prev);
      prev = cur;
    }
  });

  it('bộ ngẫu nhiên xấu (luôn trả 0) vẫn không lặp liền', () => {
    let prev = nextQuote(() => 0).id;
    for (let i = 0; i < QUOTES.length * 3; i++) {
      const cur = nextQuote(() => 0).id;
      expect(cur).not.toBe(prev);
      prev = cur;
    }
  });
});
