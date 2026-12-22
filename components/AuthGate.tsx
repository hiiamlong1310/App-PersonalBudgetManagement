'use client';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, BookPlus, ChevronDown, Eye, EyeOff, Fingerprint, FlaskConical, KeyRound, LoaderCircle, Lock, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
import { Btn, Field, inputCls } from './ui';
import { RestoreZip } from './RestoreZip';
import { CloudError } from '@/lib/storage/cloud';
import { bioAbort, BioCancelled, bioEnabled } from '@/lib/storage/biometric';
import { isCloud } from '@/lib/storage/persist';
import { parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { t } from '@/lib/i18n';
import { LANG_TAG, LANGS, setLang, useLang, type Lang } from '@/lib/prefs';

export function AuthGate({ children }: { children: ReactNode }) {
  const { phase, cloudAvailable, needsOnboard } = useApp();
  // Vào app (sau khi kết nối/mở khoá) luôn bắt đầu từ đầu trang
  useEffect(() => { if (phase === 'ready') window.scrollTo(0, 0); }, [phase, needsOnboard]);
  if (phase === 'ready' && !needsOnboard) return <>{children}</>;
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-[calc(env(safe-area-inset-top)+68px)]">
      <LangSwitch />
      <div className="mb-7 text-center" style={{ animation: 'rise .7s var(--ease-out-quint) both' }}>
        <div className="relative mx-auto mb-4 h-[68px] w-[68px]">
          <div className="absolute inset-0 rounded-[22px] bg-brand-300/50 blur-xl" aria-hidden="true" />
          <div className="relative flex h-full w-full items-center justify-center rounded-[22px] bg-gradient-to-br from-brand-200 via-brand-300 to-brand2-300 font-display text-[34px] font-bold text-brand-900 shadow-[0_14px_30px_-12px_var(--glow),inset_0_1px_0_rgba(255,255,255,.6)] ring-1 ring-inset ring-white/60">₫</div>
        </div>
        <h1 className="font-display text-[28px] font-bold tracking-[-0.02em] text-ink">{t('Sổ tài chính')}</h1>
        <p className="mt-1 text-[14px] text-muted">{cloudAvailable ? t('Sổ thu chi riêng của bạn') : t('Dữ liệu lưu trên GitHub của bạn')}</p>
      </div>
      <div style={{ animation: 'rise .7s var(--ease-out-quint) .08s both' }}>
        {phase === 'loading' && (
          <p className="flex items-center justify-center gap-2 text-muted"><LoaderCircle size={18} className="animate-spin" />{t('Đang tải…')}</p>
        )}
        {phase === 'locked' && <Unlock />}
        {phase === 'setup' && (cloudAvailable ? <AccountFlow /> : <Setup />)}
        {phase === 'ready' && needsOnboard && <Onboard />}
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
  const { unlock, unlockBio, logout, config } = useApp();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState<boolean | null>(null); // null = đang kiểm tra
  const [showPin, setShowPin] = useState(false);
  const [bioBusy, setBioBusy] = useState(false); // tách riêng để lúc chờ vân tay vẫn nhập PIN được
  // Sinh trắc học thất bại / bị huỷ → mới hiện ô nhập PIN
  const bioSeq = useRef(0);
  const tryBio = async () => {
    const n = ++bioSeq.current;
    setBioBusy(true); setErr('');
    try { await unlockBio(); } catch (x) { if (n !== bioSeq.current) return; /* đã bấm lại: lần sau lo */ if (!(x instanceof BioCancelled)) setErr(x instanceof Error ? x.message : 'Lỗi'); setShowPin(true); setBioBusy(false); }
  };
  // Đã bật sinh trắc học: tự hỏi ngay khi mở màn hình khoá (huỷ thì nhập PIN như cũ)
  const salt = config?.salt;
  useEffect(() => {
    if (!salt) { setBio(false); return; }
    let alive = true;
    (async () => {
      const on = await bioEnabled(salt); // đã bật được nghĩa là máy hỗ trợ
      if (!alive) return;
      setBio(on);
      if (on) void tryBio();
    })();
    return () => { alive = false; bioAbort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salt]);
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
      {bio && (
        <>
          <Btn kind="primary" className="mb-3 w-full" type="button" onClick={() => void tryBio()} data-bio-unlock="">
            {bioBusy ? <LoaderCircle size={18} className="animate-spin" /> : <Fingerprint size={18} />}{t('Mở bằng vân tay / khuôn mặt')}
          </Btn>
          {!showPin && <button type="button" className="mb-1 w-full py-1 text-center text-[13px] text-faint underline decoration-slate-300 underline-offset-4 transition hover:text-ink-2" onClick={() => setShowPin(true)} data-bio-usepin="">{t('hoặc nhập PIN')}</button>}
        </>
      )}
      {bio !== null && (bio === false || showPin) && (<>
      <Field label={t('Nhập PIN để mở')} hint={<>{config && <>{isCloud(config) ? t('Tài khoản: {x}', { x: config.email }) : t('Kho dữ liệu: {x}', { x: `${config.owner}/${config.repo}` })}<br /></>}{t('Sau khi mở, quay lại trong vòng 10 phút sẽ không phải nhập PIN.')}</>}>
        <input className={`${inputCls} text-center !text-[22px] tracking-[0.4em]`} type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
      </Field>
      {err && <ErrorLine>{t(err)}</ErrorLine>}
      <Btn kind="primary" className="w-full" type="submit" disabled={busy || !pin}>
        {busy && <LoaderCircle size={17} className="animate-spin" />}{busy ? t('Đang mở…') : t('Mở')}
      </Btn>
      </>)}
      {err && !showPin && bio && <ErrorLine>{t(err)}</ErrorLine>}
      <button type="button" className="mt-4 w-full text-center text-[13px] text-faint underline decoration-slate-300 underline-offset-4 transition hover:text-ink-2" onClick={() => { if (confirm(isCloud(config) ? t('Đăng xuất khỏi thiết bị này? Thao tác chưa đồng bộ sẽ mất.') : t('Xoá token và dữ liệu đã lưu trên thiết bị này?'))) void logout(); }}>
        {isCloud(config) ? t('Quên PIN? Đăng nhập lại bằng mật khẩu') : t('Quên PIN? Xoá token trên thiết bị này')}
      </button>
    </form>
  );
}

/** Kết nối repo GitHub bằng token (chế độ cũ / nâng cao). */
export function Setup({ demo = true }: { demo?: boolean }) {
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
      {demo && <Btn className="mt-3 !h-auto min-h-11 w-full !whitespace-normal py-2.5 text-center" onClick={startDemo}><FlaskConical size={16} />{t('Dùng thử với dữ liệu giả (không lưu GitHub)')}</Btn>}
    </>
  );
}

