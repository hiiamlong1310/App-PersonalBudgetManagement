'use client';
import type { ReactNode } from 'react';
import { ChevronRight, CircleCheck, TriangleAlert, WalletMinimal } from 'lucide-react';
import { BalanceLine } from '@/components/charts/BalanceLine';
import { Card, KV, Money } from '@/components/ui';
import { diffDays, fmtDM } from '@/lib/domain/dates';
import type { OwnReport } from '@/lib/domain/own';
import { fmt, fmtK } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Ô số bấm được: nhãn, số lớn, dòng phụ. */
export function StatBtn({ label, value, sub, onClick, name }: { label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void; name: string }) {
  const cls = 'min-w-0 rounded-2xl bg-white/70 px-3 py-2 text-left ring-1 ring-slate-900/[.05]';
  const body = (
    <>
      <span className="flex items-center justify-between gap-1 text-[12px] font-medium leading-tight text-muted">{label}{onClick && <ChevronRight size={14} className="shrink-0 text-faint" aria-hidden="true" />}</span>
      <span className="mt-0.5 block font-display text-[18px] font-bold leading-tight text-ink" data-k={name}>{value}</span>
      {sub && <span className="block text-[11.5px] leading-snug text-faint">{sub}</span>}
    </>
  );
  if (!onClick) return <div className={cls}>{body}</div>;
  return <button type="button" onClick={onClick} data-stat={name} className={`${cls} touch-manipulation transition hover:bg-white active:scale-[.98] focus-visible:outline-2 focus-visible:outline-brand-600`}>{body}</button>;
}

/** Một câu kết luận có biểu tượng: đỏ = cần xử lý ngay, vàng = sắp tới, xanh = ổn. */
export function Verdict({ tone, name, children }: { tone: 'bad' | 'warn' | 'ok'; name: string; children: ReactNode }) {
  const c = { bad: 'bg-red-50 text-red-800 ring-red-200', warn: 'bg-amber-50 text-amber-900 ring-amber-200', ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200' }[tone];
  const I = tone === 'ok' ? CircleCheck : TriangleAlert;
  return (
    <p data-verdict={name} data-tone={tone} className={`mt-2 flex items-start gap-2 rounded-2xl px-3 py-2 text-pretty text-[13.5px] font-semibold leading-snug ring-1 ring-inset ${c}`}>
      <I size={17} className="mt-px shrink-0" aria-hidden="true" /><span className="min-w-0">{children}</span>
    </p>
  );
}

/** Tiền của bạn đến ngày lương: còn bao nhiêu (trừ tiền giữ hộ), mỗi ngày tiêu được bao nhiêu, có đủ tới ngày lương không. */
export function OwnMoneyCard({ o, onAll, onFlex }: { o: OwnReport; onAll: () => void; onFlex: () => void }) {
  if (o.state === 'future') return null;
  const live = o.state === 'current';
  const early = o.runOut ? diffDays(o.payday, o.runOut) : 0;
  const verdict = () => {
    if (o.own < 0 && o.held > 0) return <Verdict tone="bad" name="own">{t('Bạn đang tiêu vào tiền giữ hộ: thiếu {x} so với {h} đang cầm.', { x: fmt(-o.own), h: fmt(o.held) })}</Verdict>;
    if (o.own < 0) return <Verdict tone="bad" name="own">{t('Sổ đang âm {x}. Kiểm tra xem có khoản thu nào chưa ghi.', { x: fmt(-o.own) })}</Verdict>;
    if (o.runOut && o.byPlan) return <Verdict tone="warn" name="own">{t('Tiêu đúng ngân sách thì hết tiền ngày {d}, trước ngày lương {n} ngày.', { d: fmtDM(o.runOut), n: early })}</Verdict>;
    if (o.runOut) return <Verdict tone="warn" name="own">{t('Tiêu {y} mỗi ngày như hiện nay thì hết tiền ngày {d}, trước ngày lương {n} ngày.', { y: fmtK(o.pace), d: fmtDM(o.runOut), n: early })}</Verdict>;
    return <Verdict tone="ok" name="own">{t('Đủ tới ngày lương {d}, dự kiến còn {x}.', { d: fmtDM(o.payday), x: fmt(o.end, '0') })}</Verdict>;
  };
  const steps: [string, ReactNode][] = [
    [t('Số dư sổ'), <Money key="b" v={o.book} zero="0" />],
    ...(o.held ? [[`− ${t('Đang giữ hộ')}`, <Money key="h" v={o.held} />] as [string, ReactNode]] : []),
    ...(o.booked ? [[`${o.booked > 0 ? '+' : '−'} ${t('Đã ghi cho ngày sau')}`, <Money key="k" v={Math.abs(o.booked)} />] as [string, ReactNode]] : []),
    ...(o.salaryDue ? [[`+ ${t('Lương chưa ghi')}`, <Money key="s" v={o.salaryDue} />] as [string, ReactNode]] : []),
    ...(o.fixedLeft ? [[`− ${t('Cố định còn phải trả')}`, <Money key="f" v={o.fixedLeft} />] as [string, ReactNode]] : []),
    ...(o.repayLeft ? [[`− ${t('Nợ còn phải trả')}`, <Money key="r" v={o.repayLeft} />] as [string, ReactNode]] : []),
    ...(o.saveLeft ? [[`− ${t('Tiết kiệm còn phải gửi')}`, <Money key="v" v={o.saveLeft} />] as [string, ReactNode]] : []),
    [`÷ ${t('Số ngày còn lại')}`, o.daysLeft],
  ];
  return (
    <Card
      className="mb-3" icon={WalletMinimal} title={live ? t('Tiền của bạn đến ngày lương') : t('Tiền của bạn theo ngày')}
      hint={live ? (
        <>
          <dl data-own-steps="">{steps.map(([k, v]) => <KV key={k} k={k} v={v} />)}<KV strong k={`= ${t('Mỗi ngày tiêu được')}`} v={<Money v={o.perDay} zero="0" />} /></dl>
          <p className="mt-1 px-2">{t('Dự báo: trả hết phần cố định và nợ, gửi đủ tiết kiệm theo kế hoạch, rồi mỗi ngày chi linh động {x}.', { x: fmtK(o.pace) })}</p>
        </>
      ) : undefined}
    >
      <div data-own-card="">
        <div className="grid grid-cols-2 gap-2">
          <StatBtn
            name="own" onClick={onAll} label={live ? t('Tiền của bạn') : t('Cuối kỳ')} value={<Money v={o.own} zero="0" />}
            sub={o.held > 0 ? t('chưa kể {x} giữ hộ', { x: fmtK(o.held) }) : live ? t('đến hôm nay') : undefined}
          />
          {live
            ? <StatBtn name="per-day" onClick={onFlex} label={t('Tiêu được/ngày')} value={<Money v={o.perDay} zero="0" />} sub={t('còn {n} ngày', { n: o.daysLeft })} />
            : <StatBtn name="low" onClick={onAll} label={t('Thấp nhất')} value={<Money v={o.low.amount} zero="0" />} sub={fmtDM(o.low.date)} />}
        </div>
        {live && verdict()}
        <button
          type="button" onClick={onAll} data-own-chart="" aria-label={t('Xem tiền của bạn theo từng ngày')}
          className="mt-2 block w-full cursor-pointer touch-manipulation rounded-2xl text-left transition active:bg-slate-900/[.03] focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <BalanceLine o={o} />
        </button>
      </div>
    </Card>
  );
}
