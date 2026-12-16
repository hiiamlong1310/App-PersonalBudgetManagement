// Đọc file sao lưu .zip (do nút "Tải toàn bộ" của app, hoặc "Download ZIP" của repo GitHub dữ liệu) để khôi phục vào tài khoản.
import { strFromU8, unzipSync } from 'fflate';
import { isDataPath } from './backend';
import { parseDataset, PATH } from './schema';

export interface Backup { files: Record<string, string>; fileCount: number; txCount: number; periods: string[] }

const MAX_ZIP = 20 * 1024 * 1024;
const MAX_FILE = 4 * 1024 * 1024;

/** Bỏ thư mục gốc (zip tải từ GitHub có dạng `ten-repo-main/…`); chỉ giữ file dữ liệu của sổ. */
export function dataPathOf(name: string): string | null {
  const parts = name.replace(/\\/g, '/').split('/').filter(Boolean);
  if (parts[0] === '__MACOSX') return null;
  for (let skip = 0; skip <= Math.min(2, parts.length - 1); skip++) {
    const p = parts.slice(skip).join('/');
    if (isDataPath(p)) return p;
  }
  return null;
}

export function readBackupZip(bytes: Uint8Array): Backup {
  if (bytes.length > MAX_ZIP) throw new Error('File quá lớn để là bản sao lưu của sổ.');
  let raw: Record<string, Uint8Array>;
  try { raw = unzipSync(bytes, { filter: (f) => f.originalSize <= MAX_FILE && dataPathOf(f.name) !== null }); }
  catch { throw new Error('Không đọc được file này. Hãy chọn file .zip lấy từ nút “Tải toàn bộ” của ứng dụng.'); }
  const files: Record<string, string> = {};
  for (const [name, buf] of Object.entries(raw)) {
    const p = dataPathOf(name);
    if (p) files[p] = strFromU8(buf);
  }
  if (!Object.keys(files).length) throw new Error('Không thấy dữ liệu của sổ trong file này.');
  if (PATH.settings in files) {
    try { JSON.parse(files[PATH.settings].replace(/^﻿/, '')); } catch { throw new Error('File cài đặt (settings.json) trong bản sao lưu bị hỏng.'); }
  }
  const d = parseDataset(files);
  const periods = Object.keys(files).flatMap((p) => /^transactions\/(\d{4}-\d{2})\.csv$/.exec(p)?.[1] ?? []).sort();
  return { files, fileCount: Object.keys(files).length, txCount: d.transactions.length, periods };
}
