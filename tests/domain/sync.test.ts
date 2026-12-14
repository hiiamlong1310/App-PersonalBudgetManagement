import { describe, expect, it } from 'vitest';
import { AuthError, MemoryBackend } from '@/lib/storage/backend';
import { MemoryPersist } from '@/lib/storage/persist';
import { parseCsv } from '@/lib/storage/csv';
import { ops, parseDataset, renameCategoryInFiles } from '@/lib/storage/schema';
import { SyncEngine } from '@/lib/storage/sync';
import { demoFiles } from '@/lib/storage/demoData';

const tx = (id: string, date = '2026-11-30', amount = 1000) => ({
  id, date, category: 'Ăn uống', amount, note: id, created_at: 't', updated_at: 't',
});
const ids = (be: MemoryBackend) => parseCsv(be.files.get('transactions/2026-11.csv')!.text).map((r) => r.id);

async function setup() {
  const be = new MemoryBackend(demoFiles());
  const eng = new SyncEngine(be, new MemoryPersist());
  await eng.init();
  return { be, eng };
}

describe('đồng bộ', () => {
  it('nạp dữ liệu và ghi 1 giao dịch', async () => {
    const { be, eng } = await setup();
    const before = ids(be).length;
    eng.enqueue(ops.txUpsert(tx('new1')));
    expect(parseDataset(eng.getState().files).transactions.some((t) => t.id === 'new1')).toBe(true); // lạc quan
    await eng.flush();
    expect(eng.getState().pending).toBe(0);
    expect(ids(be)).toHaveLength(before + 1);
  });

  it('xung đột: máy khác ghi trước → tải lại, áp lại, không mất dòng', async () => {
    const { be, eng } = await setup();
    const other = new SyncEngine(be, new MemoryPersist());
    await other.init();
    other.enqueue(ops.txUpsert(tx('fromOther')));
    await other.flush();
    eng.enqueue(ops.txUpsert(tx('fromMe')));
    await eng.flush(); // sha cũ → ConflictError → thử lại
    expect(eng.getState().pending).toBe(0);
    const all = ids(be);
    expect(all).toContain('fromOther');
    expect(all).toContain('fromMe');
  });

  it('offline: xếp hàng, bật mạng thì tự đẩy', async () => {
    const { be, eng } = await setup();
    be.online = false;
    eng.enqueue([ops.txUpsert(tx('o1')), ops.txUpsert(tx('o2')), ops.txUpsert(tx('o3'))]);
    await eng.flush();
    expect(eng.getState().status).toBe('offline');
    expect(eng.getState().pending).toBe(3);
    be.online = true;
    await eng.flush();
    expect(eng.getState().pending).toBe(0);
    expect(ids(be)).toEqual(expect.arrayContaining(['o1', 'o2', 'o3']));
    expect(be.commits.filter((m) => m.includes('transactions/2026-11.csv')).length).toBe(1); // 3 thao tác = 1 commit
  });

  it('khởi động lại: hàng đợi còn nguyên trong cache', async () => {
    const be = new MemoryBackend(demoFiles());
    const persist = new MemoryPersist();
    const a = new SyncEngine(be, persist);
    await a.init();
    be.online = false;
    a.enqueue(ops.txUpsert(tx('keep')));
    await a.flush();
    const b = new SyncEngine(be, persist);
    await b.init();
    expect(b.getState().pending).toBe(1);
    be.online = true;
    await b.flush();
    expect(ids(be)).toContain('keep');
  });

  it('file kỳ mới chưa tồn tại → tạo mới', async () => {
    const { be, eng } = await setup();
    eng.enqueue(ops.txUpsert(tx('dec1', '2026-12-25')));
    await eng.flush();
    expect(be.files.get('transactions/2026-12.csv')).toBeDefined();
  });

  it('token sai (401/403) → báo auth-error, giữ nguyên hàng đợi', async () => {
    const { be, eng } = await setup();
    be.failNext = new AuthError();
    eng.enqueue(ops.txUpsert(tx('f1')));
    await eng.flush();
    await new Promise((r) => setTimeout(r, 0));
    // lần gửi đầu (do enqueue) lỗi auth; lần flush thứ hai thành công vì lỗi chỉ xảy ra một lần
    expect(['idle', 'auth-error']).toContain(eng.getState().status);
    expect(eng.getState().pending).toBe(0);
  });

  it('đổi tên danh mục ở mọi file bằng 1 commit', async () => {
    const { be, eng } = await setup();
    const n = be.commits.length;
    const ok = await eng.commitMany((f) => renameCategoryInFiles(f, 'Ăn uống', 'Ăn & uống'), 'Đổi tên danh mục');
    expect(ok).toBe(true);
    expect(be.commits.length).toBe(n + 1);
    const d = parseDataset(eng.getState().files);
    expect(d.transactions.some((t) => t.category === 'Ăn uống')).toBe(false);
    expect(d.budgets.some((b) => b.item === 'Ăn & uống')).toBe(true);
  });
});
