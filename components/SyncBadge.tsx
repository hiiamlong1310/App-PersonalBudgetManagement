'use client';
import { useApp } from '@/lib/storage/store';

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { sync, demo, flushNow } = useApp();
  let text = 'Đã đồng bộ';
  let cls = 'bg-emerald-50/90 text-emerald-800 ring-emerald-600/15';
  let pulse = false;
  if (sync.status === 'syncing') { text = 'Đang đồng bộ…'; cls = 'bg-sky-50/90 text-sky-800 ring-sky-600/15'; pulse = true; }
  if (sync.pending > 0) { text = `Chưa đồng bộ (${sync.pending})`; cls = 'bg-amber-50/90 text-amber-900 ring-amber-600/20'; pulse = true; }
  if (sync.status === 'offline') { text = sync.pending ? `Offline · chưa đồng bộ (${sync.pending})` : 'Offline'; cls = 'bg-amber-50/90 text-amber-900 ring-amber-600/20'; pulse = false; }
  if (sync.status === 'auth-error') { text = 'Token lỗi'; cls = 'bg-red-600 text-white ring-red-700/30'; pulse = false; }
  if (sync.status === 'error') { text = 'Lỗi đồng bộ'; cls = 'bg-red-600 text-white ring-red-700/30'; pulse = false; }
  if (demo) { text = 'Dữ liệu giả'; cls = 'bg-slate-100/90 text-slate-700 ring-slate-900/10'; pulse = false; }
  return (
    <button
      data-sync onClick={() => void flushNow()} title={sync.error ?? text}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold ring-1 backdrop-blur transition-colors duration-300 active:scale-95 ${cls}`}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {pulse && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" />}
        <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
      </span>
      {compact ? text.split(' ')[0] : text}
    </button>
  );
}
