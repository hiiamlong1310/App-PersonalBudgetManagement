'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CalendarDays, OctagonAlert, ReceiptText, TriangleAlert } from 'lucide-react';
import { DailyChart, type Range } from '@/components/charts/DailyChart';
import { Money, Modal } from '@/components/ui';
import type { Advice } from '@/lib/domain/advice';
import { FLEX_ORDERS, ROLE } from '@/lib/domain/categories';
import { dailySeries } from '@/lib/domain/daily';
import { diffDays } from '@/lib/domain/dates';
import { periodStart } from '@/lib/domain/period';
import { isCal, type TodayReport } from '@/lib/domain/today';
import { fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';
import { adviceText } from './AdviceList';
import { useQuick } from './Shell';

const pct = (x: number) => Math.round(x * 100);

/**
 * Vì sao có cảnh báo: câu giải thích bằng số + biểu đồ chi theo ngày chỉ của danh mục bị cảnh báo
 * (cảnh báo chung "chi vượt kế hoạch" thì xem cả chi linh động).
 */
export function AdviceDetail({ advice, report: d, onClose, onLeave }: { advice: Advice | null; report: TodayReport; onClose: () => void; onLeave: () => void }) {
  const { model } = useApp();
  const { openCalendar } = useQuick();
  const [range, setRange] = useState<Range>('7');
  // Giữ nội dung trong lúc khung đang trượt xuống
  const [last, setLast] = useState<Advice | null>(advice);
  useEffect(() => { if (advice) { setLast(advice); setRange('7'); } }, [advice]);
  const a = advice ?? last;

  const view = useMemo(() => {
    if (!a) return null;
    const p = d.period;
    const o = a.order;
    if (o === undefined) {
      const budget = FLEX_ORDERS.reduce((s, x) => s + model.effBudget(p, x), 0);
      return { orders: FLEX_ORDERS, points: dailySeries(model, p, FLEX_ORDERS, budget, d.date, 'even'), budget, spent: model.sum(FLEX_ORDERS, d.start, d.date), row: undefined };
    }
    const row = d.rows.find((r) => r.order === o);
    const budget = model.effBudget(p, o);
    const pace = o === ROLE.special ? undefined : row && isCal(row.kind) ? 'calendar' : 'even';
    const spent = o === ROLE.special ? model.sum(o, periodStart(p), d.date) : model.sum(o, d.start, d.date);
    return { orders: [o], points: dailySeries(model, p, [o], budget, d.date, pace), budget, spent, row };
  }, [a, d, model]);

  if (!a || !view) return null;
  const bad = a.tone === 'bad';
  const Icon = bad ? OctagonAlert : TriangleAlert;
  const r = view.row;
  const name = a.order !== undefined ? model.name(a.order) : undefined;

  const why = ((): string => {
    switch (a.kind) {
      case 'over-today': return t('Hôm nay được chi {h}, đã chi {i}.', { h: fmtK(r?.H ?? 0), i: fmtK(r?.I ?? 0) });
      case 'off-plan': return t('Hôm nay không có lịch cho khoản này nhưng đã chi {i}. Ngày không đánh dấu ở Lịch thì được chi 0.', { i: fmtK(r?.I ?? 0) });
      case 'empty': return t('Ngân sách kỳ {c} đã dùng hết trước hôm nay.', { c: fmtK(view.budget) });
      case 'over-period': return t('Ngân sách kỳ {c}, đã chi {s} → vượt {x}.', { c: fmtK(view.budget), s: fmtK(view.spent), x: fmtK(Math.max(0, view.spent - view.budget)) });
      case 'unscheduled': return t('Còn {x} nhưng chưa đánh dấu ngày nào ở Lịch, nên hôm nay được chi 0.', { x: fmtK(a.amount ?? 0) });
      case 'special': return t('Đã chi Dịp đặc biệt nhiều hơn quỹ cộng dồn {x}.', { x: fmtK(a.amount ?? 0) });
      case 'over-plan': return t('Các khoản chi vượt ngân sách (cố định, linh động, trả nợ) cộng lại {x}, nên tiết kiệm dự kiến cuối kỳ còn {y} thay vì {z}.', { x: fmtK(a.amount ?? 0), y: fmtK(d.projectedSaving), z: fmtK(d.planSaving) });
      case 'fast': {
        const used = r && r.C > 0 ? r.Dt / r.C : 0;
        const v = { u: pct(used), e: pct(used - (a.gap ?? 0)), x: fmtK(a.level ?? 0), k: fmtK(a.plan ?? 0), a: diffDays(d.date, d.start), n: diffDays(d.end, d.start) + 1 };
        return a.per === 'time'
          ? t('Trước hôm nay đã dùng {u}% ngân sách kỳ, theo số lần đã qua lẽ ra là {e}%. Từ nay còn {x}/lần (kế hoạch {k}/lần).', v)
          : t('Sau {a}/{n} ngày đã dùng {u}% ngân sách kỳ, nhịp đều là {e}%. Từ nay còn {x}/ngày (kế hoạch {k}/ngày).', v);
      }
    }
  })();

  const stats: [string, ReactNode][] = a.order === undefined
    ? [[t('Tiết kiệm kế hoạch'), <Money key="p" v={d.planSaving} tone="signed" />], [t('Chi vượt'), <Money key="o" v={d.overPlan} tone="out" />], [t('Dự kiến'), <Money key="s" v={d.projectedSaving} tone="signed" />]]
    : [[a.order === ROLE.special ? t('Quỹ kỳ này') : t('Ngân sách kỳ'), <Money key="b" v={view.budget} />], [t('Đã chi'), <Money key="s" v={view.spent} tone="out" />], [t('Còn lại'), <Money key="l" v={view.budget - view.spent} />]];

  return (
    <Modal
      open={!!advice} onClose={onClose} wide
      title={<span className="inline-flex items-center gap-2">{a.color && <i className="h-3 w-3 rounded-full" style={{ background: a.color }} aria-hidden="true" />}{name ?? t('Vì sao có cảnh báo này?')}</span>}
    >
      <div className={`flex items-start gap-2.5 rounded-2xl px-3 py-2.5 text-[14px] font-semibold leading-snug ring-1 ring-inset ${bad ? 'bg-red-50/90 text-red-900 ring-red-200/80' : 'bg-amber-50/90 text-amber-950 ring-amber-200/80'}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden="true" className={`mt-px shrink-0 ${bad ? 'text-red-600' : 'text-amber-600'}`} />
        <span className="min-w-0">{adviceText(a)}</span>
      </div>
      <p className="mt-3 text-pretty text-[14px] leading-relaxed text-ink-2">{why}</p>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white/70 px-3 py-2 ring-1 ring-slate-900/[.05]">
            <dt className="text-[12px] font-medium text-muted">{k}</dt>
            <dd className="amt mt-0.5 font-display text-[15.5px] font-bold text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4">
        <DailyChart points={view.points} orders={view.orders} model={model} range={range} onRange={setRange} title={t('Chi theo ngày')} heading="h3" />
      </div>

      <div className="mt-4 flex flex-wrap gap-2 pb-1">
        {name && (
          <Link href={`/nhat-ky/?c=${encodeURIComponent(name)}`} onClick={onLeave} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-ink ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-[.98]">
            <ReceiptText size={16} aria-hidden="true" />{t('Xem các khoản chi')}
          </Link>
        )}
        {(a.kind === 'unscheduled' || a.kind === 'off-plan') && (
          <button type="button" onClick={() => { onLeave(); openCalendar(); }} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-ink ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-[.98]">
            <CalendarDays size={16} aria-hidden="true" />{t('Mở lịch')}
          </button>
        )}
      </div>
    </Modal>
  );
}