// ── Tài khoản email + mật khẩu ────────────────────────────────────────────────

const errMsg = (x: unknown) => (x instanceof Error ? x.message : 'Lỗi');

function Panel({ icon: Icon, title, children, back }: { icon: typeof KeyRound; title: string; children: ReactNode; back?: () => void }) {
  return (
    <div className="glass-strong rounded-[28px] p-5 sm:p-6">
      <div className="mb-3 flex items-center gap-3">
        {back && (
          <button type="button" onClick={back} aria-label={t('Quay lại')} title={t('Quay lại')} className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90">
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-600/10 text-brand-700"><Icon size={19} /></span>
        <h2 className="min-w-0 font-display text-[18px] font-bold leading-tight text-ink">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Pw({ label, value, onChange, autoComplete, hint, name }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: ReactNode; name?: string }) {
  const [show, setShow] = useState(false);
  const id = useId();
  // nút hiện/ẩn nằm NGOÀI <label> để không lẫn vào tên của ô nhập
  return (
    <div className="mb-3 sm:mb-4">
      <label htmlFor={id} className="mb-1 block text-[12.5px] font-semibold text-ink-2 sm:mb-1.5 sm:text-[13px]">{label}</label>
      <div className="relative">
        <input id={id} className={`${inputCls} !pr-12`} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')} aria-pressed={show} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-faint transition hover:text-ink">
          {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {hint && <span className="mt-1.5 block text-[12.5px] text-faint">{hint}</span>}
    </div>
  );
}

const EmailField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label="Email"><input className={inputCls} type="email" name="email" inputMode="email" autoComplete="email" value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></Field>
);

function Submit({ busy, children, busyText }: { busy: boolean; children: ReactNode; busyText?: string }) {
  return (
    <Btn kind="primary" className="w-full" type="submit" disabled={busy}>
      {busy && <LoaderCircle size={17} className="animate-spin" />}{busy && busyText ? busyText : children}
    </Btn>
  );
}

type Step = { s: 'main' } | { s: 'code'; kind: 'signup' | 'recovery'; email: string } | { s: 'forgot' } | { s: 'newpw' } | { s: 'pin' };

/** Đăng nhập / tạo tài khoản / nhập mã / quên mật khẩu / đặt PIN. Mã 6 số do Supabase gửi qua email. */
function AccountFlow() {
  const { cloudSignUp, cloudSignIn, cloudVerify, cloudResend, cloudSendReset, cloudSetPassword, cloudSetPin } = useApp();
  const [step, setStep] = useState<Step>({ s: 'main' });
  const [tab, setTab] = useState<'in' | 'up'>('in');
  const [f, setF] = useState({ email: '', pw: '', pw2: '', invite: '', code: '', pin: '', pin2: '' });
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [gh, setGh] = useState(false);
  const [cool, setCool] = useState(0);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  useEffect(() => {
    if (cool <= 0) return;
    const id = setTimeout(() => setCool(cool - 1), 1000);
    return () => clearTimeout(id);
  }, [cool]);

  const go = (s: Step, n = '') => { setStep(s); setErr(''); setNote(n); };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('');
    try { await fn(); } catch (x) { setErr(errMsg(x)); }
    setBusy(false);
  };
  const email = f.email.trim();

  const signIn = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    try { await cloudSignIn(email, f.pw); go({ s: 'pin' }); }
    catch (x) {
      if (x instanceof CloudError && x.code === 'email_not_confirmed') {
        try { await cloudResend(email); setCool(60); } catch { /* người dùng bấm Gửi lại sau */ }
        go({ s: 'code', kind: 'signup', email }, t('Email này chưa được xác nhận. Đã gửi mã mới tới email của bạn.'));
      } else throw x;
    }
  }); };
  const signUp = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    if (f.pw.length < 8) throw new Error('Mật khẩu cần ít nhất 8 ký tự.');
    if (f.pw !== f.pw2) throw new Error('Hai mật khẩu chưa giống nhau.');
    await cloudSignUp(email, f.pw, f.invite.trim());
    setCool(60);
    go({ s: 'code', kind: 'signup', email });
  }); };
  const verify = (e: FormEvent, kind: 'signup' | 'recovery', to: string) => { e.preventDefault(); void run(async () => {
    await cloudVerify(kind, to, f.code);
    setF((o) => ({ ...o, code: '', pw: kind === 'signup' ? o.pw : '', pw2: '' }));
    go(kind === 'signup' ? { s: 'pin' } : { s: 'newpw' });
  }); };
  const resend = (kind: 'signup' | 'recovery', to: string) => void run(async () => {
    if (kind === 'signup') await cloudResend(to); else await cloudSendReset(to);
    setCool(60); setNote(t('Đã gửi lại mã. Kiểm tra cả thư rác.'));
  });
  const forgot = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    await cloudSendReset(email); setCool(60);
    go({ s: 'code', kind: 'recovery', email });
  }); };
  const newPw = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    if (f.pw.length < 8) throw new Error('Mật khẩu cần ít nhất 8 ký tự.');
    if (f.pw !== f.pw2) throw new Error('Hai mật khẩu chưa giống nhau.');
    await cloudSetPassword(f.pw);
    go({ s: 'pin' });
  }); };
  const pin = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    if (f.pin.length < 4) throw new Error('PIN tối thiểu 4 ký tự');
    if (f.pin !== f.pin2) throw new Error('Hai mã PIN chưa giống nhau.');
    await cloudSetPin(f.pin);
  }); };

  const alerts = <>{note && <p className="fade-in mb-3 rounded-xl bg-brand-600/[.08] px-3 py-2 text-[13.5px] font-medium text-brand-950">{note}</p>}{err && <ErrorLine>{t(err)}</ErrorLine>}</>;

  let body: ReactNode;
  if (step.s === 'code') {
    const { kind, email: to } = step;
    body = (
      <Panel icon={MailCheck} title={t('Nhập mã từ email')} back={() => go({ s: 'main' })}>
        <form onSubmit={(e) => verify(e, kind, to)}>
          <p className="mb-3 text-[13.5px] text-muted">{t('Mã gồm 6 số đã gửi tới {x}. Mã có hiệu lực trong ít phút.', { x: to })}</p>
          <Field label={t('Mã xác nhận')} hint={t('Không thấy mã? Xem thư rác. Nếu email này đã có tài khoản, hãy quay lại và đăng nhập.')}>
            <input className={`${inputCls} text-center !text-[22px] tracking-[0.4em]`} name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={8} value={f.code} onChange={(e) => set('code')(e.target.value.replace(/\D/g, ''))} required />
          </Field>
          {alerts}
          <Submit busy={busy} busyText={t('Đang kiểm tra…')}>{t('Xác nhận')}</Submit>
          <button type="button" disabled={busy || cool > 0} onClick={() => resend(kind, to)} className="mt-3 w-full text-center text-[13.5px] font-semibold text-brand-800 underline decoration-brand-300 underline-offset-4 transition disabled:no-underline disabled:opacity-50">
            {cool > 0 ? t('Gửi lại mã sau {n}s', { n: cool }) : t('Gửi lại mã')}
          </button>
        </form>
      </Panel>
    );
  } else if (step.s === 'forgot') {
    body = (
      <Panel icon={KeyRound} title={t('Quên mật khẩu')} back={() => go({ s: 'main' })}>
        <form onSubmit={forgot}>
          <p className="mb-3 text-[13.5px] text-muted">{t('Nhập email đã đăng ký. Chúng tôi sẽ gửi mã 6 số để bạn đặt mật khẩu mới.')}</p>
          <EmailField value={f.email} onChange={set('email')} />
          {alerts}
          <Submit busy={busy} busyText={t('Đang gửi…')}>{t('Gửi mã')}</Submit>
        </form>
      </Panel>
    );
  } else if (step.s === 'newpw') {
    body = (
      <Panel icon={KeyRound} title={t('Đặt mật khẩu mới')}>
        <form onSubmit={newPw}>
          <Pw label={t('Mật khẩu mới')} value={f.pw} onChange={set('pw')} autoComplete="new-password" hint={t('Ít nhất 8 ký tự')} />
          <Pw label={t('Nhập lại mật khẩu')} value={f.pw2} onChange={set('pw2')} autoComplete="new-password" />
          {alerts}
          <Submit busy={busy} busyText={t('Đang lưu…')}>{t('Lưu mật khẩu')}</Submit>
        </form>
      </Panel>
    );
  } else if (step.s === 'pin') {
    body = (
      <Panel icon={Lock} title={t('Đặt PIN cho thiết bị này')}>
        <form onSubmit={pin}>
          <p className="mb-3 text-[13.5px] text-muted">{t('PIN giúp mở nhanh app trên thiết bị này. Quay lại trong vòng 10 phút sẽ không phải nhập PIN. Quên PIN thì đăng nhập lại bằng mật khẩu.')}</p>
          <Field label={t('PIN mới (≥ 4 ký tự)')}><input className={`${inputCls} text-center !text-[22px] tracking-[0.4em]`} name="pin" type="password" inputMode="numeric" autoComplete="new-password" autoFocus value={f.pin} onChange={(e) => set('pin')(e.target.value)} required minLength={4} /></Field>
          <Field label={t('Nhập lại PIN')}><input className={`${inputCls} text-center !text-[22px] tracking-[0.4em]`} name="pin2" type="password" inputMode="numeric" autoComplete="new-password" value={f.pin2} onChange={(e) => set('pin2')(e.target.value)} required minLength={4} /></Field>
          {alerts}
          <Submit busy={busy} busyText={t('Đang vào…')}>{t('Vào app')}</Submit>
        </form>
      </Panel>
    );
  } else {
    body = (
      <div className="glass-strong rounded-[28px] p-5 sm:p-6">
        <div role="tablist" aria-label={t('Tài khoản')} className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-slate-900/[.05] p-1 text-[14px] font-bold">
          {([['in', t('Đăng nhập')], ['up', t('Tạo tài khoản')]] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErr(''); setNote(''); }}
              className={`h-10 rounded-xl transition-[background-color,box-shadow,color] duration-300 ${tab === k ? 'bg-white text-brand-900 shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        {tab === 'in' ? (
          <form onSubmit={signIn} key="in">
            <EmailField value={f.email} onChange={set('email')} />
            <Pw label={t('Mật khẩu')} value={f.pw} onChange={set('pw')} autoComplete="current-password" />
            {alerts}
            <Submit busy={busy} busyText={t('Đang đăng nhập…')}>{t('Đăng nhập')}</Submit>
            <button type="button" onClick={() => go({ s: 'forgot' })} className="mt-4 w-full text-center text-[13.5px] font-semibold text-brand-800 underline decoration-brand-300 underline-offset-4 transition hover:text-brand-900">{t('Quên mật khẩu?')}</button>
          </form>
        ) : (
          <form onSubmit={signUp} key="up">
            <EmailField value={f.email} onChange={set('email')} />
            <Pw label={t('Mật khẩu')} value={f.pw} onChange={set('pw')} autoComplete="new-password" hint={t('Ít nhất 8 ký tự')} />
            <Pw label={t('Nhập lại mật khẩu')} value={f.pw2} onChange={set('pw2')} autoComplete="new-password" />
            <Field label={t('Mã mời')} hint={t('Nhận từ người chia sẻ app cho bạn')}><input className={inputCls} name="invite" value={f.invite} onChange={(e) => set('invite')(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></Field>
            <p className="mb-3 flex gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
              <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('Riêng tư: người khác không xem được số liệu của bạn, nhưng người quản trị hệ thống về kỹ thuật có thể xem. Tên và số tiền không được mã hoá đầu-cuối.')}</span>
            </p>
            {alerts}
            <Submit busy={busy} busyText={t('Đang tạo…')}>{t('Tạo tài khoản')}</Submit>
          </form>
        )}
      </div>
    );
  }

  return (
    <>
      {body}
      {step.s === 'main' && (
        <>
          <button type="button" className="mt-3 inline-flex w-full items-center justify-center gap-1 text-[13px] font-semibold text-faint transition hover:text-ink" onClick={() => setGh(!gh)} aria-expanded={gh}>
            {t('Kết nối bằng GitHub (nâng cao)')}<ChevronDown size={15} className={`transition-transform duration-300 ${gh ? 'rotate-180' : ''}`} />
          </button>
          {gh && <div className="fade-in mt-3"><Setup demo={false} /></div>}
        </>
      )}
    </>
  );
}

/** Tài khoản mới chưa có dữ liệu: tạo sổ trống hoặc khôi phục từ bản sao lưu. */
function Onboard() {
  const { startFresh, logout, config } = useApp();
  const [opening, setOpening] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fresh = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await startFresh(opening.trim() ? parseAmount(opening) : 0); } catch (x) { setErr(errMsg(x)); setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <Panel icon={BookPlus} title={t('Bắt đầu sổ mới')}>
        <form onSubmit={fresh}>
          {isCloud(config) && <p className="mb-3 text-[13.5px] text-muted">{t('Đã đăng nhập: {x}', { x: config.email })}</p>}
          <Field label={t('Số dư hiện có (không bắt buộc)')} hint={t('Tổng tiền bạn đang có. Sửa lại được trong Ngân sách.')}>
            <input className={inputCls} name="opening" inputMode="numeric" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
          </Field>
          {err && <ErrorLine>{t(err)}</ErrorLine>}
          <Submit busy={busy} busyText={t('Đang tạo…')}>{t('Tạo sổ mới')}</Submit>
        </form>
      </Panel>
      <Panel icon={UserRound} title={t('Đã có dữ liệu cũ?')}>
        <p className="mb-3 text-[13.5px] text-muted">{t('Khôi phục từ file .zip tải ở Cài đặt → Tải toàn bộ của app cũ.')}</p>
        <RestoreZip />
      </Panel>
      <button type="button" className="w-full text-center text-[13px] text-faint underline decoration-slate-300 underline-offset-4 transition hover:text-ink-2" onClick={() => { if (confirm(t('Đăng xuất khỏi thiết bị này? Thao tác chưa đồng bộ sẽ mất.'))) void logout(); }}>
        {t('Đăng xuất')}
      </button>
    </div>
  );
}
