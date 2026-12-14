'use client';
import { Archive } from 'lucide-react';
import { Card, Money, PageTitle } from '@/components/ui';
import { DataTable } from '@/components/table/DataTable';
import { fmtDate } from '@/lib/domain/dates';
import type { ArchiveTx } from '@/lib/domain/types';
import { fmt } from '@/lib/format';
import { useApp } from '@/lib/storage/store';

export default function ArchivePage() {
  const { data } = useApp();
  const key = '2026-10';
  const rows = data.archive.periods[key] ?? [];
  const summary = data.archive.summaries[key];
  return (
    <>
      <PageTitle title="Lưu trữ · Nhật ký Kỳ 10/2026" sub="25/10/2026 – 24/11/2026 · chỉ để tra cứu, không tính vào báo cáo · danh mục cũ của Ver4" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        <Card title="Chốt Kỳ 10/2026" icon={Archive} className="self-start">
          {summary ? (
            <dl className="space-y-0.5 text-[13.5px]">
              {summary.items.map((i) => (
                <div key={i.label} className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/60">
                  <dt className="text-muted">{i.label}</dt><dd className="font-semibold text-ink"><Money v={i.amount} zero="0" /></dd>
                </div>
              ))}
            </dl>
          ) : <p className="text-[14px] text-faint">Chưa có dữ liệu lưu trữ.</p>}
        </Card>
        <DataTable<ArchiveTx>
          rows={rows} rowKey={(_r, i) => String(i)} maxHeight="75vh"
          cols={[
            { key: 'd', header: 'Ngày', sticky: true, render: (r) => fmtDate(r.date).slice(0, 5) },
            { key: 'c', header: 'Danh mục (Ver4)', render: (r) => <span className="font-medium">{r.category}</span> },
            { key: 'n', header: 'Nội dung', render: (r) => r.description },
            { key: 'a', header: 'Số tiền (đ)', num: true, render: (r) => <b>{fmt(r.amount)}</b> },
            { key: 'p', header: 'Thanh toán', render: (r) => <span className="text-muted">{r.payment}</span> },
            { key: 'g', header: 'Nhóm (Ver4)', render: (r) => <span className="text-muted">{r.group}</span> },
            { key: 'no', header: 'Ghi chú', render: (r) => <span className="inline-block max-w-[22rem] truncate align-bottom text-muted">{r.note}</span> },
          ]}
        />
      </div>
    </>
  );
}
