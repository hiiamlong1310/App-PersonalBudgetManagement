'use client';
import { Archive } from 'lucide-react';
import { Card, Money, PageTitle } from '@/components/ui';
import { DataTable } from '@/components/table/DataTable';
import { RowList, type DetailPair } from '@/components/table/RowList';
import { fmtDate } from '@/lib/domain/dates';
import type { ArchiveTx } from '@/lib/domain/types';
import type { Tone } from '@/lib/domain/tone';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { t } from '@/lib/i18n';

/** Ver4: Thu nhập, Tiết kiệm và khoản Vay = tiền vào (xanh); còn lại là tiền ra (đỏ). */
const archiveTone = (group: string, category: string): Tone =>
  group === 'Thu nhập' || group === 'Tiết kiệm' || /^vay\b/i.test(category) ? 'in' : 'out';
/** Dòng tóm tắt: "+ …" xanh, "− …" đỏ, số dư trung tính. */
const summaryTone = (label: string): Tone | undefined => (label.startsWith('+') ? 'in' : label.startsWith('−') ? 'out' : undefined);

export default function ArchivePage() {
  const { data } = useApp();
  const phone = usePhone();
  const key = '2026-10';
  const rows = data.archive.periods[key] ?? [];
  const summary = data.archive.summaries[key];
  return (
    <>
      <PageTitle title={t('Lưu trữ · Nhật ký Kỳ 10/2026')} hint={t('25/10/2026 – 24/11/2026 · chỉ để tra cứu, không tính vào báo cáo · danh mục cũ của Ver4')} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        <Card title={t('Chốt Kỳ 10/2026')} icon={Archive} className="self-start">
          {summary ? (
            <dl className="space-y-0.5 text-[13.5px]">
              {summary.items.map((i) => (
                <div key={i.label} className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/60">
                  <dt className="text-muted">{t(i.label)}</dt><dd className="amt shrink-0 font-semibold text-ink"><Money v={i.amount} zero="0" tone={summaryTone(i.label)} /></dd>
                </div>
              ))}
            </dl>
          ) : <p className="text-[14px] text-faint">{t('Chưa có dữ liệu lưu trữ.')}</p>}
        </Card>
        {phone ? (
          <RowList<ArchiveTx>
            rows={rows} rowKey={(_r, i) => String(i)}
            title={(r) => r.category}
            sub={(r) => [fmtDate(r.date).slice(0, 5), r.description].filter(Boolean).join(' · ')}
            value={(r) => <Money v={r.amount} tone={archiveTone(r.group, r.category)} />}
            details={(r) => {
              const d: DetailPair[] = [[t('Thanh toán'), r.payment || '–'], [t('Nhóm (Ver4)'), t(r.group)]];
              if (r.note) d.push([t('Ghi chú'), r.note, true]);
              return d;
            }}
          />
        ) : (
        <DataTable<ArchiveTx>
          rows={rows} rowKey={(_r, i) => String(i)} maxHeight="75vh"
          cols={[
            { key: 'd', header: t('Ngày'), sticky: true, render: (r) => fmtDate(r.date).slice(0, 5) },
            { key: 'c', header: t('Danh mục (Ver4)'), render: (r) => <span className="font-medium">{r.category}</span> },
            { key: 'n', header: t('Nội dung'), render: (r) => r.description },
            { key: 'a', header: t('Số tiền (đ)'), num: true, render: (r) => <b><Money v={r.amount} tone={archiveTone(r.group, r.category)} /></b> },
            { key: 'p', header: t('Thanh toán'), render: (r) => <span className="text-muted">{r.payment}</span> },
            { key: 'g', header: t('Nhóm (Ver4)'), render: (r) => <span className="text-muted">{t(r.group)}</span> },
            { key: 'no', header: t('Ghi chú'), render: (r) => <span className="inline-block max-w-[22rem] truncate align-bottom text-muted">{r.note}</span> },
          ]}
        />
        )}
      </div>
    </>
  );
}
