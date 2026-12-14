'use client';
import { useState } from 'react';
import { Btn, Card, PageTitle } from '@/components/ui';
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
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Kết nối GitHub">
          {demo ? <p className="text-sm">Đang ở chế độ dùng thử với dữ liệu giả (không lưu vào GitHub).</p> : (
            <dl className="space-y-1 text-[14px]">
              <div className="flex justify-between"><dt className="text-[#595959]">Repo dữ liệu</dt><dd className="font-bold">{config?.owner}/{config?.repo}</dd></div>
              <div className="flex justify-between"><dt className="text-[#595959]">Nhánh</dt><dd className="font-bold">{config?.branch}</dd></div>
              <div className="flex justify-between"><dt className="text-[#595959]">Token</dt><dd className="font-bold">đã mã hoá bằng PIN trên thiết bị này</dd></div>
            </dl>
          )}
          <Btn kind="danger" className="mt-3" onClick={() => { if (confirm('Đăng xuất và xoá token + bản lưu tạm trên thiết bị này?\nDữ liệu trên GitHub không bị xoá. Thao tác chưa đồng bộ sẽ mất.')) void logout(); }}>Đăng xuất / xoá token</Btn>
          <p className="mt-2 text-xs text-[#7f7f7f]">Mất điện thoại: thu hồi token đó ngay trong GitHub → Settings → Developer settings → Fine-grained tokens.</p>
        </Card>

        <Card title="Đồng bộ">
          <dl className="space-y-1 text-[14px]">
            <div className="flex justify-between"><dt className="text-[#595959]">Trạng thái</dt><dd className="font-bold">{status[sync.status]}</dd></div>
            <div className="flex justify-between"><dt className="text-[#595959]">Thao tác chưa gửi</dt><dd className={`font-bold ${sync.pending ? 'text-[#7a5a00]' : ''}`}>{sync.pending}</dd></div>
            <div className="flex justify-between"><dt className="text-[#595959]">Lần đồng bộ cuối</dt><dd className="font-bold">{sync.lastSync ? new Date(sync.lastSync).toLocaleString('vi-VN') : '—'}</dd></div>
          </dl>
          {sync.error && <p role="alert" className="mt-2 text-sm font-bold text-[#d9534f]">{sync.error}</p>}
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void refresh()}>Làm mới từ GitHub</Btn>
            <Btn onClick={() => void flushNow()} disabled={!sync.pending}>Đẩy ngay</Btn>
          </div>
        </Card>

        <Card title="Số liệu gốc">
          <dl className="space-y-2 text-[14px]">
            <div className="flex justify-between"><dt className="text-[#595959]">Kỳ đầu tiên</dt><dd className="font-bold">{data.settings.first_period}</dd></div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#595959]">Số dư đầu kỳ đầu tiên</dt>
              <dd>
                <input
                  inputMode="numeric" className="input-cell w-36 rounded border border-[#d6c98a] px-2 py-1 text-right tabular-nums"
                  value={opening ?? fmt(data.settings.opening_balance, '0')}
                  onFocus={(e) => { setOpening(String(data.settings.opening_balance)); e.currentTarget.select(); }}
                  onChange={(e) => setOpening(e.target.value)}
                  onBlur={() => { if (opening !== null) { const n = parseAmount(opening); if (Number.isFinite(n) && n !== data.settings.opening_balance) patchSettings({ opening_balance: n }); setOpening(null); } }}
                  aria-label="Số dư đầu kỳ đầu tiên"
                />
              </dd>
            </div>
            <div className="flex justify-between"><dt className="text-[#595959]">Ngày nhận lương (đầu kỳ)</dt><dd className="font-bold">{data.settings.pay_day}</dd></div>
            <div className="flex justify-between"><dt className="text-[#595959]">Hôm nay</dt><dd className="font-bold">{fmtDate(today)}</dd></div>
          </dl>
        </Card>

        <Card title="Xuất dữ liệu / backup">
          <Btn kind="primary" onClick={zip}>Tải toàn bộ (.zip)</Btn>
          {msg && <p className="mt-2 text-sm text-[#1f6f65]">{msg}</p>}
          <p className="mt-2 text-xs text-[#7f7f7f]">
            Repo <b>{config ? config.repo : 'finance-data'}</b> trên GitHub là bản backup đầy đủ (mỗi lần lưu là một commit, có lịch sử). Có thể dùng “Download ZIP” trên GitHub hoặc <code>git clone</code>. CSV mở được bằng Excel (UTF-8 có BOM).
          </p>
        </Card>
      </div>

      <Card title={`Tải từng file (${names.length})`} className="mt-3 !p-0">
        <DataTable
          rows={names} rowKey={(n) => n} maxHeight="50vh"
          cols={[
            { key: 'n', header: 'File', sticky: true, render: (n) => <code>{n}</code> },
            { key: 's', header: 'Kích thước', num: true, render: (n) => `${fmt(new TextEncoder().encode(files[n]).length)} B` },
            { key: 'd', header: '', render: (n) => <Btn small onClick={() => one(n)}>Tải</Btn> },
          ]}
        />
      </Card>
    </>
  );
}
