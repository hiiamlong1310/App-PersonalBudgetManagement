'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { AdviceDetail } from '@/components/AdviceDetail';
import { AdviceList, adviceKey } from '@/components/AdviceList';
import { PushSettings } from '@/components/PushSettings';
import { UpcomingEvents, UpcomingPlan } from '@/components/UpcomingCards';
import { Card, PageTitle } from '@/components/ui';
import { buildAdvice, type Advice } from '@/lib/domain/advice';
import { fmtDM, WEEKDAY_LABEL, weekday } from '@/lib/domain/dates';
import { buildToday } from '@/lib/domain/today';
import { t } from '@/lib/i18n';
import { useMedia } from '@/lib/useMedia';
import { useApp } from '@/lib/storage/store';

const WHY_KEY = 'notice.why';
const Count = ({ n }: { n: number }) => (
  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600/12 px-2 text-[12.5px] font-bold text-brand-800">{n}</span>
);

/** Tab Thông báo: cảnh báo hôm nay + kế hoạch sắp tới (lịch chi, nhắc việc) + bật thông báo 7 giờ sáng. */
export default function NoticePage() {
  const { model, today } = useApp();
  const d = useMemo(() => buildToday(model, today), [model, today]);
  const advice = useMemo(() => buildAdvice(d), [d]);
  const [why, setWhy] = useState<Advice | null>(null);
  // Máy tính rộng: khung bật thông báo nằm dưới cảnh báo; điện thoại: cuối trang
  const wide = useMedia('(min-width: 1024px)');

  // Quay lại từ Nhật ký/Lịch (hoặc vuốt back): mở lại đúng báo cáo "vì sao" đang xem
  const pending = useRef<string | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(WHY_KEY) ?? 'null') as { key: string } | null;
      if (v) pending.current = v.key;
    } catch { /* không có sessionStorage: bỏ qua */ }
  }, []);
  useEffect(() => {
    if (!pending.current) return;
    const a = advice.find((x) => adviceKey(x) === pending.current);
    if (a || advice.length) pending.current = null;
    if (a) setWhy(a);
  }, [advice]);
  const openWhy = useCallback((a: Advice) => {
    setWhy(a);
    try { sessionStorage.setItem(WHY_KEY, JSON.stringify({ key: adviceKey(a) })); } catch { /* bỏ qua */ }
  }, []);
  const leaveWhy = useCallback(() => setWhy(null), []);
  const closeWhy = useCallback(() => {
    setWhy(null);
    try { sessionStorage.removeItem(WHY_KEY); } catch { /* bỏ qua */ }
  }, []);

  return (
    <>
      <PageTitle title={t('Thông báo')} sub={t('{wd}, {date}', { wd: t(WEEKDAY_LABEL[weekday(today)]), date: fmtDM(today) })} />

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title={t('Cảnh báo hôm nay')} icon={TriangleAlert} right={advice.length > 0 ? <Count n={advice.length} /> : undefined}>
            {advice.length > 0 ? (
              <>
                <AdviceList items={advice} max={advice.length} onOpen={openWhy} />
                <p className="mt-2 text-[12.5px] text-faint">{t('Chạm vào một cảnh báo để xem vì sao.')}</p>
              </>
            ) : (
              <p className="flex items-center gap-2 py-2 text-[14px] text-muted">
                <CircleCheck size={18} className="text-[var(--money-in)]" aria-hidden="true" />{t('Hôm nay không có cảnh báo nào.')}
              </p>
            )}
          </Card>
          {wide && <PushSettings />}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <UpcomingPlan d={d} today={today} />
          <UpcomingEvents today={today} />

          {!wide && <PushSettings />}
        </div>
      </div>

      <AdviceDetail advice={why} report={d} onClose={closeWhy} onLeave={leaveWhy} />
    </>
  );
}
