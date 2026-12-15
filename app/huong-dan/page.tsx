'use client';
import { useState } from 'react';
import { Palette, Shapes, Zap } from 'lucide-react';
import { Btn, Card, inputCls, PageTitle, Pill } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { QuickOrderCard } from '@/components/QuickOrderCard';
import { RowList } from '@/components/table/RowList';
import { SPEND_LABEL, spendOf, spendOptions, TODAY_ORDERS } from '@/lib/domain/categories';
import { mixWhite } from '@/lib/domain/colorScale';
import type { Category, SpendMode } from '@/lib/domain/types';
import { useApp } from '@/lib/storage/store';
import { usePhone } from '@/lib/useMedia';
import { Rich } from '@/components/Rich';
import { cn, t } from '@/lib/i18n';

function NameCell({ c, full }: { c: Category; full?: boolean }) {
  const { renameCategory } = useApp();
  const [v, setV] = useState(c.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const dirty = v.trim() !== c.name && v.trim() !== '';
  const save = async () => {
    if (!confirm(t('Đổi tên "{a}" thành "{b}"?\nTên mới được áp dụng cho mọi giao dịch, ngân sách và ghi chú trong một commit.', { a: c.name, b: v.trim() }))) return;
    setBusy(true); setErr('');
    try { await renameCategory(c.order, v.trim()); } catch (e) { setErr(e instanceof Error ? e.message : 'Lỗi'); }
    setBusy(false);
  };
  return (
    <div className={`flex items-center gap-2 ${full ? 'mt-1 flex-wrap' : ''}`}>
      {!full && <i className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: c.color }} aria-hidden="true" />}
      <input className={`${inputCls} !py-1.5 !text-[15px] ${full ? 'min-w-0 flex-1 basis-40' : '!w-52'}`} value={v} onChange={(e) => setV(e.target.value)} aria-label={t('Tên danh mục {x}', { x: c.name })} />
      {dirty && <Btn small kind="primary" className="fade-in" disabled={busy} onClick={save}>{busy ? t('Đang đổi…') : t('Đổi tên')}</Btn>}
      {err && <span className="text-xs font-semibold text-red-600">{t(err)}</span>}
    </div>
  );
}
function ColorCell({ c }: { c: Category }) {
  const { updateCategory } = useApp();
  return (
    <input
      type="color" value={c.color} onChange={(e) => updateCategory({ ...c, color: e.target.value.toUpperCase() })} aria-label={t('Màu {x}', { x: c.name })}
      className="h-9 w-12 cursor-pointer rounded-lg border border-slate-900/10 bg-white p-1 shadow-sm transition hover:scale-105"
    />
  );
}
/** "Lần chi tới": chỉ 6 danh mục của Mục Tiêu Hôm Nay. "Theo lịch" chỉ có ở Hẹn hò, Xe, Bạn bè (có cột trong Lịch). */
function SpendCell({ c, full }: { c: Category; full?: boolean }) {
  const { updateCategory } = useApp();
  if (!TODAY_ORDERS.includes(c.order as (typeof TODAY_ORDERS)[number])) return <span className="text-faint">—</span>;
  return (
    <select
      value={spendOf(c)} onChange={(e) => updateCategory({ ...c, spend: e.target.value as SpendMode })} aria-label={t('Lần chi tới {x}', { x: c.name })}
      className={`${inputCls} !py-1.5 !text-[15px] ${full ? '' : '!w-44'}`}
    >
      {spendOptions(c.order).map((o) => <option key={o} value={o}>{t(SPEND_LABEL[o])}</option>)}
    </select>
  );
}
function NoteCell({ c, full }: { c: Category; full?: boolean }) {
  const { updateCategory } = useApp();
  const [v, setV] = useState(c.note);
  return (
    <input
      className={`rounded-lg border px-2 py-1.5 text-muted outline-none transition focus:border-brand-600/50 focus:bg-white focus:text-ink focus:ring-4 focus:ring-brand-500/15 ${full ? 'mt-1 block w-full border-slate-900/10 bg-white/70' : 'w-[26rem] border-transparent bg-transparent hover:border-slate-900/10 hover:bg-white/60'}`}
      value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== c.note && updateCategory({ ...c, note: v })} aria-label={t('Ghi chú {x}', { x: c.name })}
    />
  );
}

