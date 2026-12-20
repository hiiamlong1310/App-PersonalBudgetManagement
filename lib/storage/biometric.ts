// Mở khoá bằng sinh trắc học (vân tay / khuôn mặt / Windows Hello) qua WebAuthn.
//
// Cách hoạt động: PIN vẫn là chìa khoá thật của dữ liệu. Khi bật, PIN được mã hoá và cất trên thiết bị này;
// muốn lấy lại phải qua bước xác thực sinh trắc của hệ điều hành. Sinh trắc học KHÔNG rời khỏi máy.
//  - 'prf'  : khoá mã hoá được sinh ra từ chính thiết bị xác thực (WebAuthn PRF) → không có xác thực thì không giải mã được.
//  - 'gate' : thiết bị không hỗ trợ PRF → khoá AES không-xuất-được nằm trong IndexedDB, chỉ dùng sau khi xác thực thành công.
//             Mức bảo vệ tương đương "nhớ 10 phút" hiện có: ngăn người cầm máy đã mở khoá, không chống được phần mềm độc hại có quyền trên trình duyệt.
import { del, get, set } from 'idb-keyval';
import { decryptText, encryptText } from './crypto';

const BIO_KEY = 'fin.bio.v1';

interface BioRecord {
  cfg: string; // salt của cấu hình đăng nhập: đăng nhập lại (salt mới) thì bản ghi cũ vô hiệu
  mode: 'prf' | 'gate';
  credId: Uint8Array;
  prfSalt?: Uint8Array;
  gate?: CryptoKey;
  blob: string; // PIN đã mã hoá
}

/** Lỗi người dùng huỷ / không xác thực được: không cần báo đỏ. */
export class BioCancelled extends Error {
  constructor() { super('Đã huỷ xác thực.'); }
}

type PrfExt = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } };
const prfOf = (c: PublicKeyCredential): PrfExt['prf'] => (c.getClientExtensionResults() as PrfExt).prf;
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
// Các kiểu DOM yêu cầu BufferSource thuần: ép kiểu một chỗ cho gọn.
const buf = (u: Uint8Array) => u as unknown as BufferSource;

export interface BioSupport {
  /** Trình duyệt có WebAuthn trên trang https → cho phép thử bật. */
  ok: boolean;
  /** Trình duyệt báo có trình xác thực tích hợp (vân tay / khuôn mặt)? Một số trình duyệt báo sai là false nên KHÔNG dùng để chặn. */
  platform: boolean | null;
  /** Thông tin kỹ thuật ngắn để chẩn đoán khi không bật được. */
  diag: string;
}

/** Kiểm tra mức hỗ trợ. Chỉ chặn khi trình duyệt hoàn toàn không có WebAuthn; còn lại để lần bật thử quyết định. */
export async function bioSupport(): Promise<BioSupport> {
  if (typeof window === 'undefined') return { ok: false, platform: null, diag: '' };
  const secure = window.isSecureContext;
  const api = typeof PublicKeyCredential !== 'undefined';
  let platform: boolean | null = null;
  if (api) { try { platform = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { platform = null; } }
  const ua = navigator.userAgent;
  const os = ua.match(/Android [\d.]+/)?.[0] ?? ua.match(/Windows NT [\d.]+|iPhone OS [\d_]+|iPad|Mac OS X [\d_]+|CrOS|Linux/)?.[0] ?? '?';
  const br = ua.match(/(SamsungBrowser|EdgA|Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Safari|Zalo|FBAN|FBAV|Instagram)[/ ]?[\d.]*/)?.[0] ?? '?';
  let caps = '';
  try {
    const gc = (PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> }).getClientCapabilities;
    if (api && typeof gc === 'function') {
      const c = await gc.call(PublicKeyCredential);
      caps = ' · ' + (['userVerifyingPlatformAuthenticator', 'passkeyPlatformAuthenticator', 'hybridTransport'] as const).map((k) => `${k.replace(/Authenticator|Transport/, '')}=${c?.[k]}`).join(',');
    }
  } catch { /* trình duyệt cũ: bỏ qua */ }
  const mobile = (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
  const wv = /; wv\)|Version\/[\d.]+ Chrome/.test(ua) ? ' · webview' : '';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ? ' · installed-app' : '';
  return { ok: secure && api, platform, diag: `https=${secure} · webauthn=${api} · platform=${platform} · ${os} · ${br}${wv}${standalone}${caps}${mobile === undefined ? '' : ` · mobile=${mobile}`}` };
}

