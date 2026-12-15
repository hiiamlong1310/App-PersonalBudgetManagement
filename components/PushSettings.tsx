'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BellOff, BellRing, Send } from 'lucide-react';
import { Card, IconAction } from '@/components/ui';
import { newId } from '@/lib/format';
import { t } from '@/lib/i18n';
import {
  deviceName, newVapid, parsePushFile, PUSH_PATH, pushSupport, removeDevice, stringifyPushFile, subscribe, swReady, upsertDevice,
  type PushDevice, type PushFile,
} from '@/lib/push';
import { AuthError, ConflictError, NetworkError } from '@/lib/storage/backend';
import { useApp } from '@/lib/storage/store';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '/App-PersonalBudgetManagement';
type State = 'checking' | 'demo' | 'unsupported' | 'denied' | 'off' | 'on';

function errText(e: unknown): string {
  if (e instanceof NetworkError) return t('Cần có mạng để bật hoặc tắt thông báo.');
  if (e instanceof AuthError) return t('Token không có quyền ghi vào repo dữ liệu.');
  if (e instanceof DOMException) return t('Trình duyệt không đăng ký được thông báo ({x}).', { x: e.message || e.name });
  return e instanceof Error ? e.message : String(e);
}

/**
 * Bật / tắt thông báo 7 giờ sáng trên thiết bị đang dùng.
 * Đăng ký được ghi vào push.json của repo dữ liệu; GitHub Actions bên đó gửi thông báo mỗi sáng.
 */
export function PushSettings({ className = '' }: { className?: string }) {
  const app = useApp();
  const io = useRef(app);
  io.current = app;
  const [st, setSt] = useState<State>('checking');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const check = useCallback(async () => {
    if (io.current.demo) return setSt('demo');
    if (pushSupport() !== 'ok') return setSt('unsupported');
    if (Notification.permission === 'denied') return setSt('denied');
    const reg = await swReady();
    if (!reg) return setSt('unsupported');
    const sub = await reg.pushManager.getSubscription();
    if (!sub || Notification.permission !== 'granted') return setSt('off');
    try {
      const f = parsePushFile((await io.current.readRaw(PUSH_PATH)).text);
      setSt(f.devices.some((d) => d.endpoint === sub.endpoint) ? 'on' : 'off');
    } catch {
      setSt('on'); // mất mạng: tin vào đăng ký trên máy
    }
  }, []);
  useEffect(() => { void check(); }, [check, app.demo]);

  /** Đọc push.json mới nhất, sửa, ghi lại; sha cũ (thiết bị khác vừa ghi) thì làm lại, tối đa 3 lần. */
  const save = async (edit: (f: PushFile) => Promise<PushFile | null>, message: string) => {
    for (let i = 0; ; i++) {
      const cur = await io.current.readRaw(PUSH_PATH);
      const next = await edit(parsePushFile(cur.text));
      if (!next) return;
      try {
        await io.current.writeRaw(PUSH_PATH, stringifyPushFile(next), cur.sha, message);
        return;
      } catch (e) {
        if (!(e instanceof ConflictError) || i >= 2) throw e;
      }
    }
  };

  const enable = async () => {
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setSt(perm === 'denied' ? 'denied' : 'off');
        if (perm !== 'denied') setMsg({ ok: false, text: t('Chưa được cho phép gửi thông báo.') });
        return;
      }
      const reg = await swReady();
      if (!reg) throw new Error(t('Trình duyệt chưa sẵn sàng. Tải lại trang rồi thử lại.'));
      const name = deviceName(navigator.userAgent);
      await save(async (f) => {
        const vapid = f.vapid ?? await newVapid(`${location.origin}${BASE}/`);
        const sub = await subscribe(reg, vapid.publicKey);
        if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys.auth) throw new Error(t('Trình duyệt trả về đăng ký không hợp lệ.'));
        const old = f.devices.find((d) => d.endpoint === sub.endpoint);
        const dev: PushDevice = {
          id: old?.id ?? newId(), name, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth,
          created_at: new Date().toISOString(),
        };
        return upsertDevice({ ...f, vapid }, dev);
      }, `Bật thông báo trên ${name}`);
      setSt('on');
      setMsg({ ok: true, text: t('Đã bật. Trong vài phút sẽ có một thông báo xác nhận.') });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true); setMsg(null);
    try {
      const reg = await swReady();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await save(async (f) => (f.devices.some((d) => d.endpoint === endpoint) ? removeDevice(f, endpoint) : null), `Tắt thông báo trên ${deviceName(navigator.userAgent)}`);
        await sub.unsubscribe();
      }
      setSt('off');
      setMsg({ ok: true, text: t('Đã tắt thông báo trên thiết bị này.') });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setMsg(null);
    try {
      const reg = await swReady();
      await reg?.showNotification(t('Sổ tài chính'), {
        body: t('Thông báo trên thiết bị này đang hoạt động.'), icon: `${BASE}/icon-192.png`, tag: 'thu', data: { path: 'thong-bao/' },
      });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    }
  };

  const status: Record<State, string> = {
    checking: t('Đang kiểm tra…'),
    demo: t('Không dùng được ở chế độ dùng thử.'),
    unsupported: t('Trình duyệt này không nhận được thông báo đẩy. Trên Android, hãy mở app bằng Chrome.'),
    denied: t('Thông báo đang bị chặn. Mở cài đặt trang web (biểu tượng cạnh địa chỉ) → Thông báo → Cho phép, rồi tải lại trang.'),
    off: t('Đang tắt trên thiết bị này.'),
    on: t('Đang bật trên thiết bị này.'),
  };

  return (
    <Card
      title={t('Thông báo 7 giờ sáng')} icon={BellRing} className={className}
      hint={t('Mỗi sáng khoảng 7 giờ (có hôm trễ vài phút), nếu hôm nay có sự kiện ở Lịch thì điện thoại nhận thông báo, kèm các khoản đã lên lịch chi trong ngày. Bật riêng trên từng thiết bị.')}
    >
      <div className="flex items-start gap-2.5" data-push={st}>
        <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${st === 'on' ? 'bg-emerald-500' : st === 'denied' ? 'bg-red-500' : 'bg-slate-300'}`} />
        <p className="min-w-0 text-pretty text-[14px] leading-snug text-ink-2">{status[st]}</p>
      </div>
      {(st === 'off' || st === 'on') && (
        <div className="mt-3 flex flex-wrap gap-2">
          {st === 'off' && <IconAction label={t('Bật thông báo')} kind="primary" onClick={enable} disabled={busy} data-push-enable=""><BellRing size={19} aria-hidden="true" /></IconAction>}
          {st === 'on' && <>
            <IconAction label={t('Gửi thử')} onClick={test} disabled={busy}><Send size={18} aria-hidden="true" /></IconAction>
            <IconAction label={t('Tắt thông báo')} kind="ghost" onClick={disable} disabled={busy}><BellOff size={18} aria-hidden="true" /></IconAction>
          </>}
        </div>
      )}
      {msg && <p role="status" className={`mt-2.5 text-pretty text-[13px] font-medium ${msg.ok ? 'text-[var(--money-in)]' : 'text-[var(--money-out)]'}`}>{msg.text}</p>}
    </Card>
  );
}