export default function GuidePage() {
  const { data } = useApp();
  const phone = usePhone();
  const flowLabel = (c: Category) => (c.flow === 'in' ? t('Tiền vào') : t('Tiền ra'));
  const cols: Col<Category>[] = [
    { key: 'n', header: t('Danh mục'), sticky: true, render: (c) => <NameCell c={c} /> },
    { key: 'g', header: t('Nhóm'), render: (c) => <span className="font-medium">{t(c.group)}</span> },
    { key: 'f', header: t('Dòng tiền'), render: (c) => (c.flow === 'in' ? <span className="font-medium text-brand-700">{t('Tiền vào')}</span> : <span className="text-muted">{t('Tiền ra')}</span>) },
    { key: 's', header: t('Lần chi tới'), render: (c) => <SpendCell c={c} /> },
    { key: 'c', header: t('Màu'), render: (c) => <ColorCell c={c} />, style: (c) => ({ background: mixWhite(c.color, 0.85) }) },
    { key: 'no', header: t('Ghi gì vào đây'), render: (c) => <NoteCell c={c} /> },
  ];
  return (
    <>
      {/* Chữ giải thích nằm ở thẻ Danh mục (nơi sửa) để điện thoại không mất một dòng chỉ cho nút ⓘ */}
      <PageTitle title={t('Hướng dẫn & danh mục')} />
      <div className="mb-3 grid gap-3 sm:mb-4 sm:gap-4 md:grid-cols-2">
        <Card title={t('Cách dùng nhanh')} icon={Zap}>
          <ol className="space-y-2 text-[14px] leading-normal sm:space-y-2.5 sm:leading-relaxed">
            {[
              <Rich text={t('Mỗi khoản thu/chi: bấm {btn}, gõ số tiền (35k = 35,000), chọn danh mục, lưu.')} parts={{ btn: <b>{t('＋ Nhập')}</b> }} />,
              <Rich text={t('Kỳ lương chạy từ ngày {a} đến ngày {b} tháng sau. Ngày {a} sang kỳ mới.')} parts={{ a: <b>25</b>, b: <b>24</b> }} />,
              <Rich text={t('Cho người khác mượn tiền ghi vào {out}; nhận lại ghi vào {in}.')} parts={{ out: <b>{cn('Gửi tiết kiệm')}</b>, in: <b>{cn('Rút tiết kiệm')}</b> }} />,
              <Rich text={t('Khoản "Theo lịch": đánh dấu ngày định chi ở {cal} trong trang {budget} — trang {today} sẽ chia ngân sách theo lịch.')} parts={{ cal: <b>{t('Lịch')}</b>, budget: <b>{t('Ngân sách')}</b>, today: <b>{t('Hôm nay')}</b> }} />,
              <Rich text={t('Cuối kỳ (ngày 24): đếm tiền thật rồi nhập vào ô {close} ở trang Ngân sách.')} parts={{ close: <b>{t('Chốt kỳ')}</b> }} />,
              <>{t('Đổi tab nhanh: lướt ngang trên màn hình sang trái hoặc phải (Hôm nay → Báo cáo → Ngân sách → Cài đặt). Ở trang Hôm nay, lướt trên thẻ “Còn được chi hôm nay” là đổi ngày. Trong Nhập nhanh, lướt trái/phải để chuyển Tiền chi → Tiền thu → Lịch chi.')}</>,
            ].map((x, i) => (
              <li key={i} className="flex gap-2.5 sm:gap-3">
                <span className="flex h-5 w-5 shrink-0 text-[11px]! sm:h-6 sm:w-6 sm:text-[12px]! items-center justify-center rounded-full bg-gradient-to-br from-brand-200 to-brand2-200 font-display text-[12px] font-bold text-brand-900 ring-1 ring-inset ring-brand-500/25">{i + 1}</span>
                <span className="min-w-0 pt-px">{x}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title={t('Quy ước màu trạng thái')} icon={Palette}>
          <p className="mb-3 text-[14px] text-muted">{t('Chỉ dùng hai màu cảnh báo:')}</p>
          <div className="space-y-2.5 text-[14px]">
            <div className="flex flex-wrap items-center gap-2"><Pill tone="bad">{t('Đỏ')}</Pill> {t('vượt ngân sách / hết quỹ / vượt mức hôm nay')}</div>
            <div className="flex flex-wrap items-center gap-2"><Pill tone="warn">{t('Vàng')}</Pill> {t('sắp hết, sắp tới sự kiện, cần chú ý')}</div>
            <div className="flex flex-wrap items-center gap-2"><Pill tone="plain">{t('Không màu')}</Pill> {t('ổn')}</div>
          </div>
        </Card>
      </div>
      <QuickOrderCard />
      <Card
        title={t('Danh mục (16)')} icon={Shapes}
        hint={<><p className="mb-1">{t('Sửa tên, màu, lần chi tới và ghi chú danh mục. Nhóm và dòng tiền cố định để báo cáo luôn đúng.')}</p><p>{t('Lần chi tới — Hằng ngày: chia đều cho số ngày còn lại của kỳ. Theo lịch: chia cho số ngày đánh dấu ở Lịch (trang Ngân sách). Bất cứ lúc nào: chi khi cần, miễn còn quỹ kỳ này; chỉ cảnh báo khi hết quỹ.')}</p></>}
      >
        {phone ? (
          <RowList
            flat rows={data.categories} rowKey={(c) => String(c.order)}
            accent={(c) => c.color}
            title={(c) => cn(c.name)}
            sub={(c) => <>{t(c.group)} · <span className={c.flow === 'in' ? 'font-medium text-brand-700' : ''}>{flowLabel(c)}</span>{TODAY_ORDERS.includes(c.order as (typeof TODAY_ORDERS)[number]) && <> · {t(SPEND_LABEL[spendOf(c)])}</>}</>}
            details={(c) => (
              <div className="space-y-3 rounded-2xl bg-white/65 p-3 ring-1 ring-slate-900/[.05]">
                <div><span className="text-[12.5px] text-muted">{t('Danh mục')}</span><NameCell c={c} full /></div>
                {TODAY_ORDERS.includes(c.order as (typeof TODAY_ORDERS)[number]) && (
                  <div className="flex items-center justify-between gap-3"><span className="text-[12.5px] text-muted">{t('Lần chi tới')}</span><SpendCell c={c} full /></div>
                )}
                <div className="flex items-center justify-between gap-3"><span className="text-[12.5px] text-muted">{t('Màu')}</span><ColorCell c={c} /></div>
                <div><span className="text-[12.5px] text-muted">{t('Ghi gì vào đây')}</span><NoteCell c={c} full /></div>
              </div>
            )}
          />
        ) : <DataTable cols={cols} rows={data.categories} rowKey={(c) => String(c.order)} />}
      </Card>
    </>
  );
}
