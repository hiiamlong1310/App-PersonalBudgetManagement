'use client';
import { useState } from 'react';
import { Btn, Card, inputCls, PageTitle } from '@/components/ui';
import { DataTable, type Col } from '@/components/table/DataTable';
import { groupRowBg, mixWhite } from '@/lib/domain/colorScale';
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
    <div className="flex items-center gap-1">
      <input className={`${inputCls} !w-52 !py-1`} value={v} onChange={(e) => setV(e.target.value)} aria-label={`Tên danh mục ${c.name}`} />
      {dirty && <Btn small kind="primary" disabled={busy} onClick={save}>{busy ? 'Đang đổi…' : 'Đổi tên'}</Btn>}
      {err && <span className="text-xs font-bold text-[#d9534f]">{err}</span>}
    </div>
  );
}
function ColorCell({ c }: { c: Category }) {
  const { updateCategory } = useApp();
  return <input type="color" value={c.color} onChange={(e) => updateCategory({ ...c, color: e.target.value.toUpperCase() })} aria-label={`Màu ${c.name}`} className="h-8 w-12 cursor-pointer rounded border border-[#bfbfbf] bg-white p-0.5" />;
}
function NoteCell({ c }: { c: Category }) {
  const { updateCategory } = useApp();
  const [v, setV] = useState(c.note);
  return <input className="w-[26rem] rounded border border-transparent bg-transparent px-1.5 py-1 hover:border-[#bfbfbf] focus:border-[#404040] focus:bg-white" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== c.note && updateCategory({ ...c, note: v })} aria-label={`Ghi chú ${c.name}`} />;
}

export default function GuidePage() {
  const { data } = useApp();
  const cols: Col<Category>[] = [
    { key: 'n', header: 'Danh mục', sticky: true, render: (c) => <NameCell c={c} /> },
    { key: 'g', header: 'Nhóm', render: (c) => c.group },
    { key: 'f', header: 'Dòng tiền', render: (c) => (c.flow === 'in' ? 'Tiền vào' : 'Tiền ra') },
    { key: 'c', header: 'Màu', render: (c) => <ColorCell c={c} />, style: (c) => ({ background: mixWhite(c.color, 0.85) }) },
    { key: 'no', header: 'Ghi gì vào đây', render: (c) => <NoteCell c={c} /> },
  ];
  return (
    <>
      <PageTitle title="Hướng dẫn & danh mục" sub="Sửa tên, màu, ghi chú danh mục. Nhóm và dòng tiền cố định để báo cáo luôn đúng." />
      <div className="mb-3 grid gap-3 md:grid-cols-2">
        <Card title="Cách dùng nhanh">
          <ol className="list-decimal space-y-1 pl-5 text-[14px]">
            <li>Mỗi khoản thu/chi: bấm <b>＋ Nhập</b>, gõ số tiền (35k = 35,000), chọn danh mục, lưu.</li>
            <li>Kỳ lương chạy từ ngày <b>25</b> đến ngày <b>24</b> tháng sau. Ngày 25 sang kỳ mới.</li>
            <li>Cho người khác mượn tiền ghi vào <b>Gửi tiết kiệm</b>; nhận lại ghi vào <b>Rút tiết kiệm</b>.</li>
            <li>Đánh dấu ngày định chi ở <b>Lịch</b> cho Hẹn hò, Xe, Bạn bè — trang <b>Hôm nay</b> sẽ chia ngân sách theo lịch.</li>
            <li>Cuối kỳ (ngày 24): đếm tiền thật rồi nhập vào ô <b>Chốt kỳ</b> ở trang Ngân sách.</li>
          </ol>
        </Card>
        <Card title="Quy ước màu trạng thái">
          <p className="mb-2 text-[14px]">Chỉ dùng hai màu cảnh báo:</p>
          <div className="space-y-1 text-[14px]">
            <div><span className="alert rounded px-2 py-0.5 font-bold">Đỏ</span> vượt ngân sách / hết quỹ / vượt mức hôm nay</div>
            <div><span className="warn rounded px-2 py-0.5 font-bold">Vàng</span> sắp hết, sắp tới sự kiện, cần chú ý</div>
            <div><span className="rounded border px-2 py-0.5 font-bold">Không màu</span> ổn</div>
          </div>
        </Card>
      </div>
      <Card title="Danh mục (16)" className="!p-0">
        <DataTable cols={cols} rows={data.categories} rowKey={(c) => String(c.order)} rowStyle={(c) => ({ background: groupRowBg(c.color) + '33' })} />
      </Card>
    </>
  );
}
