'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, ChevronRight, CloudUpload, Database, Download, FileDown, KeyRound, Languages, Lock, LogOut, Palette, RefreshCw, Timer, RotateCw, SlidersHorizontal } from 'lucide-react';
import { Card, IconAction, KV, PageTitle } from '@/components/ui';
import { DataTable } from '@/components/table/DataTable';
import { RowList } from '@/components/table/RowList';
import { fmtDate } from '@/lib/domain/dates';
import { fmt, parseAmount } from '@/lib/format';
import { currentLang, t } from '@/lib/i18n';
import { setLang, setTheme, setVeilSec, useLang, useTheme, useVeilSec, VEIL_MAX, VEIL_MIN, type Lang, type Theme } from '@/lib/prefs';
import { downloadBlob } from '@/lib/storage/exportZip';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';

/** Ô xem trước theme: màu cố định của từng theme (không phụ thuộc theme đang bật). */
const THEME_OPTS: { id: Theme; name: string; desc: string; sw: [string, string, string]; bg: string }[] = [
  { id: 'light', name: 'Light', desc: 'Sáng, bạc hà pastel (mặc định)', sw: ['#b3eee0', '#86dfcc', '#b0e6f2'], bg: 'linear-gradient(135deg,#f7fafa,#e6f6f1 55%,#e8f4fa)' },
  { id: 'purple', name: 'Purple', desc: 'Oải hương pastel', sw: ['#e0d5fd', '#cbb8fb', '#f6d2ee'], bg: 'linear-gradient(135deg,#faf7fe,#efe7fd 55%,#fbe9f5)' },
];
const LANG_OPTS: { id: Lang; name: string; flag: string }[] = [
  { id: 'vi', name: 'Tiếng Việt', flag: 'VI' },
  { id: 'en', name: 'English', flag: 'EN' },
];

