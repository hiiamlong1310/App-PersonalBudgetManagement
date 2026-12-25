'use client';
import { useEffect, useState } from 'react';
import { ChevronRight, Flag, Plus, Trash2 } from 'lucide-react';
import { StatBtn, Verdict } from '@/components/OwnMoneyCard';
import { Btn, Card, Field, IconAction, inputCls, Modal, Money, Seg } from '@/components/ui';
import { diffDays, fmtDate, fmtDM, type ISODate } from '@/lib/domain/dates';
import type { DebtView } from '@/lib/domain/debt';
import { periodLabel } from '@/lib/domain/period';
import type { Balance } from '@/lib/domain/types';
import { fmt, fmtK, parseAmount } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

/** Đang mở form: thêm mới hoặc sửa một khoản (số tiền điền sẵn = số còn lại hiện tại). */
export type BalanceEdit = { b?: Balance; amount?: number };

const rowCls = 'flex min-h-12 w-full touch-manipulation items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-white active:bg-slate-900/[.04] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600';

/** Đường hết nợ: còn nợ ai bao nhiêu, theo ngân sách thì tới hạn có trả đủ không; kèm các khoản tích luỹ. */
export function DebtCard({ v, today, onEdit, onRepay }: { v: DebtView; today: ISODate; onEdit: (e: BalanceEdit) => void; onRepay: () => void }) {
  const none = v.rows.length === 0 && v.assets.length === 0;
  return (
    <Card
      className="mb-3" icon={Flag} title={t('Đường hết nợ')}
      hint={t('Số còn nợ tự giảm khi bạn nhập khoản Trả nợ có tên chủ nợ trong ghi chú (phí và lãi không tính). Tiền trả được tới hạn = số dự kiến còn cuối kỳ này + thu trừ chi và tiết kiệm theo ngân sách của các kỳ tới hạn.')}
      right={<IconAction label={t('Thêm nợ hoặc tích luỹ')} kind="tint" onClick={() => onEdit({})} data-debt-add=""><Plus size={20} strokeWidth={2.4} aria-hidden="true" /></IconAction>}
    >
      <div data-debt-card="">
        {none ? (
          <p className="pb-1 text-[13.5px] leading-snug text-muted">{t('Ghi các khoản đang nợ để biết còn bao nhiêu và tới hạn có trả đủ không.')}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <StatBtn name="debt-total" onClick={onRepay} label={t('Còn nợ')} value={<Money v={v.total} zero="0" />} sub={v.due ? t('còn {n} ngày', { n: Math.max(0, diffDays(v.due, today)) }) : undefined} />
              <StatBtn name="asset-total" label={t('Tích luỹ')} value={<Money v={v.assetTotal} tone="save" zero="0" />} />
            </div>
            {v.due && v.gap > 0 && <Verdict tone="warn" name="debt">{t('Theo ngân sách, tới {d} còn thiếu {x}.', { d: fmtDM(v.due), x: fmt(v.gap) })}</Verdict>}
            {v.due && v.gap <= 0 && <Verdict tone="ok" name="debt">{t('Theo ngân sách, tới {d} trả đủ, còn dư {x}.', { d: fmtDM(v.due), x: fmt(-v.gap, '0') })}</Verdict>}
            {v.due && v.undated > 0 && <p className="mt-1.5 px-1 text-[12px] text-muted" data-k="undated">{t('Chưa tính {x} chưa ghi hạn trả.', { x: fmt(v.undated) })}</p>}
            {v.noPlan.length > 0 && <p className="mt-1.5 px-1 text-[12px] text-muted">{t('Chưa có ngân sách: {p}.', { p: v.noPlan.map((p) => t(periodLabel(p))).join(', ') })}</p>}
            {!v.due && v.total > 0 && <p className="mt-1.5 px-1 text-[12px] text-muted">{t('Thêm hạn trả để app tính tới hạn còn thiếu bao nhiêu.')}</p>}
            <ul className="mt-2 divide-y divide-slate-900/[.06] overflow-hidden rounded-2xl bg-white/70 ring-1 ring-slate-900/[.05]">
              {v.rows.map(({ b, left, paid }) => (
                <li key={b.id} data-balance={b.name}>
                  <button type="button" onClick={() => onEdit({ b, amount: left })} aria-label={t('Sửa {n}', { n: b.name })} className={rowCls}>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[14px] font-semibold text-ink">{b.name}</span>
                      <span className="block text-[12px] text-muted">
                        {left === 0 ? t('đã trả xong') : b.due ? t('hạn {d}', { d: fmtDate(b.due) }) : t('chưa có hạn')}
                        {left > 0 && paid > 0 && <> · {t('đã trả {x}', { x: fmtK(paid) })}</>}
                      </span>
                    </span>
                    <span className="shrink-0 font-display text-[15px] font-bold text-ink"><Money v={left} zero="0" /></span>
                    <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                  </button>
                </li>
              ))}
              {v.assets.map((b) => (
                <li key={b.id} data-balance={b.name}>
                  <button type="button" onClick={() => onEdit({ b, amount: b.amount })} aria-label={t('Sửa {n}', { n: b.name })} className={rowCls}>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[14px] font-semibold text-ink">{b.name}</span>
                      <span className="block text-[12px] text-muted">{t('tích luỹ')}</span>
                    </span>
                    <span className="shrink-0 font-display text-[15px] font-bold"><Money v={b.amount} tone="save" zero="0" /></span>
                    <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}

/** Cửa sổ thêm / sửa một khoản nợ hoặc tích luỹ. Đặt NGOÀI khối Swap của trang. */
export function BalanceForm({ edit, onClose }: { edit: BalanceEdit | null; onClose: () => void }) {
  const { saveBalance, deleteBalance } = useApp();
  const [kind, setKind] = useState<Balance['kind']>('debt');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState<ISODate | ''>('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!edit) return;
    setKind(edit.b?.kind ?? 'debt'); setName(edit.b?.name ?? ''); setDue(edit.b?.due ?? ''); setErr('');
    setAmount(edit.b ? fmt(edit.amount, '0') : '');
  }, [edit]);
  const old = edit?.b;
  const save = () => {
    const n = parseAmount(amount);
    if (!name.trim()) { setErr(t('Nhập tên.')); return; }
    if (!Number.isFinite(n) || n < 0 || (n === 0 && !old)) { setErr(t('Nhập số tiền hợp lệ (vd 35k, 1.5tr, 35000)')); return; }
    saveBalance({ id: old?.id, kind, name: name.trim(), amount: n, due: kind === 'debt' ? due : '' });
    onClose();
  };
  return (
    <Modal
      open={!!edit} onClose={onClose} title={old ? t('Sửa {n}', { n: old.name }) : t('Thêm nợ hoặc tích luỹ')}
      footer={(
        <div className="flex w-full flex-col gap-2">
          {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700">{err}</p>}
          <div className="flex gap-2">
            {old && <Btn kind="danger" onClick={() => { if (confirm(t('Xoá "{n}"?', { n: old.name }))) { deleteBalance(old.id); onClose(); } }}><Trash2 size={16} aria-hidden="true" />{t('Xoá')}</Btn>}
            <Btn kind="primary" className="flex-1" onClick={save} data-balance-save="">{t('Lưu')}</Btn>
          </div>
        </div>
      )}
    >
      <form data-balance-form="" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="mb-3 flex justify-end"><Seg label={t('Loại')} value={kind} onChange={setKind} options={[{ id: 'debt', label: t('Đang nợ') }, { id: 'asset', label: t('Tích luỹ') }]} /></div>
        <Field label={kind === 'debt' ? t('Nợ ai') : t('Tên khoản tích luỹ')}>
          <input className={inputCls} value={name} maxLength={60} autoComplete="off" onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder={kind === 'debt' ? t('Ví dụ: Thẻ tín dụng') : t('Ví dụ: Vàng')} />
        </Field>
        <Field label={kind === 'debt' ? t('Còn nợ bao nhiêu') : t('Trị giá hiện tại')}>
          <input
            className={`${inputCls} text-right font-display font-bold tabular`} value={amount} inputMode="numeric" autoComplete="off" placeholder="0"
            onChange={(e) => { setAmount(e.target.value); setErr(''); }}
            onBlur={() => { const n = parseAmount(amount); if (Number.isFinite(n)) setAmount(fmt(n, '0')); }}
          />
        </Field>
        {kind === 'debt' && (
          <Field label={t('Hạn trả hết (tuỳ chọn)')}>
            <input type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
