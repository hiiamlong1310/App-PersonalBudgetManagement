'use client';
import { ArrowDown, ArrowUp, ListOrdered, RotateCcw } from 'lucide-react';
import { Card } from '@/components/ui';
import type { Category } from '@/lib/domain/types';
import { byQuickOrder, QUICK_ORDER_DEFAULT, setQuickOrder, useQuickOrder } from '@/lib/prefs';
import { cn, t } from '@/lib/i18n';
import { useApp } from '@/lib/storage/store';

/** Xếp hạng danh mục theo mức hay dùng: quyết định thứ tự các ô trong Nhập nhanh (riêng từng thiết bị). */
export function QuickOrderCard() {
  const { data } = useApp();
  const rank = useQuickOrder();
  const lists = [
    { key: 'out', title: t('Tiền ra'), cats: byQuickOrder(data.categories.filter((c) => c.flow === 'out'), rank) },
    { key: 'in', title: t('Tiền vào'), cats: byQuickOrder(data.categories.filter((c) => c.flow === 'in'), rank) },
  ];
  // Lưu thứ tự đầy đủ của cả hai nhóm (chi trước, thu sau) để lần sau không lệch
  const save = (out: Category[], inn: Category[]) => setQuickOrder([...out, ...inn].map((c) => c.order));
  const move = (key: string, i: number, d: -1 | 1) => {
    const L = lists.map((l) => [...l.cats]);
    const a = L[key === 'out' ? 0 : 1];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    save(L[0], L[1]);
  };
  const isDefault = lists.every((l) => l.cats.map((c) => c.order).join() === byQuickOrder(l.cats, QUICK_ORDER_DEFAULT).map((c) => c.order).join());
  return (
    <Card
      className="mb-4" title={t('Thứ tự danh mục trong Nhập nhanh')} icon={ListOrdered}
      hint={t('Xếp danh mục hay dùng lên đầu để chọn cho nhanh. Lưu riêng trên thiết bị này.')}
      right={(
        <button
          type="button" onClick={() => setQuickOrder(null)} disabled={isDefault} data-quick-reset=""
          aria-label={t('Đặt lại theo đề xuất')} title={t('Đặt lại theo đề xuất')}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-800 ring-1 ring-slate-900/10 transition hover:bg-slate-50 active:scale-90 disabled:opacity-40"
        ><RotateCcw size={18} aria-hidden="true" /></button>
      )}
    >
      <div className="grid gap-4 md:grid-cols-2">
        {lists.map((l) => (
          <section key={l.key} aria-label={l.title}>
            <h3 className="mb-1.5 text-[13px] font-semibold text-ink-2">{l.title}</h3>
            <ol className="divide-y divide-slate-900/[.06] overflow-hidden rounded-2xl bg-white/75 ring-1 ring-slate-900/[.06]">
              {l.cats.map((c, i) => (
                <li key={c.order} data-qo={c.name} className="flex items-center gap-2.5 py-1 pl-3 pr-1.5">
                  <span className="w-5 shrink-0 text-center font-display text-[13px] font-bold tabular text-faint">{i + 1}</span>
                  <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{cn(c.name)}</span>
                  <button type="button" onClick={() => move(l.key, i, -1)} disabled={i === 0} aria-label={t('Đưa {x} lên', { x: cn(c.name) })} className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30"><ArrowUp size={18} aria-hidden="true" /></button>
                  <button type="button" onClick={() => move(l.key, i, 1)} disabled={i === l.cats.length - 1} aria-label={t('Đưa {x} xuống', { x: cn(c.name) })} className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition hover:bg-slate-900/[.05] active:scale-90 disabled:opacity-30"><ArrowDown size={18} aria-hidden="true" /></button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Card>
  );
}
