'use client';
import { useApp } from '@/lib/storage/store';
import { t } from '@/lib/i18n';

/** `rail`: trong cột biểu tượng (điện thoại nằm ngang) chỉ hiện chấm màu + số thao tác chờ. */
/** `head` = thanh trên điện thoại: màn hẹp (<360px) chỉ còn chấm trạng thái (và số chưa đồng bộ) để nhường chỗ cho các nút bên cạnh. */
export function SyncBadge({ compact = false, rail = false, head = false }: { compact?: boolean; rail?: boolean; head?: boolean }) {
  const { sync, demo, flushNow } = useApp();
  let text = t('Đã đồng bộ');
  let cls = 'bg-emerald-50/90 text-emerald-800 ring-emerald-600/15';
  let pulse = false;
  if (sync.status === 'syncing') { text = t('Đang đồng bộ…'); cls = 'bg-sky-50/90 text-sky-800 ring-sky-600/15'; pulse = true; }
  if (sync.pending > 0) { text = t('Chưa đồng bộ ({n})', { n: sync.pending }); cls = 'bg-amber-50/90 text-amber-900 ring-amber-600/20'; pulse = true; }
  if (sync.status === 'offline') { text = sync.pending ? t('Offline · chưa đồng bộ ({n})', { n: sync.pending }) : 'Offline'; cls = 'bg-amber-50/90 text-amber-900 ring-amber-600/20'; pulse = false; }
  if (sync.status === 'auth-error') { text = t('Token lỗi'); cls = 'bg-red-100/95 text-red-800 ring-red-400/40'; pulse = false; }
  if (sync.status === 'error') { text = t('Lỗi đồng bộ'); cls = 'bg-red-100/95 text-red-800 ring-red-400/40'; pulse = false; }
  if (demo) { text = t('Dữ liệu giả'); cls = 'bg-slate-100/90 text-slate-700 ring-slate-900/10'; pulse = false; }
  return (
    <button
      data-sync onClick={() => void flushNow()} title={sync.error ? t(sync.error) : text}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold ring-1 backdrop-blur transition-colors duration-300 active:scale-95 ${rail ? 'short:h-9 short:min-w-9 short:justify-center short:px-2' : ''} ${head ? 'max-[359px]:h-9 max-[359px]:min-w-9 max-[359px]:justify-center max-[359px]:px-2' : ''} ${cls}`}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {pulse && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" />}
        <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
      </span>
      <span className={rail ? 'short:sr-only' : head ? 'max-[359px]:sr-only' : ''}>{compact ? text.split(' ')[0] : text}</span>
      {rail && sync.pending > 0 && <span className="hidden short:inline" aria-hidden="true">{sync.pending}</span>}
      {head && sync.pending > 0 && <span className="hidden max-[359px]:inline" aria-hidden="true">{sync.pending}</span>}
    </button>
  );
}
