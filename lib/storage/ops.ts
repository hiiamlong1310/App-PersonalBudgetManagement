import { parseCsv, parseJson, toCsv, toJson, type Row } from './csv';

/**
 * Thao tác theo dòng, idempotent (áp lại bao nhiêu lần cũng cho cùng kết quả)
 * nên có thể thử lại an toàn khi gặp xung đột 409/422.
 */
export type Op =
  | { kind: 'csv'; path: string; header: string[]; keys: string[]; action: 'upsert' | 'delete'; row: Row; sort?: string[] }
  | { kind: 'json'; path: string; patch: Record<string, unknown> };

const keyOf = (r: Row, keys: string[]) => keys.map((k) => r[k] ?? '').join('\u0001');

function cmp(a: string, b: string): number {
  const na = Number(a), nb = Number(b);
  if (a !== '' && b !== '' && Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function applyOp(text: string | undefined, op: Op): string {
  if (op.kind === 'json') {
    return toJson({ ...parseJson<Record<string, unknown>>(text, {}), ...op.patch });
  }
  const rows = parseCsv(text);
  const k = keyOf(op.row, op.keys);
  const i = rows.findIndex((r) => keyOf(r, op.keys) === k);
  if (op.action === 'delete') {
    if (i >= 0) rows.splice(i, 1);
  } else if (i >= 0) rows[i] = { ...rows[i], ...op.row };
  else rows.push(op.row);
  if (op.sort?.length) {
    const idx = new Map(rows.map((r, n) => [r, n]));
    rows.sort((a, b) => {
      for (const c of op.sort!) { const d = cmp(a[c] ?? '', b[c] ?? ''); if (d) return d; }
      return idx.get(a)! - idx.get(b)!;
    });
  }
  return toCsv(op.header, rows);
}

export function applyOps(text: string | undefined, ops: Op[]): string | undefined {
  let t = text;
  for (const o of ops) t = applyOp(t, o);
  return t;
}

/** Áp danh sách thao tác lên toàn bộ tập file. */
export function applyOpsToFiles(files: Record<string, string>, ops: Op[]): Record<string, string> {
  const out = { ...files };
  for (const o of ops) out[o.path] = applyOp(out[o.path], o);
  return out;
}
