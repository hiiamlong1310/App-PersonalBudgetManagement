'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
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

  const chipKey = 'h-9 rounded-full px-3.5 text-[13.5px] font-semibold text-ink-2 bg-white/80 ring-1 ring-slate-900/10 transition active:scale-95 hover:bg-white';

  return (
    <Modal
      open={open} onClose={onClose} title={editing ? 'Sửa giao dịch' : 'Nhập nhanh'}
      footer={
        <>
          {editing && (
            <Btn kind="danger" onClick={() => { if (confirm('Xoá giao dịch này?')) { deleteTx(editing); onClose(); } }}>
              <Trash2 size={16} />Xoá
            </Btn>
          )}
          {!editing && <Btn onClick={() => save(true)} className="flex-1">Lưu & nhập tiếp{added ? ` (${added})` : ''}</Btn>}
          <Btn kind="primary" onClick={() => save(false)} className="flex-1">Lưu</Btn>
        </>
      }
    >
      <Field
        label="Số tiền"
        hint={Number.isFinite(amount) && amountText
          ? <span className="font-semibold text-teal-800">= {fmt(amount)} đ</span>
          : 'Gõ 35k = 35,000 · 1.5tr = 1,500,000'}
      >
        <div className="relative">
          <input
            ref={amountRef} inputMode="numeric" autoFocus={!editing} value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0" aria-label="Số tiền"
            className={`${inputCls} !py-3 pr-10 font-display !text-[26px] font-bold tracking-[-0.01em] tabular`}
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-display text-[18px] font-semibold text-faint">đ</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <button type="button" className={chipKey} onClick={() => setAmountText((t) => t + '000')}>000</button>
          <button type="button" className={chipKey} onClick={() => setAmountText((t) => t + 'k')}>k</button>
          <button type="button" className={chipKey} onClick={() => setAmountText((t) => t + 'tr')}>tr</button>
        </div>
      </Field>

      <div className="mb-4">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Danh mục</span>
        <div className="space-y-2.5">
          {groups.map(({ g, items }) => (
            <div key={g}>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{g}</div>
              <div className="flex flex-wrap gap-1.5">
                {items.map((c) => {
                  const on = cat === c.name;
                  return (
                    <button
                      key={c.order} type="button" onClick={() => setCat(c.name)} aria-pressed={on}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold text-ink transition-all duration-200 active:scale-95 ${on ? 'shadow-[0_6px_14px_-8px_rgba(15,23,42,.5)]' : 'bg-white/75 ring-1 ring-slate-900/[.08] hover:bg-white'}`}
                      style={on ? { background: mixWhite(c.color, 0.72), boxShadow: `inset 0 0 0 2px ${c.color}` } : undefined}
                    >
                      {on
                        ? <Check size={15} strokeWidth={3} style={{ color: c.color }} className="fade-in" />
                        : <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden="true" />}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-x-3 sm:grid-cols-[minmax(0,180px)_1fr]">
        <Field label="Ngày"><input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Nội dung (tuỳ chọn)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ăn trưa, xăng…" />
        </Field>
      </div>
      {recent.length > 0 && (
        <div className="-mt-2 mb-3 flex flex-wrap gap-1.5">
          {recent.map((r) => (
            <button key={r} type="button" onClick={() => setNote(r)} className="fade-in rounded-full bg-teal-600/[.08] px-3 py-1 text-[13px] font-medium text-teal-900 transition hover:bg-teal-600/[.14] active:scale-95">{r}</button>
          ))}
        </div>
      )}
      {err && <p role="alert" className="fade-in rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700">{err}</p>}
    </Modal>
  );
}
