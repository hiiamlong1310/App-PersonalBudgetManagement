'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ReceiptText } from 'lucide-react';
import { actionCls, Modal } from '@/components/ui';
import { COLORS, FIXED_ORDERS, FLEX_ORDERS, INCOME_ORDERS, ROLE } from '@/lib/domain/categories';
import { toneClass, type Tone } from '@/lib/domain/tone';
import { WEEKDAY_LABEL, fmtDM, weekday, type ISODate } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { fmt } from '@/lib/format';
import { cn, t } from '@/lib/i18n';

export type HistGroup = 'income' | 'loan' | 'withdraw' | 'fixed' | 'flex' | 'repay' | 'deposit' | 'holdIn' | 'holdOut' | 'all';
/** Một nhóm của biểu đồ Dòng tiền, hoặc MỘT danh mục (`c<order>`). */
export type HistKey = HistGroup | `c${number}`;
interface Spec { label: string; orders: readonly number[]; bar: string; tone: Tone | 'signed' }

const GROUPS: Record<HistGroup, Spec> = {
  income: { label: 'Thu nhập', orders: INCOME_ORDERS, bar: COLORS.income, tone: 'in' },
  loan: { label: 'Vay', orders: [ROLE.loanIn], bar: COLORS.loan, tone: 'loan' },
  withdraw: { label: 'Rút tiết kiệm', orders: [ROLE.withdraw], bar: COLORS.saving, tone: 'in' },
  fixed: { label: 'Chi cố định', orders: FIXED_ORDERS, bar: COLORS.fixed, tone: 'out' },
  flex: { label: 'Chi linh động', orders: FLEX_ORDERS, bar: COLORS.flex, tone: 'out' },
  repay: { label: 'Trả nợ', orders: [ROLE.repay], bar: COLORS.debt, tone: 'out' },
  deposit: { label: 'Gửi tiết kiệm', orders: [ROLE.deposit], bar: COLORS.saving, tone: 'save' },
  holdIn: { label: 'Nhận giữ hộ', orders: [ROLE.holdIn], bar: COLORS.hold, tone: 'loan' },
  holdOut: { label: 'Trả giữ hộ', orders: [ROLE.holdOut], bar: COLORS.hold, tone: 'out' },
  // Mọi khoản làm tiền của mình thay đổi (không có tiền giữ hộ): vào là số dương, ra là số âm
  all: { label: 'Tiền của bạn', orders: [...INCOME_ORDERS, ROLE.loanIn, ROLE.withdraw, ...FIXED_ORDERS, ...FLEX_ORDERS, ROLE.repay, ROLE.deposit], bar: '#64748b', tone: 'signed' },
};

function spec(key: HistKey, model: Model): Spec {
  if (key.startsWith('c')) {
    const o = Number(key.slice(1));
    return { label: model.label(o), orders: [o], bar: model.color(o), tone: (INCOME_ORDERS as readonly number[]).includes(o) ? 'in' : 'out' };
  }
  return GROUPS[key as HistGroup];
}

interface Row { id: string; name: string; color: string; note: string; v: number }
interface Day { date: ISODate; total: number; rows: Row[] }

/**
 * Lịch sử theo ngày của MỘT hạng mục ở biểu đồ Dòng tiền (chạm vào dòng của biểu đồ để mở).
 * Ngày mới nhất ở trên; mỗi ngày có tổng + thanh tỉ lệ.
 */
export function InOutHistory({ open, onClose, model, from, to, today, ends }: {
  open: HistKey | null; onClose: () => void; model: Model; from: ISODate; to: ISODate; today: ISODate;
  /** Số dư cuối từng ngày: hiện cạnh ngày khi xem “Tiền của bạn”. */
  ends?: ReadonlyMap<ISODate, number>;
}) {
  // Giữ nhóm cuối cùng để khung không đổi nội dung trong lúc đóng
  const [last, setLast] = useState<HistKey>('income');
  useEffect(() => { if (open) setLast(open); }, [open]);
  const key = open ?? last;

  const list = useMemo<Day[]>(() => {
    const s = spec(key, model);
    const names = new Set(s.orders.map((o) => model.name(o)));
    const byDay = new Map<ISODate, Day>();
    for (const x of model.txs) {
      if (x.date < from) continue;
      if (x.date > to) break;
      if (!names.has(x.category)) continue;
      const c = model.byName.get(x.category);
      const d = byDay.get(x.date) ?? { date: x.date, total: 0, rows: [] };
      const v = s.tone === 'signed' && c?.flow === 'out' ? -x.amount : x.amount;
      d.total += v;
      d.rows.push({ id: x.id, name: x.category, color: c?.color ?? '#999', note: x.note, v });
      byDay.set(x.date, d);
    }
    return [...byDay.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [model, from, to, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const g = spec(key, model);
  const total = list.reduce((s, d) => s + d.total, 0);
  const count = list.reduce((s, d) => s + d.rows.length, 0);
  const peak = list.reduce<Day | null>((b, d) => (!b || Math.abs(d.total) > Math.abs(b.total) ? d : b), null);
  const maxAbs = Math.max(1, ...list.map((d) => Math.abs(d.total)));
  const money = (v: number, cls = '') => <span className={`amt ${toneClass(v, g.tone)} ${cls}`}>{fmt(v, '0')}</span>;

  return (
    <Modal open={!!open} onClose={onClose} wide fixedHeight title={`${t('Lịch sử theo ngày')} · ${key.startsWith('c') ? g.label : t(g.label)}`}>
      <dl className="mt-3 grid grid-cols-[1.45fr_.85fr_1fr] gap-2" data-hist={key}>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Tổng kỳ')}</dt>
          <dd className="mt-0.5 font-display text-[15.5px] font-bold" data-k="hist-total">{money(total)}</dd>
        </div>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{t('Số khoản')}</dt>
          <dd className="amt mt-0.5 font-display text-[15.5px] font-bold text-ink" data-k="hist-count">{count}</dd>
        </div>
        <div className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
          <dt className="text-[12px] font-medium text-muted">{g.tone === 'signed' ? t('Ngày biến động nhất') : t('Ngày cao nhất')}</dt>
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
                <div className="h-full rounded-full" style={{ width: `${Math.max(4, (Math.abs(d.total) / maxAbs) * 100)}%`, background: g.bar }} />
              </div>
              {key === 'all' && ends?.has(d.date) && <p className="mt-1 text-[12px] text-muted" data-day-end="">{t('Cuối ngày còn {x}', { x: fmt(ends.get(d.date), '0') })}</p>}
              <ul className="mt-1.5 divide-y divide-slate-900/[.06]">
                {d.rows.map((r) => (
                  <li key={r.id} className="flex items-start gap-2.5 py-2">
                    <i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />
                    <div className="min-w-0 flex-1 leading-snug">
                      <div className="text-[13.5px] font-semibold text-ink">{cn(r.name)}</div>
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
        <Link href="/nhat-ky/" onClick={onClose} aria-label={t('Mở Nhật ký')} title={t('Mở Nhật ký')} className={actionCls()}>
          <ReceiptText size={19} aria-hidden="true" />
        </Link>
      </div>
    </Modal>
  );
}
