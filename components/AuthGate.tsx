'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, FlaskConical, KeyRound, LoaderCircle, Lock, ShieldCheck } from 'lucide-react';
import { Btn, Field, inputCls } from './ui';
import { useApp } from '@/lib/storage/store';
import { t } from '@/lib/i18n';
import { LANG_TAG, LANGS, setLang, useLang, type Lang } from '@/lib/prefs';

export function AuthGate({ children }: { children: ReactNode }) {
  const { phase } = useApp();
  // Vào app (sau khi kết nối/mở khoá) luôn bắt đầu từ đầu trang
  useEffect(() => { if (phase === 'ready') window.scrollTo(0, 0); }, [phase]);
  if (phase === 'ready') return <>{children}</>;
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-[calc(env(safe-area-inset-top)+68px)]">
      <LangSwitch />
      <div className="mb-7 text-center" style={{ animation: 'rise .7s var(--ease-out-quint) both' }}>
        <div className="relative mx-auto mb-4 h-[68px] w-[68px]">
          <div className="absolute inset-0 rounded-[22px] bg-brand-300/50 blur-xl" aria-hidden="true" />
          <div className="relative flex h-full w-full items-center justify-center rounded-[22px] bg-gradient-to-br from-brand-200 via-brand-300 to-brand2-300 font-display text-[34px] font-bold text-brand-900 shadow-[0_14px_30px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.6)] ring-1 ring-inset ring-white/60">₫</div>
        </div>
        <h1 className="font-display text-[28px] font-bold tracking-[-0.02em] text-ink">{t('Sổ tài chính')}</h1>
        <p className="mt-1 text-[14px] text-muted">{t('Dữ liệu lưu trên GitHub của bạn')}</p>
      </div>
      <div style={{ animation: 'rise .7s var(--ease-out-quint) .08s both' }}>
        {phase === 'loading' && (
          <p className="flex items-center justify-center gap-2 text-muted"><LoaderCircle size={18} className="animate-spin" />{t('Đang tải…')}</p>
        )}
        {phase === 'locked' && <Unlock />}
        {phase === 'setup' && <Setup />}
      </div>
    </main>
  );
}

const LANG_NAME: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English', ko: '한국어', zh: '中文' };

/** Đổi ngôn ngữ ngay ở màn hình khoá (trước khi vào app). */
function LangSwitch() {
  const lang = useLang();
  return (
    <div role="radiogroup" aria-label={t('Ngôn ngữ')} className="glass absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] flex rounded-full p-1 text-[12.5px] font-bold">
      {LANGS.map((l) => (
        <button
          key={l} type="button" role="radio" aria-checked={lang === l} lang={LANG_TAG[l]} onClick={() => setLang(l)}
          aria-label={LANG_NAME[l]}
          className={`h-9 min-w-10 rounded-full px-2.5 transition-colors duration-300 ${lang === l ? 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900 shadow-sm' : 'text-muted hover:text-ink'}`}
        >{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

function ErrorLine({ children }: { children: ReactNode }) {
  return <p role="alert" className="fade-in mb-3 rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700 ring-1 ring-red-200">{children}</p>;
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
    <form onSubmit={submit} className="glass-strong rounded-[28px] p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-600/10 text-brand-700"><Lock size={19} /></span>
        <div className="font-display text-[17px] font-bold text-ink">{t('Mở khoá')}</div>
      </div>
      <Field label={t('Nhập PIN để mở')} hint={<>{config && <>{t('Kho dữ liệu: {x}', { x: `${config.owner}/${config.repo}` })}<br /></>}{t('Sau khi mở, quay lại trong vòng 10 phút sẽ không phải nhập PIN.')}</>}>
        <input className={`${inputCls} text-center !text-[22px] tracking-[0.4em]`} type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
      </Field>
      {err && <ErrorLine>{t(err)}</ErrorLine>}
      <Btn kind="primary" className="w-full" type="submit" disabled={busy || !pin}>
        {busy && <LoaderCircle size={17} className="animate-spin" />}{busy ? t('Đang mở…') : t('Mở')}
      </Btn>
      <button type="button" className="mt-4 w-full text-center text-[13px] text-faint underline decoration-slate-300 underline-offset-4 transition hover:text-ink-2" onClick={() => { if (confirm(t('Xoá token và dữ liệu đã lưu trên thiết bị này?'))) void logout(); }}>
        {t('Quên PIN? Xoá token trên thiết bị này')}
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
      <form onSubmit={submit} className="glass-strong rounded-[28px] p-5 sm:p-6">
        <div className="mb-1 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-600/10 text-brand-700"><KeyRound size={19} /></span>
          <h2 className="font-display text-[18px] font-bold text-ink">{t('Kết nối kho dữ liệu')}</h2>
        </div>
        <p className="mb-4 mt-2 flex gap-2 rounded-2xl bg-brand-600/[.07] px-3 py-2.5 text-[13px] leading-relaxed text-brand-950">
          <ShieldCheck size={17} className="mt-0.5 shrink-0 text-brand-700" />
          <span>{t('Không có token thì trang không hiển thị dữ liệu nào. Token được mã hoá bằng PIN và chỉ lưu trên thiết bị này.')}</span>
        </p>
        <Field label={t('Tài khoản GitHub (owner)')}><input className={inputCls} value={f.owner} onChange={set('owner')} autoCapitalize="none" autoCorrect="off" required /></Field>
        <Field label={t('Tên repo dữ liệu (private)')}><input className={inputCls} value={f.repo} onChange={set('repo')} autoCapitalize="none" autoCorrect="off" required /></Field>
        <Field label="Fine-grained token" hint={t('Chỉ repo dữ liệu · quyền Contents: Read and write')}><input className={inputCls} type="password" value={f.token} onChange={set('token')} autoComplete="off" required /></Field>
        <Field label={t('PIN mới (≥ 4 ký tự)')} hint={t('Dùng để mở khoá token trên thiết bị này')}><input className={inputCls} type="password" inputMode="numeric" autoComplete="new-password" value={f.pin} onChange={set('pin')} required minLength={4} /></Field>
        <button type="button" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-muted transition hover:text-ink" onClick={() => setAdv(!adv)} aria-expanded={adv}>
          {adv ? t('Ẩn') : t('Nâng cao')}<ChevronDown size={15} className={`transition-transform duration-300 ${adv ? 'rotate-180' : ''}`} />
        </button>
        {adv && (
          <div className="fade-in">
            <Field label={t('Nhánh')}><input className={inputCls} value={f.branch} onChange={set('branch')} /></Field>
            <Field label={t('API URL (để trống = https://api.github.com)')}><input className={inputCls} value={f.apiBase} onChange={set('apiBase')} placeholder="http://localhost:8787" /></Field>
          </div>
        )}
        {err && <ErrorLine>{t(err)}</ErrorLine>}
        <Btn kind="primary" className="w-full" type="submit" disabled={busy}>
          {busy && <LoaderCircle size={17} className="animate-spin" />}{busy ? t('Đang kiểm tra…') : t('Kết nối')}
        </Btn>
      </form>
      <Btn className="mt-3 !h-auto min-h-11 w-full !whitespace-normal py-2.5 text-center" onClick={startDemo}><FlaskConical size={16} />{t('Dùng thử với dữ liệu giả (không lưu GitHub)')}</Btn>
    </>
  );
}