export default function SettingsPage() {
  const { config, demo, sync, data, today, refresh, flushNow, logout, lock, exportFiles, exportZip, patchSettings } = useApp();
  const theme = useTheme();
  const phone = usePhone();
  const lang = useLang();
  const veilSec = useVeilSec();
  const [msg, setMsg] = useState('');
  const files = exportFiles();
  const names = Object.keys(files).sort();
  const [opening, setOpening] = useState<string | null>(null);

  const zip = () => {
    downloadBlob(`finance-data-${today}.zip`, exportZip() as BlobPart, 'application/zip');
    setMsg(t('Đã tải finance-data-{d}.zip ({n} file).', { d: today, n: names.length }));
  };
  const one = (p: string) => downloadBlob(p.split('/').pop()!, files[p].startsWith('﻿') || !p.endsWith('.csv') ? files[p] : '﻿' + files[p], p.endsWith('.json') ? 'application/json' : 'text/csv;charset=utf-8');

  const status: Record<string, string> = { idle: 'Đã đồng bộ', syncing: 'Đang đồng bộ…', offline: 'Mất mạng (sẽ tự đẩy khi có mạng)', error: 'Lỗi', 'auth-error': 'Token lỗi / hết hạn' };

  return (
    <>
      <PageTitle title={t('Cài đặt')} />

      <Link
        href="/huong-dan/" data-guide-link=""
        className="glass mb-4 flex items-center gap-3 rounded-[22px] p-3.5 transition duration-200 hover:bg-white/80 active:scale-[.99]"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-lime-100 to-green-200 text-green-800 shadow-[0_6px_14px_-8px_rgba(15,23,42,.4)]"><BookOpen size={22} strokeWidth={2.2} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-display text-[15px] font-semibold text-ink">{t('Hướng dẫn')}</span>
          <span className="block text-[13px] text-muted">{t('Cách dùng ứng dụng, sửa danh mục và quy tắc tính')}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-faint" aria-hidden="true" />
      </Link>

      <Card title={t('Giao diện & ngôn ngữ')} icon={Palette} className="mb-4" hint={t('Lưu riêng trên thiết bị này. Mở lại app vẫn giữ lựa chọn.')}>
        <div className="grid gap-5 md:grid-cols-2">
          <fieldset>
            <legend className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Palette size={15} />{t('Theme')}</legend>
            <div role="radiogroup" aria-label={t('Theme')} className="grid grid-cols-2 gap-2.5">
              {THEME_OPTS.map((o) => {
                const on = theme === o.id;
                return (
                  <button
                    key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setTheme(o.id)}
                    className={`relative overflow-hidden rounded-2xl p-3 text-left transition-[box-shadow,transform] duration-300 active:scale-[.97] ${on ? 'shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'ring-1 ring-slate-900/10 hover:ring-slate-900/20'}`}
                    style={{ background: o.bg }}
                  >
                    <span className="flex gap-1.5" aria-hidden="true">
                      {o.sw.map((c) => <span key={c} className="h-7 w-7 rounded-full ring-2 ring-white" style={{ background: c }} />)}
                    </span>
                    <span className="mt-2.5 block font-display text-[15px] font-bold text-slate-800">{o.name}</span>
                    <span className="block text-[12px] leading-snug text-slate-600">{t(o.desc)}</span>
                    {on && <span className="pop absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-700 shadow" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Languages size={15} />{t('Ngôn ngữ')}</legend>
            <div role="radiogroup" aria-label={t('Ngôn ngữ')} className="grid grid-cols-2 gap-2.5">
              {LANG_OPTS.map((o) => {
                const on = lang === o.id;
                return (
                  <button
                    key={o.id} type="button" role="radio" aria-checked={on} lang={o.id} onClick={() => setLang(o.id)}
                    className={`relative flex items-center gap-3 rounded-2xl bg-white/70 p-3 text-left transition-[box-shadow,transform,background-color] duration-300 active:scale-[.97] ${on ? 'bg-white shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'ring-1 ring-slate-900/10 hover:bg-white'}`}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-[13px] font-bold ${on ? 'bg-gradient-to-br from-brand-200 to-brand2-200 text-brand-900' : 'bg-slate-900/[.05] text-muted'}`}>{o.flag}</span>
                    <span className="min-w-0">
                      <span className="block font-display text-[15px] font-bold text-ink">{o.name}</span>
                      <span className="block text-[12px] text-faint">{o.id === 'en' ? 'English interface' : t('Mặc định')}</span>
                    </span>
                    {on && <span className="pop absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-300 text-brand-950 ring-2 ring-white" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </Card>

      <Card title={t('Màn hình chờ khi chuyển tab')} icon={Timer} className="mb-4" hint={t('Thời gian hiện màn hình chờ mỗi lần đổi tab. Mặc định 2 giây. Lưu riêng trên thiết bị này.')}>
        <div role="radiogroup" aria-label={t('Màn hình chờ khi chuyển tab')} data-veil-setting="" className="grid grid-cols-5 gap-2">
          {Array.from({ length: VEIL_MAX - VEIL_MIN + 1 }, (_, i) => VEIL_MIN + i).map((n) => {
            const on = veilSec === n;
            return (
              <button
                key={n} type="button" role="radio" aria-checked={on} onClick={() => setVeilSec(n)}
                className={`flex h-14 touch-manipulation flex-col items-center justify-center rounded-2xl transition-[box-shadow,transform,background-color] duration-300 active:scale-[.96] ${on ? 'bg-white shadow-[0_10px_24px_-14px_var(--glow)] ring-2 ring-brand-500' : 'bg-white/60 ring-1 ring-slate-900/10 hover:bg-white'}`}
              >
                <span className={`font-display text-[20px] font-bold leading-none ${on ? 'text-brand-800' : 'text-ink-2'}`}>{n}</span>
                <span className="mt-1 text-[11.5px] font-medium text-faint">{t('giây')}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12.5px] text-faint">{veilSec === 2 ? t('Đang dùng mặc định: 2 giây.') : t('Đang chọn {n} giây (mặc định 2 giây).', { n: veilSec })}</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title={t('Kết nối GitHub')} icon={KeyRound}
          hint={<>{!demo && <p className="mb-2">{t('Mở lại app trong vòng 10 phút kể từ lần dùng gần nhất thì không cần nhập PIN. Muốn khoá ngay (ví dụ khi đưa máy cho người khác), bấm Khoá ngay.')}</p>}<p>{t('Mất điện thoại: thu hồi token đó ngay trong GitHub → Settings → Developer settings → Fine-grained tokens.')}</p></>}
        >
          {demo ? <p className="text-[14px]">{t('Đang ở chế độ dùng thử với dữ liệu giả (không lưu vào GitHub).')}</p> : (
            <dl className="space-y-0.5 text-[13.5px]">
              <KV k={t('Repo dữ liệu')} v={<span className="break-all">{config?.owner}/{config?.repo}</span>} />
              <KV k={t('Nhánh')} v={config?.branch} />
              <KV k="Token" v={t('đã mã hoá bằng PIN trên thiết bị này')} />
            </dl>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!demo && <IconAction label={t('Khoá ngay')} onClick={() => void lock()}><Lock size={19} aria-hidden="true" /></IconAction>}
            <IconAction label={t('Đăng xuất / xoá token')} kind="danger" onClick={() => { if (confirm(t('Đăng xuất và xoá token + bản lưu tạm trên thiết bị này?\nDữ liệu trên GitHub không bị xoá. Thao tác chưa đồng bộ sẽ mất.'))) void logout(); }}>
              <LogOut size={19} aria-hidden="true" />
            </IconAction>
          </div>
        </Card>

        <Card title={t('Đồng bộ')} icon={RefreshCw}>
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k={t('Trạng thái')} v={t(status[sync.status])} />
            <KV k={t('Thao tác chưa gửi')} v={<span className={sync.pending ? 'text-amber-700' : ''}>{sync.pending}</span>} />
            <KV k={t('Lần đồng bộ cuối')} v={sync.lastSync ? new Date(sync.lastSync).toLocaleString(currentLang() === 'en' ? 'en-GB' : 'vi-VN') : '—'} />
          </dl>
          {sync.error && <p role="alert" className="fade-in mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700 ring-1 ring-red-200">{t(sync.error)}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <IconAction label={t('Làm mới từ GitHub')} onClick={() => void refresh()}><RotateCw size={19} aria-hidden="true" /></IconAction>
            <IconAction label={t('Đẩy ngay')} onClick={() => void flushNow()} disabled={!sync.pending}><CloudUpload size={19} aria-hidden="true" /></IconAction>
          </div>
        </Card>

        <Card title={t('Số liệu gốc')} icon={SlidersHorizontal}>
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k={t('Kỳ đầu tiên')} v={data.settings.first_period} />
            <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
              <dt className="text-muted">{t('Số dư đầu kỳ đầu tiên')}</dt>
              <dd>
                <input
                  inputMode="numeric"
                  className="input-cell w-40 rounded-xl border border-amber-300/60 px-3 py-2 text-right text-[15px] font-semibold tabular outline-none transition focus:border-brand-600/60 focus:bg-white focus:ring-4 focus:ring-brand-500/15"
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
          hint={t('Repo {r} trên GitHub là bản backup đầy đủ (mỗi lần lưu là một commit, có lịch sử). Có thể dùng “Download ZIP” trên GitHub hoặc git clone. CSV mở được bằng Excel (UTF-8 có BOM).', { r: config ? config.repo : 'finance-data' })}
        >
          <IconAction label={t('Tải toàn bộ (.zip)')} kind="primary" onClick={zip}><Download size={19} aria-hidden="true" /></IconAction>
          {msg && <p className="fade-in mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[13.5px] font-medium text-emerald-800 ring-1 ring-emerald-200">{msg}</p>}
        </Card>
      </div>

      <Card title={t('Tải từng file ({n})', { n: names.length })} icon={FileDown} className="mt-4">
        {phone ? (
          <RowList
            flat interactiveValue rows={names} rowKey={(n) => n}
            title={(n) => <code className="break-all text-[13px] font-medium text-ink-2">{n}</code>}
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
