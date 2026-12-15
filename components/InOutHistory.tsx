'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ReceiptText } from 'lucide-react';
import { Modal } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { toneClass, type Tone } from '@/lib/domain/tone';
import { WEEKDAY_LABEL, fmtDM, weekday, type ISODate } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

export type HistKey = 'income' | 'loan' | 'withdraw' | 'fixed' | 'flex' | 'repay' | 'deposit';

const GROUPS: Record<HistKey, { label: string; orders: readonly number[]; bar: string; tone: Tone }> = {
  income: { label: 'Thu nhập', orders: INCOME_ORDERS, bar: COLORS.income, tone: 'in' },
  loan: { label: 'Vay', orders: [ROLE.loanIn], bar: COLORS.loan, tone: 'loan' },
  withdraw: { label: 'Rút tiết kiệm', orders: [ROLE.withdraw], bar: COLORS.saving, tone: 'in' },
  fixed: { label: 'Chi cố định', orders: FIXED_ORDERS, bar: COLORS.fixed, tone: 'out' },
  flex: { label: 'Chi linh động', orders: FLEX_ORDERS, bar: COLORS.flex, tone: 'out' },
  repay: { label: 'Trả nợ', orders: [ROLE.repay], bar: COLORS.debt, tone: 'out' },
  deposit: { label: 'Gửi tiết kiệm', orders: [ROLE.deposit], bar: COLORS.saving, tone: 'save' },
};

interface Row { id: string; name: string; color: string; note: string; v: number }
interface Day { date: ISODate; total: number; rows: Row[] }

/**
 * Lịch sử theo ngày của MỘT hạng mục ở biểu đồ Dòng tiền (chạm vào dòng của biểu đồ để mở).
 * Ngày mới nhất ở trên; mỗi ngày có tổng + thanh tỉ lệ.
 */
export function InOutHistory({ open, onClose, model, from, to, today }: {
  open: HistKey | null; onClose: () => void; model: Model; from: ISODate; to: ISODate; today: ISODate;
}) {
  // Giữ nhóm cuối cùng để khung không đổi nội dung trong lúc đóng
  const [last, setLast] = useState<HistKey>('income');
  useEffect(() => { if (open) setLast(open); }, [open]);
  const key = open ?? last;

  const list = useMemo<Day[]>(() => {
    const names = new Set(GROUPS[key].orders.map((o) => model.name(o)));
    const byDay = new Map<ISODate, Day>();
    for (const x of model.txs) {
      if (x.date < from) continue;
      if (x.date > to) break;
      if (!names.has(x.category)) continue;
      const c = model.byName.get(x.category);
      const d = byDay.get(x.date) ?? { date: x.date, total: 0, rows: [] };
      d.total += x.amount;
      d.rows.push({ id: x.id, name: x.category, color: c?.color ?? '#999', note: x.note, v: x.amount });
      byDay.set(x.date, d);
    }
    return [...byDay.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [model, from, to, key]);

  const g = GROUPS[key];
  const total = list.reduce((s, d) => s + d.total, 0);
  const count = list.reduce((s, d) => s + d.rows.length, 0);
  const peak = list.reduce<Day | null>((b, d) => (!b || d.total > b.total ? d : b), null);
  const maxAbs = Math.max(1, ...list.map((d) => d.total));
  const money = (v: number, cls = '') => <span className={`amt ${toneClass(v, g.tone)} ${cls}`}>{fmt(v, '0')}</span>;

  return (
    <Modal open={!!open} onClose={onClose} wide fixedHeight title={`${t('Lịch sử theo ngày')} · ${t(g.label)}`}>
      <dl className="mt-3 grid grid-cols-3 gap-2" data-hist={key}>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Tổng kỳ')}</dt>
          <dd className="mt-0.5 font-display text-[15.5px] font-bold" data-k="hist-total">{money(total)}</dd>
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
                <span className="shrink-0 text-[14px] font-bold">{money(d.total)}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-900/[.06]" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${Math.max(4, (d.total / maxAbs) * 100)}%`, background: g.bar }} />
              </div>
              <ul className="mt-1.5 divide-y divide-slate-900/[.06]">
                {d.rows.map((r) => (
                  <li key={r.id} className="flex items-start gap-2.5 py-2">
                    <i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />
                    <div className="min-w-0 flex-1 leading-snug">
                      <div className="text-[13.5px] font-semibold text-ink">{r.name}</div>
                      {r.note && <div className="break-words text-[12.5px] text-ink-2">{r.note}</div>}
                    </div>
                    <span className="shrink-0 text-[13.5px] font-bold">{money(r.v)}</span>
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
