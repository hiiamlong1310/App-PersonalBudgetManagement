'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Btn, Field, inputCls } from './ui';
import { useApp } from '@/lib/storage/store';

export function AuthGate({ children }: { children: ReactNode }) {
  const { phase } = useApp();
  if (phase === 'ready') return <>{children}</>;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#404040] text-3xl text-white">₫</div>
        <h1 className="text-2xl font-bold text-black">Sổ tài chính</h1>
        <p className="text-sm text-[#595959]">Dữ liệu lưu trên GitHub của bạn</p>
      </div>
      {phase === 'loading' && <p className="text-center text-[#7f7f7f]">Đang tải…</p>}
      {phase === 'locked' && <Unlock />}
      {phase === 'setup' && <Setup />}
    </main>
  );
}

function Unlock() {
  const { unlock, logout, config } = useApp();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await unlock(pin); } catch (x) { setErr(x instanceof Error ? x.message : 'Lỗi'); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="rounded-xl border border-[#d4d4d4] p-4">
      <Field label="Nhập PIN để mở" hint={config ? `Kho dữ liệu: ${config.owner}/${config.repo}` : undefined}>
        <input className={inputCls} type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
      </Field>
      {err && <p role="alert" className="mb-2 text-sm font-bold text-[#d9534f]">{err}</p>}
      <Btn kind="primary" className="w-full" type="submit" disabled={busy || !pin}>{busy ? 'Đang mở…' : 'Mở'}</Btn>
      <button type="button" className="mt-4 w-full text-center text-sm text-[#7f7f7f] underline" onClick={() => { if (confirm('Xoá token và dữ liệu đã lưu trên thiết bị này?')) void logout(); }}>
        Quên PIN? Xoá token trên thiết bị này
      </button>
    </form>
  );
}

function Setup() {
  const { setup, startDemo } = useApp();
  const [f, setF] = useState({ owner: '', repo: 'finance-data', branch: 'main', token: '', pin: '', apiBase: '' });
  const [adv, setAdv] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await setup(f); } catch (x) { setErr(x instanceof Error ? x.message : 'Lỗi'); setBusy(false); }
  };
  return (
    <>
      <form onSubmit={submit} className="rounded-xl border border-[#d4d4d4] p-4">
        <h2 className="mb-1 text-lg font-bold text-black">Kết nối kho dữ liệu</h2>
        <p className="mb-3 text-sm text-[#595959]">Không có token thì trang không hiển thị dữ liệu nào. Token được mã hoá bằng PIN và chỉ lưu trên thiết bị này.</p>
        <Field label="Tài khoản GitHub (owner)"><input className={inputCls} value={f.owner} onChange={set('owner')} autoCapitalize="none" autoCorrect="off" required /></Field>
        <Field label="Tên repo dữ liệu (private)"><input className={inputCls} value={f.repo} onChange={set('repo')} autoCapitalize="none" autoCorrect="off" required /></Field>
        <Field label="Fine-grained token" hint="Chỉ repo dữ liệu · quyền Contents: Read and write"><input className={inputCls} type="password" value={f.token} onChange={set('token')} autoComplete="off" required /></Field>
        <Field label="PIN mới (≥ 4 ký tự)" hint="Dùng để mở khoá token trên thiết bị này"><input className={inputCls} type="password" inputMode="numeric" autoComplete="new-password" value={f.pin} onChange={set('pin')} required minLength={4} /></Field>
        <button type="button" className="mb-3 text-sm text-[#595959] underline" onClick={() => setAdv(!adv)}>{adv ? 'Ẩn' : 'Nâng cao'}</button>
        {adv && (
          <>
            <Field label="Nhánh"><input className={inputCls} value={f.branch} onChange={set('branch')} /></Field>
            <Field label="API URL (để trống = https://api.github.com)"><input className={inputCls} value={f.apiBase} onChange={set('apiBase')} placeholder="http://localhost:8787" /></Field>
          </>
        )}
        {err && <p role="alert" className="mb-2 text-sm font-bold text-[#d9534f]">{err}</p>}
        <Btn kind="primary" className="w-full" type="submit" disabled={busy}>{busy ? 'Đang kiểm tra…' : 'Kết nối'}</Btn>
      </form>
      <Btn className="mt-3 w-full" onClick={startDemo}>Dùng thử với dữ liệu giả (không lưu GitHub)</Btn>
    </>
  );
}
