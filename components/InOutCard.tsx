'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Scale } from 'lucide-react';
import { InOutHistory, type HistKey } from '@/components/InOutHistory';
import { Card } from '@/components/ui';
import type { ISODate } from '@/lib/domain/dates';
import type { Model } from '@/lib/domain/model';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

const H = 220; // chiều cao vùng cột (px)
const MIN = 38; // khúc khác 0 luôn đủ cao để in tên + số bên trong

/**
 * Thu – Chi kỳ: 2 cột so sánh.
 * Trái: Thu nhập. Phải: Chi tiêu + Trả nợ + Tiết kiệm (gửi − rút) chồng lên nhau.
 * Khung nét đứt = phần chênh giữa 2 cột: nằm trên cột phải khi thu còn dư (xanh),
 * trên cột trái khi chi + trả nợ + tiết kiệm vượt thu nhập (đỏ, phần lấy từ số dư đầu kỳ / tiền vay).
 * Số "Chênh lệch" ở góc thẻ giữ quy tắc cũ: thu − chi & trả nợ, xanh khi dương, còn lại đỏ.
 */
export function InOutCard({ income, spend, repay, saving, model, from, to, today }: {
  income: number; spend: number; repay: number; saving: number; model: Model; from: ISODate; to: ISODate; today: ISODate;
}) {
  const [hist, setHist] = useState<HistKey | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const out = spend + repay;
  const gap = income - out;
  const save = Math.max(0, saving);
  const used = out + save;
  const left = income - used;
  const empty = income === 0 && used === 0;
  const max = Math.max(income, used, 1);
  const h = (v: number) => (v <= 0 ? 0 : Math.max(MIN, (v / max) * H));
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const money = (v: number) => `${sign(v)}${fmt(Math.abs(v), '0')}`;
  const gapCls = empty ? 'text-ink-2' : gap > 0 ? 'text-[var(--money-in)]' : 'text-[var(--money-out)]';
  const incH = h(income);
  const usedH = h(spend) + h(repay) + h(save);
  const diffH = Math.max(Math.abs(incH - usedH), 30);
  const tallest = Math.max(incH + (left < 0 && !empty ? diffH : 0), usedH + (left > 0 && !empty ? diffH : 0), 40);

  const Seg = ({ v, k, name, cls, h: key }: { v: number; k: string; name: string; cls: string; h: HistKey }) => (v > 0 ? (
    <button
      type="button" onClick={() => setHist(key)} data-seg={key}
      aria-label={t('Xem lịch sử {n} theo ngày, {v}', { n: name, v: fmt(v, '0') })}
      className={`flex w-full touch-manipulation flex-col items-center justify-center overflow-hidden px-1 text-center leading-tight transition-[filter] duration-150 hover:brightness-105 active:brightness-90 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white ${cls}`}
      style={{ height: h(v) }}
    >
      <span className="text-[11.5px] font-semibold opacity-90">{name}</span>
      <span className="amt text-[13px] font-bold" data-k={k}>{fmt(v)}</span>
    </button>
  ) : <span className="sr-only" data-k={k}>0</span>);

  const Diff = ({ col }: { col: 'in' | 'out' }) => {
    if (empty || left === 0) return null;
    const surplus = left > 0;
    if ((col === 'out') !== surplus) return null;
    return (
      <div
        className={`flex w-full flex-col items-center justify-center rounded-t-2xl border-2 border-b-0 border-dashed text-center leading-tight ${surplus ? 'border-emerald-500/70 bg-emerald-50/80 text-[var(--money-in)]' : 'border-red-500/70 bg-red-50/80 text-[var(--money-out)]'}`}
        style={{ height: diffH }}
      >
        <span className="text-[11.5px] font-semibold">{surplus ? t('Còn dư') : t('Vượt thu nhập')}</span>
        <span className="amt text-[13px] font-bold" data-k="left">{money(left)}</span>
      </div>
    );
  };

  return (
    <>
    <Card
      title={t('Thu – Chi kỳ')} icon={Scale}
      right={<span className={`amt font-display text-[15px] font-bold ${gapCls}`}>{t('Chênh lệch')} <span data-k="gap">{money(gap)}</span></span>}
      hint={t('Cột trái: thu nhập (Lương + Tăng ca & thưởng + Thu khác). Cột phải: chi tiêu + trả nợ + tiết kiệm (gửi − rút tiết kiệm). Khung nét đứt: xanh = thu nhập còn dư; đỏ = đã chi, trả nợ và tiết kiệm nhiều hơn thu nhập (phần này lấy từ số dư đầu kỳ hoặc tiền vay). "Chênh lệch" ở góc = thu − chi & trả nợ: xanh khi thu vẫn nhiều hơn, còn lại đỏ. Chạm vào một khúc cột để xem lịch sử các khoản theo ngày.')}
    >
      <div data-inout={empty ? 'empty' : gap > 0 ? 'in' : 'out'}>
        <div
          className="mx-auto flex max-w-[520px] items-end gap-4 border-b border-slate-900/10 px-1 pt-4" style={{ height: tallest + 16 }} role="group"
          aria-label={t('Thu nhập {a}; chi tiêu {b}, trả nợ {c}, tiết kiệm {e}; còn dư {d}', { a: fmt(income, '0'), b: fmt(spend, '0'), c: fmt(repay, '0'), e: fmt(save, '0'), d: money(left) })}
        >
          <div className="flex flex-1 flex-col justify-end">
            <Diff col="in" />
            <div className={`grow-y w-full overflow-hidden ${left < 0 && !empty ? '' : 'rounded-t-2xl'}`}>
              <Seg v={income} k="income" h="income" name={t('Thu nhập')} cls="bg-gradient-to-b from-emerald-400 to-emerald-600 text-white" />
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-end">
            <Diff col="out" />
            <div className={`grow-y w-full overflow-hidden ${left > 0 ? '' : 'rounded-t-2xl'}`}>
              <Seg v={save} k="saving" h="saving" name={t('Tiết kiệm')} cls="bg-gradient-to-b from-sky-400 to-blue-600 text-white" />
              <Seg v={repay} k="repay" h="repay" name={t('Trả nợ')} cls="bg-slate-500 text-white" />
              <Seg v={spend} k="spend" h="spend" name={t('Chi tiêu')} cls="bg-gradient-to-b from-rose-400 to-red-500 text-white" />
            </div>
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-[520px] text-center text-[12px] text-muted">{t('Chạm vào một khúc cột để xem lịch sử theo ngày')}</p>
        <div className="mx-auto mt-1.5 flex max-w-[520px] gap-4 px-1 text-center text-[12.5px] font-semibold leading-tight text-ink-2">
          <div className="flex-1">
            {t('Thu nhập')}
            <div className="amt amt-in mt-0.5 font-display text-[15px] font-bold">{fmt(income, '0')}</div>
          </div>
          <div className="flex-1">
            {t('Chi, trả nợ & tiết kiệm')}
            <div className="amt mt-0.5 font-display text-[15px] font-bold text-ink">{fmt(used, '0')}</div>
            <span className="sr-only" data-k="out">{fmt(out, '0')}</span>
          </div>
        </div>
      </div>
    </Card>
    {/* Gắn vào body: thẻ kính (backdrop-filter) và khối Swap (transform) đều nhốt phần tử `fixed` bên trong */}
    {host && createPortal(<InOutHistory open={hist} onClose={() => setHist(null)} model={model} from={from} to={to} today={today} />, host)}
    </>
  );
}
