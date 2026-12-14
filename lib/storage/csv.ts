import Papa from 'papaparse';

export const BOM = '﻿';
export type Row = Record<string, string>;

export const stripBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

export function parseCsv(text: string | undefined): Row[] {
  if (!text) return [];
  const res = Papa.parse<Row>(stripBom(text), { header: true, skipEmptyLines: 'greedy' });
  return res.data;
}

const esc = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** UTF-8 có BOM (mở được bằng Excel), xuống dòng LF. */
export function toCsv(header: string[], rows: Row[]): string {
  const lines = [header.map(esc).join(',')];
  for (const r of rows) lines.push(header.map((h) => esc(r[h])).join(','));
  return BOM + lines.join('\n') + '\n';
}

export function parseJson<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  try { return JSON.parse(stripBom(text)) as T; } catch { return fallback; }
}
export const toJson = (o: unknown) => JSON.stringify(o, null, 2) + '\n';

export const num = (s: string | undefined): number => {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};
