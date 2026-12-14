/**
 * Thông báo đẩy 7 giờ sáng.
 * - Điện thoại đăng ký nhận thông báo (Push API) rồi ghi đăng ký vào `push.json` trong repo DỮ LIỆU (riêng tư).
 * - GitHub Actions của repo dữ liệu đọc `push.json` + `calendar.csv` mỗi sáng và gửi (xem tools/notify/send.mjs).
 * Cặp khoá VAPID do trình duyệt tạo lần bật đầu tiên và nằm trong `push.json` (repo riêng tư, chỉ chủ repo đọc được).
 */
export const PUSH_PATH = 'push.json';

export interface PushDevice { id: string; name: string; endpoint: string; p256dh: string; auth: string; created_at: string }
export interface PushVapid { publicKey: string; privateKey: string; subject: string }
export interface PushFile { vapid?: PushVapid; devices: PushDevice[] }

export function parsePushFile(text: string | undefined): PushFile {
  if (!text) return { devices: [] };
  try {
    const j = JSON.parse(text) as Partial<PushFile>;
    return { vapid: j.vapid, devices: Array.isArray(j.devices) ? j.devices : [] };
  } catch {
    return { devices: [] };
  }
}

export const stringifyPushFile = (f: PushFile) => `${JSON.stringify(f, null, 2)}\n`;

/** Thêm hoặc thay thiết bị (khớp theo endpoint hoặc id). */
export function upsertDevice(f: PushFile, d: PushDevice): PushFile {
  return { ...f, devices: [...f.devices.filter((x) => x.endpoint !== d.endpoint && x.id !== d.id), d] };
}
export function removeDevice(f: PushFile, endpoint: string): PushFile {
  return { ...f, devices: f.devices.filter((x) => x.endpoint !== endpoint) };
}

export const b64url = (bytes: ArrayBuffer | Uint8Array) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Tạo cặp khoá VAPID (ECDSA P-256) ngay trong trình duyệt. */
export async function newVapid(subject: string): Promise<PushVapid> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  return { publicKey: b64url(raw), privateKey: jwk.d!, subject };
}

/** Tên ngắn của thiết bị để nhận ra trong push.json (không gửi đi đâu khác). */
export function deviceName(ua: string): string {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : 'Thiết bị';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt';
  return `${os} · ${br}`;
}

export type PushSupport = 'ok' | 'unsupported';
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'ok' : 'unsupported';
}

/** Service worker của app (đợi tối đa `ms`; bản dev không đăng ký service worker → undefined). */
export async function swReady(ms = 4000): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  const now = await navigator.serviceWorker.getRegistration();
  if (now?.active) return now;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((r) => setTimeout(() => r(undefined), ms)),
  ]);
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && b64url(a) === b64url(b);

/** Đăng ký nhận thông báo với khoá `publicKey`; đăng ký cũ khác khoá thì huỷ trước. */
export async function subscribe(reg: ServiceWorkerRegistration, publicKey: string): Promise<PushSubscriptionJSON> {
  const key = fromB64url(publicKey);
  const cur = await reg.pushManager.getSubscription();
  if (cur && !sameKey(cur.options.applicationServerKey, key)) await cur.unsubscribe();
  const sub = (cur && sameKey(cur.options.applicationServerKey, key) ? cur : null)
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return sub.toJSON();
}
