'use client';
import { useApp } from '@/lib/storage/store';

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { sync, demo, flushNow } = useApp();
  let text = 'Đã đồng bộ', cls = 'bg-[#e8f4f2] text-[#1f6f65]';
  if (sync.status === 'syncing') { text = 'Đang đồng bộ…'; cls = 'bg-[#eef3fa] text-[#2f6db3]'; }
  if (sync.pending > 0) { text = `Chưa đồng bộ (${sync.pending})`; cls = 'bg-[#fff1c2] text-[#7a5a00]'; }
  if (sync.status === 'offline') { text = sync.pending ? `Offline · chưa đồng bộ (${sync.pending})` : 'Offline'; cls = 'bg-[#fff1c2] text-[#7a5a00]'; }
  if (sync.status === 'auth-error') { text = 'Token lỗi'; cls = 'bg-[#d9534f] text-white'; }
  if (sync.status === 'error') { text = 'Lỗi đồng bộ'; cls = 'bg-[#d9534f] text-white'; }
  if (demo) { text = 'Dữ liệu giả'; cls = 'bg-[#f2f2f2] text-[#595959]'; }
  return (
    <button onClick={() => void flushNow()} title={sync.error ?? text} className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold ${cls}`}>
      {compact ? text.split(' ')[0] : text}
    </button>
  );
}
