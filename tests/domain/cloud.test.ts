import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error — mock viết bằng .mjs thuần
import { createMock } from '../../tools/mock-supabase.mjs';
import { AuthError, ConflictError, MemoryBackend } from '@/lib/storage/backend';
import { CloudAuth, CloudBackend, CloudError, type CloudCfg } from '@/lib/storage/cloud';
import { MemoryPersist } from '@/lib/storage/persist';
import { ops } from '@/lib/storage/schema';
import { SyncEngine } from '@/lib/storage/sync';
import { demoFiles } from '@/lib/storage/demoData';

let server: http.Server;
let cfg: CloudCfg;
const mock = createMock({ invite: 'MA-MOI' });
const otp = async (email: string) => ((await (await fetch(`${cfg.url}/__admin/otp?email=${encodeURIComponent(email)}`)).json()) as { code: string }).code;
const reset = () => fetch(`${cfg.url}/__admin/reset`, { method: 'POST' });

beforeAll(async () => {
  server = http.createServer((req, res) => { void mock.handle(req, res); });
  await new Promise<void>((r) => server.listen(0, r));
  cfg = { url: `http://localhost:${(server.address() as AddressInfo).port}`, key: 'anon' };
});
afterAll(() => { server.close(); });
beforeEach(async () => { await reset(); });

async function account(email = 'a@x.vn', pw = 'matkhau123') {
  const auth = new CloudAuth(cfg);
  await auth.signUp(email, pw, 'MA-MOI');
  await auth.verify('signup', email, await otp(email));
  return auth;
}

describe('đăng ký / đăng nhập', () => {
  it('mã mời sai bị chặn, không gửi mã', async () => {
    const auth = new CloudAuth(cfg);
    await expect(auth.signUp('a@x.vn', 'matkhau123', 'SAI')).rejects.toMatchObject({ code: 'invite', message: 'Mã mời không đúng.' });
    expect(await (await fetch(`${cfg.url}/__admin/sent`)).json()).toEqual([]);
  });

  it('đăng ký → mã 6 số → có phiên; sai mã bị từ chối', async () => {
    const auth = new CloudAuth(cfg);
    await auth.signUp('a@x.vn', 'matkhau123', 'MA-MOI');
    await expect(auth.verify('signup', 'a@x.vn', '000000')).rejects.toMatchObject({ code: 'otp_expired' });
    const s = await auth.verify('signup', 'a@x.vn', await otp('a@x.vn'));
    expect(s.email).toBe('a@x.vn');
    expect(auth.session?.access_token).toBeTruthy();
  });

  it('chưa xác nhận email thì đăng nhập báo email_not_confirmed; sai mật khẩu báo invalid_credentials', async () => {
    const auth = new CloudAuth(cfg);
    await auth.signUp('a@x.vn', 'matkhau123', 'MA-MOI');
    await expect(auth.signIn('a@x.vn', 'matkhau123')).rejects.toMatchObject({ code: 'email_not_confirmed' });
    await auth.verify('signup', 'a@x.vn', await otp('a@x.vn'));
    await expect(new CloudAuth(cfg).signIn('a@x.vn', 'sai-mat-khau')).rejects.toBeInstanceOf(CloudError);
    expect((await new CloudAuth(cfg).signIn('a@x.vn', 'matkhau123')).uid).toBe(auth.session!.uid);
  });

  it('quên mật khẩu: mã qua email → đặt mật khẩu mới → mật khẩu cũ hết dùng', async () => {
    await account();
    const auth = new CloudAuth(cfg);
    await auth.sendReset('a@x.vn');
    await auth.verify('recovery', 'a@x.vn', await otp('a@x.vn'));
    await expect(auth.updatePassword('ngan')).rejects.toMatchObject({ code: 'weak_password' });
    await auth.updatePassword('matkhau-moi-456');
    await expect(new CloudAuth(cfg).signIn('a@x.vn', 'matkhau123')).rejects.toMatchObject({ code: 'invalid_credentials' });
    await new CloudAuth(cfg).signIn('a@x.vn', 'matkhau-moi-456');
  });

  it('token sắp hết hạn được làm mới và báo qua onSession; refresh token bị thu hồi → AuthError', async () => {
    await fetch(`${cfg.url}/__admin/ttl?sec=30`, { method: 'POST' }); // < 60s: mọi lần dùng đều phải làm mới
    const seen: string[] = [];
    const a0 = await account();
    const auth = new CloudAuth(cfg, a0.session, (s) => { if (s) seen.push(s.refresh_token); });
    const t1 = await auth.accessToken();
    expect(t1).not.toBe(a0.session!.access_token);
    expect(seen).toHaveLength(1);
    const stale = new CloudAuth(cfg, a0.session); // refresh_token cũ đã dùng
    await expect(stale.accessToken()).rejects.toBeInstanceOf(AuthError);
  });
});

