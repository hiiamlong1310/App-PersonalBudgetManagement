'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ReceiptText } from 'lucide-react';
import { Modal } from '@/components/ui';
import { INCOME_ORDERS, ROLE, SPEND_ORDERS } from '@/lib/domain/categories';
import { WEEKDAY_LABEL, fmtDM, weekday, type ISODate } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

export type HistKey = 'income' | 'spend' | 'repay' | 'saving';

const GROUPS: { id: HistKey; label: string; orders: readonly number[]; bar: string }[] = [
  { id: 'income', label: 'Thu nhập', orders: INCOME_ORDERS, bar: '#059669' },
  { id: 'spend', label: 'Chi tiêu', orders: SPEND_ORDERS, bar: '#ef4444' },
  { id: 'repay', label: 'Trả nợ', orders: [ROLE.repay], bar: '#64748b' },
  { id: 'saving', label: 'Tiết kiệm', orders: [ROLE.deposit, ROLE.withdraw], bar: '#2563eb' },
];

interface Row { id: string; name: string; color: string; note: string; v: number; kind?: 'deposit' | 'withdraw' }
interface Day { date: ISODate; total: number; rows: Row[] }

/**
 * Lịch sử theo ngày của một khúc cột ở thẻ Thu – Chi kỳ. Mở bằng cách chạm vào khúc cột;
 * đổi nhóm ngay trong cửa sổ để so sánh. Ngày mới nhất ở trên; mỗi ngày có tổng + thanh tỉ lệ.
 */
export function InOutHistory({ open, onClose, model, from, to, today }: {
  open: HistKey | null; onClose: () => void; model: Model; from: ISODate; to: ISODate; today: ISODate;
}) {
  const [key, setKey] = useState<HistKey>('income');
  useEffect(() => { if (open) setKey(open); }, [open]);

  const days = useMemo(() => {
    const out: Record<HistKey, Day[]> = { income: [], spend: [], repay: [], saving: [] };
    for (const g of GROUPS) {
      const names = new Set(g.orders.map((o) => model.name(o)));
      const byDay = new Map<ISODate, Day>();
      for (const x of model.txs) {
        if (x.date < from) continue;
        if (x.date > to) break;
        if (!names.has(x.category)) continue;
        const c = model.byName.get(x.category);
        const withdraw = c?.order === ROLE.withdraw;
        const v = withdraw ? -x.amount : x.amount;
        const d = byDay.get(x.date) ?? { date: x.date, total: 0, rows: [] };
        d.total += v;
        d.rows.push({ id: x.id, name: x.category, color: c?.color ?? '#999', note: x.note, v, kind: g.id === 'saving' ? (withdraw ? 'withdraw' : 'deposit') : undefined });
        byDay.set(x.date, d);
      }
      out[g.id] = [...byDay.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
    }
    return out;
  }, [model, from, to]);

  const g = GROUPS.find((x) => x.id === key)!;
  const list = days[key];
  const total = list.reduce((s, d) => s + d.total, 0);
  const count = list.reduce((s, d) => s + d.rows.length, 0);
  const peak = list.reduce<Day | null>((b, d) => (!b || Math.abs(d.total) > Math.abs(b.total) ? d : b), null);
  const maxAbs = Math.max(1, ...list.map((d) => Math.abs(d.total)));
  const signed = (v: number) => `${v < 0 ? '−' : ''}${fmt(Math.abs(v), '0')}`;

  return (
    <Modal open={!!open} onClose={onClose} wide fixedHeight title={t('Lịch sử theo ngày')}>
      <div className="sticky top-0 z-10 -mx-5 bg-white/90 px-5 pb-2 pt-1 backdrop-blur-md">
      <div role="radiogroup" aria-label={t('Nhóm')} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-900/[.05] p-1 ring-1 ring-inset ring-slate-900/[.04]">
        {GROUPS.map((x) => {
          const on = x.id === key;
          const sum = days[x.id].reduce((s, d) => s + d.total, 0);
          return (
            <button
              key={x.id} type="button" role="radio" aria-checked={on} onClick={() => setKey(x.id)} data-hist-tab={x.id}
              className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl px-1 py-1 text-center leading-tight transition-[background-color,color,box-shadow] duration-200 ${on ? 'bg-white text-ink shadow-[0_1px_3px_rgba(15,23,42,.12)]' : 'text-muted hover:text-ink'}`}
            >
              <span className="text-[12.5px] font-semibold">{t(x.label)}</span>
              <span className="amt mt-0.5 text-[11.5px] font-bold">{signed(sum)}</span>
            </button>
          );
        })}
      </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2" data-hist={key}>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Tổng kỳ')}</dt>
          <dd className="amt mt-0.5 font-display text-[15.5px] font-bold text-ink" data-k="hist-total">{signed(total)}</dd>
        </div>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Số khoản')}</dt>
          <dd className="amt mt-0.5 font-display text-[15.5px] font-bold text-ink" data-k="hist-count">{count}</dd>
        </div>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Ngày cao nhất')}</dt>
          <dd className="mt-0.5 font-display text-[15.5px] font-bold text-ink">{peak ? fmtDM(peak.date) : '–'}</dd>
        </div>
      </dl>

      {list.length === 0 ? (
        <p className="mt-6 pb-4 text-center text-[14px] text-muted" data-k="hist-empty">{t('Chưa có khoản nào trong kỳ này.')}</p>
      ) : (
        <ol className="mt-3 space-y-2.5" aria-label={t('Lịch sử theo ngày')}>
          {list.map((d) => (
            <li key={d.date} data-hist-day={d.date} className="rounded-2xl bg-white/70 px-3 pb-2 pt-2.5 ring-1 ring-slate-900/[.05]">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[14px] font-bold text-ink">
                  {WEEKDAY_LABEL[weekday(d.date)]} · {fmtDM(d.date)}
                  {d.date === today && <span className="ml-2 rounded-full bg-brand-600/10 px-2 py-0.5 text-[11.5px] font-semibold text-brand-700">{t('Hôm nay')}</span>}
                </h3>
                <span className="amt shrink-0 text-[14px] font-bold text-ink">{signed(d.total)}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-900/[.06]" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${Math.max(4, (Math.abs(d.total) / maxAbs) * 100)}%`, background: g.bar }} />
              </div>
              <ul className="mt-1.5 divide-y divide-slate-900/[.06]">
                {d.rows.map((r) => (
                  <li key={r.id} className="flex items-start gap-2.5 py-2">
                    <i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />
                    <div className="min-w-0 flex-1 leading-snug">
                      <div className="text-[13.5px] font-semibold text-ink">{r.kind ? `${r.kind === 'deposit' ? t('Gửi') : t('Rút')} · ` : ''}{r.name}</div>
                      {r.note && <div className="break-words text-[12.5px] text-ink-2">{r.note}</div>}
                    </div>
                    <span className="amt shrink-0 text-[13.5px] font-bold text-ink">{signed(r.v)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 flex flex-wrap gap-2 pb-1">
        <Link href="/nhat-ky/" onClick={onClose} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-ink ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-[.98]">
          <ReceiptText size={16} aria-hidden="true" />{t('Mở Nhật ký')}
        </Link>
      </div>
    </Modal>
  );
}
