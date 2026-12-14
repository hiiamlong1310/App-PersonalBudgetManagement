'use client';
import { useState } from 'react';
import { CloudUpload, Database, Download, FileDown, KeyRound, LogOut, RefreshCw, RotateCw, SlidersHorizontal } from 'lucide-react';
import { Btn, Card, KV, PageTitle } from '@/components/ui';
import { DataTable } from '@/components/table/DataTable';
import { fmtDate } from '@/lib/domain/dates';
import { fmt, parseAmount } from '@/lib/format';
import { downloadBlob } from '@/lib/storage/exportZip';
import { useApp } from '@/lib/storage/store';

export default function SettingsPage() {
  const { config, demo, sync, data, today, refresh, flushNow, logout, exportFiles, exportZip, patchSettings } = useApp();
  const [msg, setMsg] = useState('');
  const files = exportFiles();
  const names = Object.keys(files).sort();
  const [opening, setOpening] = useState<string | null>(null);

  const zip = () => {
    downloadBlob(`finance-data-${today}.zip`, exportZip() as BlobPart, 'application/zip');
    setMsg(`Đã tải finance-data-${today}.zip (${names.length} file).`);
  };
  const one = (p: string) => downloadBlob(p.split('/').pop()!, files[p].startsWith('﻿') || !p.endsWith('.csv') ? files[p] : '﻿' + files[p], p.endsWith('.json') ? 'application/json' : 'text/csv;charset=utf-8');

  const status: Record<string, string> = { idle: 'Đã đồng bộ', syncing: 'Đang đồng bộ…', offline: 'Mất mạng (sẽ tự đẩy khi có mạng)', error: 'Lỗi', 'auth-error': 'Token lỗi / hết hạn' };

  return (
    <>
      <PageTitle title="Cài đặt" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Kết nối GitHub" icon={KeyRound}>
          {demo ? <p className="text-[14px]">Đang ở chế độ dùng thử với dữ liệu giả (không lưu vào GitHub).</p> : (
            <dl className="space-y-0.5 text-[13.5px]">
              <KV k="Repo dữ liệu" v={<span className="break-all">{config?.owner}/{config?.repo}</span>} />
              <KV k="Nhánh" v={config?.branch} />
              <KV k="Token" v="đã mã hoá bằng PIN trên thiết bị này" />
            </dl>
          )}
          <Btn kind="danger" className="mt-4" onClick={() => { if (confirm('Đăng xuất và xoá token + bản lưu tạm trên thiết bị này?\nDữ liệu trên GitHub không bị xoá. Thao tác chưa đồng bộ sẽ mất.')) void logout(); }}>
            <LogOut size={16} />Đăng xuất / xoá token
          </Btn>
          <p className="mt-3 text-[12.5px] text-faint">Mất điện thoại: thu hồi token đó ngay trong GitHub → Settings → Developer settings → Fine-grained tokens.</p>
        </Card>

        <Card title="Đồng bộ" icon={RefreshCw}>
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k="Trạng thái" v={status[sync.status]} />
            <KV k="Thao tác chưa gửi" v={<span className={sync.pending ? 'text-amber-700' : ''}>{sync.pending}</span>} />
            <KV k="Lần đồng bộ cuối" v={sync.lastSync ? new Date(sync.lastSync).toLocaleString('vi-VN') : '—'} />
          </dl>
          {sync.error && <p role="alert" className="fade-in mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700 ring-1 ring-red-200">{sync.error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn onClick={() => void refresh()}><RotateCw size={16} />Làm mới từ GitHub</Btn>
            <Btn onClick={() => void flushNow()} disabled={!sync.pending}><CloudUpload size={16} />Đẩy ngay</Btn>
          </div>
        </Card>

        <Card title="Số liệu gốc" icon={SlidersHorizontal}>
          <dl className="space-y-0.5 text-[13.5px]">
            <KV k="Kỳ đầu tiên" v={data.settings.first_period} />
            <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
              <dt className="text-muted">Số dư đầu kỳ đầu tiên</dt>
              <dd>
                <input
                  inputMode="numeric"
                  className="input-cell w-40 rounded-xl border border-amber-300/60 px-3 py-2 text-right text-[15px] font-semibold tabular outline-none transition focus:border-teal-600/60 focus:bg-white focus:ring-4 focus:ring-teal-500/15"
                  value={opening ?? fmt(data.settings.opening_balance, '0')}
                  onFocus={(e) => { setOpening(String(data.settings.opening_balance)); e.currentTarget.select(); }}
                  onChange={(e) => setOpening(e.target.value)}
                  onBlur={() => { if (opening !== null) { const n = parseAmount(opening); if (Number.isFinite(n) && n !== data.settings.opening_balance) patchSettings({ opening_balance: n }); setOpening(null); } }}
                  aria-label="Số dư đầu kỳ đầu tiên"
                />
              </dd>
            </div>
            <KV k="Ngày nhận lương (đầu kỳ)" v={data.settings.pay_day} />
            <KV k="Hôm nay" v={fmtDate(today)} />
          </dl>
        </Card>

        <Card title="Xuất dữ liệu / backup" icon={Database}>
          <Btn kind="primary" onClick={zip}><Download size={17} />Tải toàn bộ (.zip)</Btn>
          {msg && <p className="fade-in mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[13.5px] font-medium text-emerald-800 ring-1 ring-emerald-200">{msg}</p>}
          <p className="mt-3 text-[12.5px] leading-relaxed text-faint">
            Repo <b className="text-ink-2">{config ? config.repo : 'finance-data'}</b> trên GitHub là bản backup đầy đủ (mỗi lần lưu là một commit, có lịch sử). Có thể dùng “Download ZIP” trên GitHub hoặc <code className="rounded bg-slate-900/[.06] px-1">git clone</code>. CSV mở được bằng Excel (UTF-8 có BOM).
          </p>
        </Card>
      </div>

      <Card title={`Tải từng file (${names.length})`} icon={FileDown} className="mt-4">
        <DataTable
          rows={names} rowKey={(n) => n} maxHeight="50vh"
          cols={[
            { key: 'n', header: 'File', sticky: true, render: (n) => <code className="text-[13px] text-ink-2">{n}</code> },
            { key: 's', header: 'Kích thước', num: true, render: (n) => <span className="text-muted">{fmt(new TextEncoder().encode(files[n]).length)} B</span> },
            { key: 'd', header: '', render: (n) => <Btn small onClick={() => one(n)}><Download size={14} />Tải</Btn> },
          ]}
        />
      </Card>
    </>
  );
}
