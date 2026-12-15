/**
 * Gợi ý ghi chú khi nhập nhanh: lấy từ các ghi chú đã từng nhập, phân theo danh mục.
 * Không phân biệt hoa/thường và dấu tiếng Việt ("an sang" khớp "Ăn Sáng").
 */

/** Bỏ dấu + hạ chữ thường, GIỮ NGUYÊN độ dài (mỗi ký tự → đúng một ký tự) để vị trí khớp dùng lại được cho bản gốc. */
export function fold(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD')[0].toLowerCase();
    out += c.length === ch.length ? c : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch;
  }
  return out;
}

export interface NoteStat {
  category: string;
  note: string;
  /** Bản đã bỏ dấu để so khớp. */
  key: string;
  /** Số lần đã nhập. */
  count: number;
  /** Vị trí giao dịch gần nhất (càng lớn càng mới). */
  last: number;
  /** Số tiền của lần nhập gần nhất với ghi chú này. */
  amount: number;
}

/** Gom ghi chú đã nhập theo (danh mục, nội dung). `txs` phải xếp theo thời gian tăng dần. */
export function buildNoteIndex(txs: readonly { category: string; note: string; amount?: number }[]): NoteStat[] {
  const m = new Map<string, NoteStat>();
  txs.forEach((t, i) => {
    const note = t.note.trim();
    if (!note) return;
    const id = `${t.category}\u0000${note}`;
    const s = m.get(id);
    if (s) { s.count++; s.last = i; s.amount = t.amount ?? 0; } else m.set(id, { category: t.category, note, key: fold(note), count: 1, last: i, amount: t.amount ?? 0 });
  });
  return [...m.values()];
}

export interface Suggestion {
  category: string;
  note: string;
  count: number;
  /** Số tiền lần nhập gần nhất (0 = không rõ). */
  amount: number;
  /** Đoạn [từ, đến) trong `note` khớp với chữ đang gõ (để tô đậm). */
  marks: [number, number][];
}
export interface SuggestGroup { category: string; items: Suggestion[] }

export interface SuggestOpts {
  /** Chữ đang gõ trong ô ghi chú. */
  query: string;
  /** Danh mục đang chọn ('' = chưa chọn). */
  category: string;
  /** Các danh mục cùng loại (chi hoặc thu) với giao dịch đang nhập: chỉ gợi ý trong số này. */
  allowed: ReadonlySet<string>;
  ownMax?: number;
  otherPerCategory?: number;
  otherMax?: number;
}

/** Vị trí khớp của từng từ trong `q` trong `key` (đầu từ trước; từ dài ≥ 3 chữ thì cho khớp giữa từ). null = có từ không khớp. */
function match(key: string, tokens: string[]): { marks: [number, number][]; rank: number } | null {
  const marks: [number, number][] = [];
  let rank = 0;
  for (const tk of tokens) {
    let at = -1;
    for (let i = key.indexOf(tk); i >= 0; i = key.indexOf(tk, i + 1)) {
      if (i === 0 || /[\s:;,.()+\-/]/.test(key[i - 1])) { at = i; break; }
    }
    if (at < 0 && tk.length >= 3) { at = key.indexOf(tk); rank = Math.max(rank, 2); } // khớp giữa từ (chỉ từ ≥ 3 chữ, tránh nhiễu): xếp sau
    if (at < 0) return null;
    marks.push([at, at + tk.length]);
  }
  if (rank === 0 && key.startsWith(tokens[0])) rank = -1; // khớp từ đầu tiên của ghi chú: xếp trước nhất
  marks.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const m of marks) {
    const p = merged[merged.length - 1];
    if (p && m[0] <= p[1]) p[1] = Math.max(p[1], m[1]); else merged.push([m[0], m[1]]);
  }
  return { marks: merged, rank };
}

/**
 * Danh sách gợi ý, đã nhóm theo danh mục: nhóm của danh mục đang chọn đứng trước, các danh mục khác (cùng loại) sau.
 * Chưa gõ gì: chỉ gợi ý trong danh mục đang chọn (mới nhất trước); chưa chọn danh mục thì gợi ý các ghi chú mới nhất của mọi danh mục.
 */
export function suggestNotes(index: readonly NoteStat[], o: SuggestOpts): SuggestGroup[] {
  const ownMax = o.ownMax ?? 5;
  const perCat = o.otherPerCategory ?? 2;
  const otherMax = o.otherMax ?? 6;
  const q = o.query.trim();
  const tokens = fold(q).split(/\s+/).filter(Boolean);
  const typed = tokens.length > 0;

  const scored: { s: NoteStat; marks: [number, number][]; rank: number }[] = [];
  for (const s of index) {
    if (!o.allowed.has(s.category)) continue;
    if (typed) {
      if (s.note === q) continue; // đã gõ đúng y như vậy
      const m = match(s.key, tokens);
      if (m) scored.push({ s, ...m });
    } else scored.push({ s, marks: [], rank: 0 });
  }
  // Xếp: khớp tốt trước → nhập nhiều lần trước → mới hơn trước (chưa gõ gì: mới nhất trước)
  scored.sort(typed
    ? (a, b) => a.rank - b.rank || b.s.count - a.s.count || b.s.last - a.s.last
    : (a, b) => b.s.last - a.s.last);

  const toSug = (x: (typeof scored)[number]): Suggestion => ({ category: x.s.category, note: x.s.note, count: x.s.count, amount: x.s.amount, marks: x.marks });
  const groups: SuggestGroup[] = [];
  const own = o.category ? scored.filter((x) => x.s.category === o.category).slice(0, ownMax).map(toSug) : [];
  if (own.length) groups.push({ category: o.category, items: own });
  if (o.category && !typed) return groups;

  const byCat = new Map<string, Suggestion[]>();
  let total = 0;
  for (const x of scored) {
    if (x.s.category === o.category) continue;
    const l = byCat.get(x.s.category) ?? [];
    if (l.length >= perCat || total >= otherMax) continue;
    l.push(toSug(x)); total++;
    byCat.set(x.s.category, l);
  }
  for (const [category, items] of byCat) groups.push({ category, items });
  return groups;
}
