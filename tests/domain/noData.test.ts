import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Repo app là PUBLIC: không được chứa dữ liệu thật.
const root = process.cwd();
const BANNED_EXT = /\.(xlsx|xlsm|xls|csv)$/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', 'out', '.git', 'shots'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

describe('repo công khai không chứa dữ liệu', () => {
  const files = walk(root);
  it('không có file .xlsx/.csv', () => {
    expect(files.filter((f) => BANNED_EXT.test(f))).toEqual([]);
  });
  it('.gitignore chặn dữ liệu', () => {
    const gi = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
    for (const pat of ['*.xlsx', '*.csv', '.env*']) expect(gi).toContain(pat);
  });
});
