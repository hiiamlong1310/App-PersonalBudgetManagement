'use client';
import { useEffect, useMemo, useRef, useState } from 'react';

import { mixWhite } from '@/lib/domain/colorScale';
import type { Tx } from '@/lib/domain/types';
import { fmt, parseAmount } from '@/lib/format';
import { useApp } from '@/lib/storage/store';
import { Btn, Field, inputCls, Modal } from './ui';

const GROUPS = ['Thu nhập', 'Cố định', 'Linh động', 'Nợ', 'Tiết kiệm'] as const;

export function QuickAdd({ open, onClose, editing }: { open: boolean; onClose: () => void; editing?: Tx | null }) {
  const { data, today, addTx, updateTx, deleteTx, model } = useApp();
  const [date, setDate] = useState(today);
  const [cat, setCat] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [added, setAdded] = useState(0);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setErr(''); setAdded(0);
    if (editing) { setDate(editing.date); setCat(editing.category); setAmountText(String(editing.amount)); setNote(editing.note); }
    else { setDate(today); setCat(''); setAmountText(''); setNote(''); }
  }, [open, editing, today]);

  const amount = parseAmount(amountText);
  const groups = useMemo(() => GROUPS.map((g) => ({ g, items: data.categories.filter((c) => c.group === g) })), [data.categories]);
  // gợi ý nội dung gần đây của danh mục đã chọn
  const recent = useMemo(() => {
    if (!cat) return [] as string[];
    const seen = new Set<string>();
    for (let i = model.txs.length - 1; i >= 0 && seen.size < 5; i--) {
      const t = model.txs[i];
      if (t.category === cat && t.note) seen.add(t.note);
    }
    return [...seen];
  }, [cat, model.txs]);

  const valid = !!cat && Number.isFinite(amount) && amount !== 0 && !!date;

  const save = (again: boolean) => {
    if (!valid) { setErr(!cat ? 'Chọn danh mục' : 'Nhập số tiền hợp lệ (vd 35k, 1.5tr, 35000)'); return; }
    const payload = { date, category: cat, amount, note: note.trim() };
    if (editing) { updateTx(editing, payload); onClose(); return; }
    addTx(payload);
    if (again) { setAdded((n) => n + 1); setAmountText(''); setNote(''); setErr(''); amountRef.current?.focus(); }
    else onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose} title={editing ? 'Sửa giao dịch' : 'Nhập nhanh'}
      footer={
        <>
          {editing && <Btn kind="danger" onClick={() => { if (confirm('Xoá giao dịch này?')) { deleteTx(editing); onClose(); } }}>Xoá</Btn>}
          {!editing && <Btn onClick={() => save(true)} className="flex-1">Lưu & nhập tiếp{added ? ` (${added})` : ''}</Btn>}
          <Btn kind="primary" onClick={() => save(false)} className="flex-1">Lưu</Btn>
        </>
      }
    >
      <Field label="Số tiền" hint={Number.isFinite(amount) && amountText ? `= ${fmt(amount)} đ` : 'Gõ 35k = 35,000 · 1.5tr = 1,500,000'}>
        <div className="flex gap-2">
          <input ref={amountRef} className={`${inputCls} text-xl font-bold tabular-nums`} inputMode="numeric" autoFocus={!editing} value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0" aria-label="Số tiền" />
          <Btn small onClick={() => setAmountText((t) => t + '000')}>000</Btn>
          <Btn small onClick={() => setAmountText((t) => t + 'k')}>k</Btn>
          <Btn small onClick={() => setAmountText((t) => t + 'tr')}>tr</Btn>
        </div>
      </Field>

      <div className="mb-3">
        <span className="mb-1 block text-[13px] font-bold text-[#404040]">Danh mục</span>
        {groups.map(({ g, items }) => (
          <div key={g} className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="w-[4.2rem] shrink-0 text-[11px] font-bold uppercase text-[#7f7f7f]">{g}</span>
            {items.map((c) => {
              const on = cat === c.name;
              return (
                <button
                  key={c.order} type="button" onClick={() => setCat(c.name)} aria-pressed={on}
                  className="rounded-full border px-3 py-1.5 text-[14px] font-bold"
                  style={{
                    borderColor: c.color,
                    background: on ? c.color : mixWhite(c.color, 0.85),
                    color: on ? '#fff' : '#1a1a1a',
                  }}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <Field label="Ngày"><input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Nội dung (tuỳ chọn)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ăn trưa, xăng…" />
        {recent.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {recent.map((r) => <button key={r} type="button" onClick={() => setNote(r)} className="rounded-md bg-[#f2f2f2] px-2 py-0.5 text-[13px] text-[#404040]">{r}</button>)}
          </div>
        )}
      </Field>
      {err && <p role="alert" className="text-sm font-bold text-[#d9534f]">{err}</p>}
    </Modal>
  );
}