/** Đã bật cho cấu hình đăng nhập hiện tại chưa. */
export async function bioEnabled(cfgSalt: string): Promise<boolean> {
  try {
    const r = await get<BioRecord>(BIO_KEY);
    return !!r && r.cfg === cfgSalt;
  } catch { return false; }
}

export async function bioDisable(): Promise<void> {
  try { await del(BIO_KEY); } catch { /* bỏ qua */ }
}

const isCancel = (e: unknown) => e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError');

async function prfKey(out: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', out, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function assertion(credId: Uint8Array, prfSalt?: Uint8Array): Promise<PublicKeyCredential> {
  try {
    const opts = {
      publicKey: {
        challenge: buf(rand(32)),
        allowCredentials: [{ type: 'public-key', id: buf(credId), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
        ...(prfSalt ? { extensions: { prf: { eval: { first: buf(prfSalt) } } } } : {}),
      },
    } as CredentialRequestOptions;
    const c = await navigator.credentials.get(opts);
    if (!c) throw new BioCancelled();
    return c as PublicKeyCredential;
  } catch (e) {
    if (isCancel(e)) throw new BioCancelled();
    throw e;
  }
}

/** Bật: tạo khoá trên thiết bị (hệ điều hành hỏi vân tay/khuôn mặt) rồi cất PIN. Trả về cách bảo vệ đã dùng. */
export async function bioEnable(pin: string, cfgSalt: string, label: string): Promise<'prf' | 'gate'> {
  const prfSalt = rand(32);
  let cred: PublicKeyCredential;
  try {
    const c = await navigator.credentials.create({
      publicKey: {
        challenge: buf(rand(32)),
        rp: { name: 'Sổ tài chính' },
        user: { id: buf(rand(16)), name: label, displayName: label },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        attestation: 'none',
        timeout: 60_000,
        extensions: { prf: { eval: { first: buf(prfSalt) } } } as AuthenticationExtensionsClientInputs,
      },
    });
    if (!c) throw new BioCancelled();
    cred = c as PublicKeyCredential;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotSupportedError') throw new Error('Trình duyệt này chưa hỗ trợ mở khoá bằng vân tay / khuôn mặt.');
    if (isCancel(e)) throw new BioCancelled();
    throw e;
  }
  const credId = new Uint8Array(cred.rawId);
  const p = prfOf(cred);
  let out: ArrayBuffer | undefined = p?.results?.first;
  if (!out && p?.enabled) out = prfOf(await assertion(credId, prfSalt))?.results?.first; // một số máy chỉ trả PRF khi xác thực lần hai
  const rec: BioRecord = out
    ? { cfg: cfgSalt, mode: 'prf', credId, prfSalt, blob: await encryptText(await prfKey(out), pin) }
    : await (async () => {
      const gate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      return { cfg: cfgSalt, mode: 'gate', credId, gate, blob: await encryptText(gate, pin) } satisfies BioRecord;
    })();
  await set(BIO_KEY, rec);
  return rec.mode;
}

/** Xác thực sinh trắc rồi trả về PIN đã cất. Ném BioCancelled nếu người dùng bỏ qua. */
export async function bioGetPin(cfgSalt: string): Promise<string> {
  const rec = await get<BioRecord>(BIO_KEY);
  if (!rec || rec.cfg !== cfgSalt) throw new Error('Chưa bật mở khoá bằng sinh trắc học.');
  const a = await assertion(rec.credId, rec.mode === 'prf' ? rec.prfSalt : undefined);
  try {
    let key: CryptoKey | undefined;
    if (rec.mode === 'prf') {
      const out = prfOf(a)?.results?.first;
      if (out) key = await prfKey(out);
    } else key = rec.gate;
    if (!key) throw new Error('prf');
    return await decryptText(key, rec.blob);
  } catch (e) {
    if (e instanceof BioCancelled) throw e;
    await bioDisable(); // khoá trên máy đã đổi/xoá: bỏ bản ghi hỏng, quay về nhập PIN
    throw new Error('Không mở được bằng sinh trắc học. Hãy nhập PIN, rồi bật lại trong Cài đặt.');
  }
}