describe('kho dữ liệu của tài khoản', () => {
  it('SyncEngine ghi/đọc qua CloudBackend; máy thứ hai thấy dữ liệu', async () => {
    const auth = await account();
    const eng = new SyncEngine(new CloudBackend(cfg, auth), new MemoryPersist());
    await eng.init();
    expect(Object.keys(eng.getState().files)).toEqual([]);
    const seed = new MemoryBackend(demoFiles());
    await eng.commitMany(() => Object.fromEntries([...seed.files].map(([p, f]) => [p, f.text])), 'nạp');
    expect(Object.keys(eng.getState().files).length).toBeGreaterThan(5);
    eng.enqueue(ops.txUpsert({ id: 'cloud1', date: '2026-11-30', category: 'Ăn uống', amount: 1234, note: 'qua cloud', created_at: 't', updated_at: 't' }));
    await eng.flush();
    expect(eng.getState().pending).toBe(0);
    const eng2 = new SyncEngine(new CloudBackend(cfg, await new CloudAuth(cfg).signIn('a@x.vn', 'matkhau123').then(() => { const a = new CloudAuth(cfg); return a.signIn('a@x.vn', 'matkhau123').then(() => a); })), new MemoryPersist());
    await eng2.init();
    expect(eng2.getState().files['transactions/2026-11.csv']).toContain('qua cloud');
  });

  it('xung đột phiên bản: máy khác ghi trước → tải lại và áp lại, không mất dòng', async () => {
    const a1 = await account();
    const a2 = new CloudAuth(cfg); await a2.signIn('a@x.vn', 'matkhau123');
    const e1 = new SyncEngine(new CloudBackend(cfg, a1), new MemoryPersist());
    const e2 = new SyncEngine(new CloudBackend(cfg, a2), new MemoryPersist());
    await e1.init(); await e2.init();
    const tx = (id: string) => ({ id, date: '2026-11-30', category: 'Ăn uống', amount: 1, note: id, created_at: 't', updated_at: 't' });
    e1.enqueue(ops.txUpsert(tx('m1'))); await e1.flush();
    e2.enqueue(ops.txUpsert(tx('m2'))); await e2.flush(); // e2 chưa thấy bản của e1 → ConflictError → thử lại
    await e1.refresh();
    const txt = e1.getState().files['transactions/2026-11.csv'];
    expect(txt).toContain('m1'); expect(txt).toContain('m2');
  });

  it('putFile sai version → ConflictError; người khác không đọc được dữ liệu của mình', async () => {
    const a = await account('a@x.vn');
    const be = new CloudBackend(cfg, a);
    const { sha } = await be.putFile('budgets.csv', 'x', undefined, 'm');
    await expect(be.putFile('budgets.csv', 'y', undefined, 'm')).rejects.toBeInstanceOf(ConflictError);
    await expect(be.putFile('budgets.csv', 'y', '99', 'm')).rejects.toBeInstanceOf(ConflictError);
    await be.putFile('budgets.csv', 'y', sha, 'm');
    const b = await account('b@x.vn');
    const snap = await new CloudBackend(cfg, b).fetchAll();
    expect(snap!.files).toEqual({});
    expect((await be.fetchAll())!.files['budgets.csv']).toBe('y');
  });

  it('fetchAll không đổi → null; commitMany xoá được file', async () => {
    const a = await account();
    const be = new CloudBackend(cfg, a);
    await be.commitMany([{ path: 'budgets.csv', text: 'a' }, { path: 'cash.csv', text: 'b' }], 'm');
    const s1 = (await be.fetchAll())!;
    expect(await be.fetchAll(s1)).toBeNull();
    await be.commitMany([{ path: 'cash.csv', text: '', delete: true }], 'm');
    expect(Object.keys((await be.fetchAll(s1))!.files)).toEqual(['budgets.csv']);
  });
});
