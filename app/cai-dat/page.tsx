'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronRight, CloudUpload, Database, Download, FileDown, KeyRound, Lock, LogOut, RefreshCw, Timer, RotateCw, SlidersHorizontal, UserRound } from 'lucide-react';
import { Btn, Card, Field, IconAction, inputCls, KV, PageTitle, Switch } from '@/components/ui';
import { RestoreZip } from '@/components/RestoreZip';
import { CategoryNamesCard } from '@/components/CategoryNamesCard';
import { DataTable } from '@/components/table/DataTable';
import { RowList } from '@/components/table/RowList';
import { fmtDate } from '@/lib/domain/dates';
import { fmt, parseAmount } from '@/lib/format';
import { localeOf, t } from '@/lib/i18n';
import { setVeilOn, setVeilSec, useVeilOn, useVeilSec, VEIL_MAX, VEIL_MIN } from '@/lib/prefs';
import { downloadBlob } from '@/lib/storage/exportZip';
import { isCloud } from '@/lib/storage/persist';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';

/** Đổi mật khẩu của tài khoản đang đăng nhập. */
function ChangePassword() {
  const { cloudSetPassword } = useApp();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setMsg(null);
    if (pw.length < 8) return setMsg({ ok: false, text: t('Mật khẩu cần ít nhất 8 ký tự.') });
    if (pw !== pw2) return setMsg({ ok: false, text: t('Hai mật khẩu chưa giống nhau.') });
    setBusy(true);
    try { await cloudSetPassword(pw); setMsg({ ok: true, text: t('Đã đổi mật khẩu.') }); setPw(''); setPw2(''); setOpen(false); }
    catch (x) { setMsg({ ok: false, text: t(x instanceof Error ? x.message : 'Lỗi') }); }
    setBusy(false);
  };
  return (
    <div className="mt-3" data-change-pw="">
      {!open && <Btn className="w-full" onClick={() => { setOpen(true); setMsg(null); }}><KeyRound size={16} />{t('Đổi mật khẩu')}</Btn>}
      {open && (
        <div className="fade-in">
          <Field label={t('Mật khẩu mới')} hint={t('Ít nhất 8 ký tự')}><input className={inputCls} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label={t('Nhập lại mật khẩu')}><input className={inputCls} type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
          <div className="flex gap-2"><Btn kind="primary" className="flex-1" onClick={() => void save()} disabled={busy}>{t('Lưu mật khẩu')}</Btn><Btn onClick={() => { setOpen(false); setPw(''); setPw2(''); }}>{t('Huỷ')}</Btn></div>
        </div>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`fade-in mt-2 rounded-xl px-3 py-2 text-[13.5px] font-semibold ring-1 ${msg.ok ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-200'}`}>{msg.text}</p>}
    </div>
  );
}

