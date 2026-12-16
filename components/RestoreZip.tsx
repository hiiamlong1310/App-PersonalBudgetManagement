'use client';
import { useRef, useState, type ReactNode } from 'react';
import { FileArchive, LoaderCircle } from 'lucide-react';
import { Btn } from './ui';
import { t } from '@/lib/i18n';
import { readBackupZip, type Backup } from '@/lib/storage/importZip';
import { useApp } from '@/lib/storage/store';

/** Chọn file sao lưu .zip → xem trước (số file, giao dịch, kỳ) → khôi phục vào tài khoản. */
/** `lead` = nút đứng cùng hàng (ví dụ Sao lưu); `label` / `icon` = chữ và biểu tượng của nút chọn file. */
export function RestoreZip({ replace, onDone, lead, label, icon }: { replace?: boolean; onDone?: () => void; lead?: ReactNode; label?: string; icon?: ReactNode }) {
  const { importFiles } = useApp();
  const pick = useRef<HTMLInputElement>(null);
  const [bk, setBk] = useState<Backup | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setBk(null); setName(f.name);
    try { setBk(readBackupZip(new Uint8Array(await f.arrayBuffer()))); } catch (x) { setErr(x instanceof Error ? x.message : 'Lỗi'); }
  };
  const go = async () => {
    if (!bk) return;
    if (replace && !confirm(t('Thay toàn bộ dữ liệu hiện tại bằng bản sao lưu này? Không hoàn tác được.'))) return;
    setBusy(true); setErr('');
    try { await importFiles(bk.files); setBk(null); onDone?.(); } catch (x) { setErr(x instanceof Error ? x.message : 'Lỗi'); }
    setBusy(false);
  };

  return (
    <div data-restore="">
      <input ref={pick} type="file" accept=".zip,application/zip" className="sr-only" tabIndex={-1} aria-label={t('Chọn file sao lưu (.zip)')} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="flex gap-2">
        {lead}
        <Btn className={lead ? 'flex-1' : 'w-full'} onClick={() => pick.current?.click()} disabled={busy} data-restore-pick="">{icon ?? <FileArchive size={17} />}{label ?? t('Chọn file sao lưu (.zip)')}</Btn>
      </div>
      {err && <p role="alert" className="fade-in mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13.5px] font-semibold text-red-700 ring-1 ring-red-200">{t(err)}</p>}
      {bk && (
        <div className="fade-in mt-3 rounded-2xl bg-brand-600/[.07] px-3 py-2.5 text-[13.5px] text-brand-950" data-restore-preview="">
          <div className="break-all font-semibold">{name}</div>
          <div className="mt-0.5 text-muted">
            {t('{f} file · {n} giao dịch', { f: bk.fileCount, n: bk.txCount })}
            {bk.periods.length > 0 && <> · {bk.periods[0]} → {bk.periods[bk.periods.length - 1]}</>}
          </div>
          {replace && <div className="mt-1 text-[12.5px] font-semibold text-red-700">{t('Dữ liệu hiện tại sẽ bị thay thế.')}</div>}
          <Btn kind="primary" className="mt-2.5 w-full" onClick={() => void go()} disabled={busy}>
            {busy && <LoaderCircle size={17} className="animate-spin" />}{busy ? t('Đang khôi phục…') : t('Khôi phục')}
          </Btn>
        </div>
      )}
    </div>
  );
}
