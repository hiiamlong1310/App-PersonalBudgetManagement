import { zipSync, strToU8 } from 'fflate';

/** Gói toàn bộ CSV/JSON (giữ BOM UTF-8 cho CSV) thành .zip. */
export function zipFiles(files: Record<string, string>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [p, t] of Object.entries(files)) entries[p] = strToU8(t);
  return zipSync(entries, { level: 6 });
}

export function downloadBlob(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