export default function SettingsPage() {
  const { config, demo, sync, data, today, refresh, flushNow, logout, lock, exportFiles, exportZip, patchSettings } = useApp();
  const phone = usePhone();
  const veilSec = useVeilSec();
  const veilOn = useVeilOn();
  const [msg, setMsg] = useState('');
  const cloud = isCloud(config);
  const files = exportFiles();
  const names = Object.keys(files).sort();
  const [opening, setOpening] = useState<string | null>(null);

  const zip = () => {
    downloadBlob(`finance-data-${today}.zip`, exportZip() as BlobPart, 'application/zip');
    setMsg(t('Đã tải finance-data-{d}.zip ({n} file).', { d: today, n: names.length }));
  };
  const one = (p: string) => downloadBlob(p.split('/').pop()!, files[p].startsWith('﻿') || !p.endsWith('.csv') ? files[p] : '﻿' + files[p], p.endsWith('.json') ? 'application/json' : 'text/csv;charset=utf-8');

  const status: Record<string, string> = { idle: 'Đã đồng bộ', syncing: 'Đang đồng bộ…', offline: 'Mất mạng (sẽ tự đẩy khi có mạng)', error: 'Lỗi', 'auth-error': cloud ? 'Phiên đăng nhập hết hạn' : 'Token lỗi / hết hạn' };

  return (
    <>
      <PageTitle title={t('Cài đặt')} />

      <Link
        href="/huong-dan/" data-guide-link=""
        className="glass mb-3 flex items-center gap-3 rounded-[22px] p-3 sm:mb-4 sm:p-3.5 transition duration-200 hover:bg-white/80 active:scale-[.99]"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-lime-100 to-green-200 text-green-800 shadow-[0_6px_14px_-8px_rgba(15,23,42,.4)]"><BookOpen size={22} strokeWidth={2.2} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-display text-[15px] font-semibold text-ink">{t('Hướng dẫn')}</span>
          <span className="block text-[13px] text-muted">{t('Cách dùng ứng dụng, sửa danh mục và quy tắc tính')}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-faint" aria-hidden="true" />
      </Link>

      <Card title={t('Màn hình chờ khi chuyển tab')} icon={Timer} className="mb-3 sm:mb-4" hint={t('Thời gian hiện màn hình chờ mỗi lần đổi tab, kèm một câu trích dẫn về tiền bạc. Mặc định 2 giây; muốn đọc kỹ hơn thì chọn lâu hơn. Lưu riêng trên thiết bị này.')}>
        <div className="mb-3">
          <Switch checked={veilOn} onChange={setVeilOn} label={t('Màn hình chờ khi chuyển tab')} data-veil-switch="">{veilOn ? t('Đang bật') : t('Đang tắt')}</Switch>
        </div>
        {veilOn && (<div className="swap">
        <div role="radiogroup" aria-label={t('Màn hình chờ khi chuyển tab')} data-veil-setting="" className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {Array.from({ length: VEIL_MAX - VEIL_MIN + 1 }, (_, i) => VEIL_MIN + i).map((n) => {
            const on = veilSec === n;
            return (
              <button
                key={n} type="button" role="radio" aria-checked={on} onClick={() => setVeilSec(n)}
                className={`flex h-11 touch-manipulation flex-wrap content-center items-baseline justify-center gap-x-1 rounded-2xl sm:h-14 sm:flex-col sm:flex-nowrap sm:items-center sm:gap-x-0 transition-[box-shadow,transform,background-color] duration-300 active:scale-[.96] ${on ? 'bg-white shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'bg-white/60 ring-1 ring-slate-900/10 hover:bg-white'}`}
              >
                <span className={`font-display text-[18px] font-bold leading-none sm:text-[20px] ${on ? 'text-brand-800' : 'text-ink-2'}`}>{n}</span>
                <span className="text-[11.5px] font-medium leading-none text-faint sm:mt-1">{t('giây')}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12.5px] text-faint">{veilSec === 2 ? t('Đang dùng mặc định: 2 giây.') : t('Đang chọn {n} giây (mặc định 2 giây).', { n: veilSec })}</p>
        </div>)}
      </Card>

      <CategoryNamesCard />

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Card
          title={cloud ? t('Tài khoản') : t('Kết nối GitHub')} icon={cloud ? UserRound : KeyRound}
          right={
            <div className="flex gap-2">
              {!demo && <IconAction label={t('Khoá ngay')} onClick={() => void lock()}><Lock size={19} aria-hidden="true" /></IconAction>}
              <IconAction label={cloud ? t('Đăng xuất') : t('Đăng xuất / xoá token')} kind="danger" onClick={() => { if (confirm(cloud ? t('Đăng xuất khỏi thiết bị này? Thao tác chưa đồng bộ sẽ mất.') : t('Đăng xuất và xoá token + bản lưu tạm trên thiết bị này?\nDữ liệu trên GitHub không bị xoá. Thao tác chưa đồng bộ sẽ mất.'))) void logout(); }}>
                <LogOut size={19} aria-hidden="true" />
              </IconAction>
            </div>
          }
          hint={<>{!demo && <p className="mb-2">{t('Mở lại app trong vòng 10 phút kể từ lần dùng gần nhất thì không cần nhập PIN. Muốn khoá ngay (ví dụ khi đưa máy cho người khác), bấm Khoá ngay.')}</p>}<p>{cloud ? t('Mất điện thoại: đổi mật khẩu ở đây để các thiết bị khác phải đăng nhập lại.') : t('Mất điện thoại: thu hồi token đó ngay trong GitHub → Settings → Developer settings → Fine-grained tokens.')}</p></>}
        >
          {demo ? <p className="text-[14px]">{t('Đang ở chế độ dùng thử với dữ liệu giả (không lưu vào GitHub).')}</p> : isCloud(config) ? (
            <>
              <dl className="space-y-0.5 text-[13.5px]">
                <KV k="Email" v={<span className="break-all">{config.email}</span>} />
                <KV k={t('Đăng nhập')} v={t('đã mã hoá bằng PIN trên thiết bị này')} />
              </dl>
              <ChangePassword />
            </>
          ) : config && !isCloud(config) ? (
            <dl className="space-y-0.5 text-[13.5px]">
              <KV k={t('Repo dữ liệu')} v={<span className="break-all">{config?.owner}/{config?.repo}</span>} />
              <KV k={t('Nhánh')} v={config?.branch} />
              <KV k="Token" v={t('đã mã hoá bằng PIN trên thiết bị này')} />
            </dl>
          ) : null}
        </Card>

        <Card
          title={t('Đồng bộ')} icon={RefreshCw}
          right={
            <div className="flex gap-2">
              <IconAction label={cloud ? t('Làm mới') : t('Làm mới từ GitHub')} onClick={() => void refresh()}><RotateCw size={19} aria-hidden="true" /></IconAction>
              <IconAction label={t('Đẩy ngay')} onClick={() => void flushNow()} disabled={!sync.pending}><CloudUpload size={19} aria-hidden="true" /></IconAction>
            </div>
          }
        >
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k={t('Trạng thái')} v={t(status[sync.status])} />
            <KV k={t('Thao tác chưa gửi')} v={<span className={sync.pending ? 'text-amber-700' : ''}>{sync.pending}</span>} />
            <KV k={t('Lần đồng bộ cuối')} v={sync.lastSync ? new Date(sync.lastSync).toLocaleString(localeOf()) : '—'} />
          </dl>
          {sync.error && <p role="alert" className="fade-in mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700 ring-1 ring-red-200">{t(sync.error)}</p>}
        </Card>

        <Card title={t('Số liệu gốc')} icon={SlidersHorizontal}>
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k={t('Kỳ đầu tiên')} v={data.settings.first_period} />
            <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 sm:py-1.5">
              <dt className="min-w-0 text-muted">{t('Số dư đầu kỳ đầu tiên')}</dt>
              <dd>
                <input
                  inputMode="numeric"
                  className="input-cell w-[7.5rem] rounded-xl border border-amber-300/60 px-2.5 py-2 text-right text-[15px] sm:w-40 sm:px-3 font-semibold tabular outline-none transition focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15"
                  value={opening ?? fmt(data.settings.opening_balance, '0')}
                  onFocus={(e) => { setOpening(String(data.settings.opening_balance)); e.currentTarget.select(); }}
                  onChange={(e) => setOpening(e.target.value)}
                  onBlur={() => { if (opening !== null) { const n = parseAmount(opening); if (Number.isFinite(n) && n !== data.settings.opening_balance) patchSettings({ opening_balance: n }); setOpening(null); } }}
                  aria-label={t('Số dư đầu kỳ đầu tiên')}
                />
              </dd>
            </div>
            <KV k={t('Ngày nhận lương (đầu kỳ)')} v={data.settings.pay_day} />
            <KV k={t('Hôm nay')} v={fmtDate(today)} />
          </dl>
        </Card>

        <Card
          title={t('Xuất dữ liệu / backup')} icon={Database}
          hint={cloud ? t('Dữ liệu nằm trên tài khoản của bạn. Nên thỉnh thoảng tải file .zip về máy để có bản sao lưu riêng. CSV mở được bằng Excel (UTF-8 có BOM).') : t('Repo {r} trên GitHub là bản backup đầy đủ (mỗi lần lưu là một commit, có lịch sử). Có thể dùng “Download ZIP” trên GitHub hoặc git clone. CSV mở được bằng Excel (UTF-8 có BOM).', { r: config && !isCloud(config) ? config.repo : 'finance-data' })}
          right={<IconAction label={t('Tải toàn bộ (.zip)')} kind="primary" onClick={zip}><Download size={19} aria-hidden="true" /></IconAction>}
        >
          {msg && <p className="fade-in mt-1 rounded-xl bg-emerald-50 px-3 py-2 text-[13.5px] font-medium text-emerald-800 ring-1 ring-emerald-200">{msg}</p>}
          {!demo && <div className="mt-3"><div className="mb-1.5 text-[13px] font-semibold text-ink-2">{t('Khôi phục từ bản sao lưu')}</div><RestoreZip replace onDone={() => setMsg(t('Đã khôi phục dữ liệu từ bản sao lưu.'))} /></div>}
        </Card>
      </div>

      <Card title={t('Tải từng file ({n})', { n: names.length })} icon={FileDown} className="mt-3 sm:mt-4">
        {phone ? (
          <RowList
            flat interactiveValue rows={names} rowKey={(n) => n}
            title={(n) => <code className="break-all text-[12.5px] font-medium text-ink-2">{n}</code>}
            sub={(n) => `${fmt(new TextEncoder().encode(files[n]).length)} B`}
            value={(n) => <IconAction label={`${t('Tải')} ${n}`} onClick={() => one(n)}><Download size={18} aria-hidden="true" /></IconAction>}
          />
        ) : (
        <DataTable
          rows={names} rowKey={(n) => n} maxHeight="50vh"
          cols={[
            { key: 'n', header: t('File'), sticky: true, render: (n) => <code className="text-[13px] text-ink-2">{n}</code> },
            { key: 's', header: t('Kích thước'), num: true, render: (n) => <span className="text-muted">{fmt(new TextEncoder().encode(files[n]).length)} B</span> },
            { key: 'd', header: '', render: (n) => <IconAction label={`${t('Tải')} ${n}`} onClick={() => one(n)}><Download size={18} aria-hidden="true" /></IconAction> },
          ]}
        />
        )}
      </Card>
    </>
  );
}
