'use client';
import { useState } from 'react';
import { Palette, Shapes, Zap } from 'lucide-react';
import { Btn, Card, inputCls, PageTitle, Pill } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { mixWhite } from '@/lib/domain/colorScale';
import type { Category } from '@/lib/domain/types';
import { useApp } from '@/lib/storage/store';

function NameCell({ c }: { c: Category }) {
  const { renameCategory } = useApp();
  const [v, setV] = useState(c.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const dirty = v.trim() !== c.name && v.trim() !== '';
  const save = async () => {
    if (!confirm(`Đổi tên "${c.name}" thành "${v.trim()}"?\nTên mới được áp dụng cho mọi giao dịch, ngân sách và ghi chú trong một commit.`)) return;
    setBusy(true); setErr('');
    try { await renameCategory(c.order, v.trim()); } catch (e) { setErr(e instanceof Error ? e.message : 'Lỗi'); }
    setBusy(false);
  };
  return (
    <div className="flex items-center gap-2">
      <i className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: c.color }} aria-hidden="true" />
      <input className={`${inputCls} !w-52 !py-1.5 !text-[15px]`} value={v} onChange={(e) => setV(e.target.value)} aria-label={`Tên danh mục ${c.name}`} />
      {dirty && <Btn small kind="primary" className="fade-in" disabled={busy} onClick={save}>{busy ? 'Đang đổi…' : 'Đổi tên'}</Btn>}
      {err && <span className="text-xs font-semibold text-red-600">{err}</span>}
    </div>
  );
}
function ColorCell({ c }: { c: Category }) {
  const { updateCategory } = useApp();
  return (
    <input
      type="color" value={c.color} onChange={(e) => updateCategory({ ...c, color: e.target.value.toUpperCase() })} aria-label={`Màu ${c.name}`}
      className="h-9 w-12 cursor-pointer rounded-lg border border-slate-900/10 bg-white p-1 shadow-sm transition hover:scale-105"
    />
  );
}
function NoteCell({ c }: { c: Category }) {
  const { updateCategory } = useApp();
  const [v, setV] = useState(c.note);
  return (
    <input
      className="w-[26rem] rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-muted outline-none transition hover:border-slate-900/10 hover:bg-white/60 focus:border-teal-600/50 focus:bg-white focus:text-ink focus:ring-4 focus:ring-teal-500/15"
      value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== c.note && updateCategory({ ...c, note: v })} aria-label={`Ghi chú ${c.name}`}
    />
  );
}

export default function GuidePage() {
  const { data } = useApp();
  const cols: Col<Category>[] = [
    { key: 'n', header: 'Danh mục', sticky: true, render: (c) => <NameCell c={c} /> },
    { key: 'g', header: 'Nhóm', render: (c) => <span className="font-medium">{c.group}</span> },
    { key: 'f', header: 'Dòng tiền', render: (c) => (c.flow === 'in' ? <span className="font-medium text-teal-700">Tiền vào</span> : <span className="text-muted">Tiền ra</span>) },
    { key: 'c', header: 'Màu', render: (c) => <ColorCell c={c} />, style: (c) => ({ background: mixWhite(c.color, 0.85) }) },
    { key: 'no', header: 'Ghi gì vào đây', render: (c) => <NoteCell c={c} /> },
  ];
  return (
    <>
      <PageTitle title="Hướng dẫn & danh mục" sub="Sửa tên, màu, ghi chú danh mục. Nhóm và dòng tiền cố định để báo cáo luôn đúng." />
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="Cách dùng nhanh" icon={Zap}>
          <ol className="space-y-2.5 text-[14px] leading-relaxed">
            {[
              <>Mỗi khoản thu/chi: bấm <b>＋ Nhập</b>, gõ số tiền (35k = 35,000), chọn danh mục, lưu.</>,
              <>Kỳ lương chạy từ ngày <b>25</b> đến ngày <b>24</b> tháng sau. Ngày 25 sang kỳ mới.</>,
              <>Cho người khác mượn tiền ghi vào <b>Gửi tiết kiệm</b>; nhận lại ghi vào <b>Rút tiết kiệm</b>.</>,
              <>Đánh dấu ngày định chi ở <b>Lịch</b> cho Hẹn hò, Xe, Bạn bè — trang <b>Hôm nay</b> sẽ chia ngân sách theo lịch.</>,
              <>Cuối kỳ (ngày 24): đếm tiền thật rồi nhập vào ô <b>Chốt kỳ</b> ở trang Ngân sách.</>,
            ].map((x, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-cyan-700 font-display text-[12px] font-bold text-white shadow-sm">{i + 1}</span>
                <span className="min-w-0 pt-px">{x}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Quy ước màu trạng thái" icon={Palette}>
          <p className="mb-3 text-[14px] text-muted">Chỉ dùng hai màu cảnh báo:</p>
          <div className="space-y-2.5 text-[14px]">
            <div className="flex flex-wrap items-center gap-2"><Pill tone="bad">Đỏ</Pill> vượt ngân sách / hết quỹ / vượt mức hôm nay</div>
            <div className="flex flex-wrap items-center gap-2"><Pill tone="warn">Vàng</Pill> sắp hết, sắp tới sự kiện, cần chú ý</div>
            <div className="flex flex-wrap items-center gap-2"><Pill tone="plain">Không màu</Pill> ổn</div>
          </div>
        </Card>
      </div>
      <Card title="Danh mục (16)" icon={Shapes}>
        <DataTable cols={cols} rows={data.categories} rowKey={(c) => String(c.order)} />
      </Card>
    </>
  );
}
