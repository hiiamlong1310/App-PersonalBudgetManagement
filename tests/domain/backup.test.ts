import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MemoryBackend } from '@/lib/storage/backend';
import { stripBom } from '@/lib/storage/csv';
import { demoFiles } from '@/lib/storage/demoData';
import { zipFiles } from '@/lib/storage/exportZip';
import { dataPathOf, readBackupZip } from '@/lib/storage/importZip';
import { MemoryPersist } from '@/lib/storage/persist';
import { parseDataset } from '@/lib/storage/schema';
import { starterFiles } from '@/lib/storage/starter';
import { SyncEngine } from '@/lib/storage/sync';

describe('khôi phục từ .zip', () => {
  it('zip do app xuất ra đọc lại đúng từng file', () => {
    const src = demoFiles();
    const bk = readBackupZip(zipFiles(src));
    // BOM đầu file bị bỏ khi giải nén (GitHub cũng bỏ khi đọc); nội dung còn lại giống hệt
    expect(bk.files).toEqual(Object.fromEntries(Object.entries(src).map(([p, t]) => [p, stripBom(t)])));
    expect(bk.fileCount).toBe(Object.keys(src).length);
    expect(bk.txCount).toBe(parseDataset(src).transactions.length);
    expect(bk.periods).toEqual(['2026-11']);
  });

  it('zip “Download ZIP” của GitHub (có thư mục gốc, README, archive): chỉ lấy file dữ liệu', () => {
    const z = zipSync({
      'Long-PersonalBudgetManagement-main/README.md': strToU8('x'),
      'Long-PersonalBudgetManagement-main/budgets.csv': strToU8('period,item,amount\n2026-11,Lương,1\n'),
      'Long-PersonalBudgetManagement-main/transactions/2026-11.csv': strToU8('id,date,category,amount,note,created_at,updated_at\na,2026-11-26,Ăn uống,5,,t,t\n'),
      'Long-PersonalBudgetManagement-main/archive/old.csv': strToU8('x'),
      'Long-PersonalBudgetManagement-main/push.json': strToU8('{}'),
      '__MACOSX/budgets.csv': strToU8('rác'),
    });
    const bk = readBackupZip(z);
    expect(Object.keys(bk.files).sort()).toEqual(['budgets.csv', 'transactions/2026-11.csv']);
    expect(bk.txCount).toBe(1);
  });

  it('dataPathOf bỏ tối đa 2 cấp thư mục và đường dẫn kiểu Windows', () => {
    expect(dataPathOf('a\\b\\settings.json')).toBe('settings.json');
    expect(dataPathOf('a/b/c/settings.json')).toBeNull();
    expect(dataPathOf('transactions/2026-11.csv')).toBe('transactions/2026-11.csv');
    expect(dataPathOf('x/README.md')).toBeNull();
  });

  it('từ chối file không phải zip, zip không có dữ liệu, settings.json hỏng', () => {
    expect(() => readBackupZip(strToU8('không phải zip'))).toThrow('Không đọc được file này');
    expect(() => readBackupZip(zipSync({ 'a.txt': strToU8('x') }))).toThrow('Không thấy dữ liệu');
    expect(() => readBackupZip(zipSync({ 'settings.json': strToU8('{hỏng') }))).toThrow('settings.json');
  });
});

describe('sổ mới', () => {
  it('starterFiles: kỳ đầu theo hôm nay, danh mục mặc định, số dư đầu kỳ', () => {
    const d = parseDataset(starterFiles('2026-12-16', 1_500_000));
    expect(d.settings.first_period).toBe('2026-11'); // 16/12 vẫn thuộc kỳ 25/11 → 24/12
    expect(d.settings.opening_balance).toBe(1_500_000);
    expect(d.categories.length).toBeGreaterThan(10);
    expect(d.transactions).toEqual([]);
    expect(parseDataset(starterFiles('2026-12-25', 0)).settings.first_period).toBe('2026-12'); // từ ngày 25 là kỳ mới
  });
});

describe('thay toàn bộ dữ liệu (commitMany có xoá)', () => {
  it('file không có trong bản sao lưu bị xoá, file mới được ghi', async () => {
    const be = new MemoryBackend(demoFiles());
    const eng = new SyncEngine(be, new MemoryPersist());
    await eng.init();
    const backup = { 'settings.json': '{"first_period":"2025-01"}\n', 'budgets.csv': 'period,item,amount\n' };
    await eng.commitMany((cur) => {
      const out: Record<string, string | null> = { ...backup };
      for (const p of Object.keys(cur)) if (!(p in backup)) out[p] = null;
      return out;
    }, 'khôi phục');
    expect([...be.files.keys()].sort()).toEqual(['budgets.csv', 'settings.json']);
    expect(Object.keys(eng.getState().files).sort()).toEqual(['budgets.csv', 'settings.json']);
  });
});
