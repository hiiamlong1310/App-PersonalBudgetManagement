// Mở khoá bằng sinh trắc học (vân tay / khuôn mặt / Windows Hello) qua WebAuthn.
//
// Cách hoạt động: PIN vẫn là chìa khoá thật của dữ liệu. Khi bật, PIN được mã hoá và cất trên thiết bị này;
// muốn lấy lại phải qua bước xác thực sinh trắc của hệ điều hành. Sinh trắc học KHÔNG rời khỏi máy.
//  - 'prf'  : khoá mã hoá được sinh ra từ chính thiết bị xác thực (WebAuthn PRF) → không có xác thực thì không giải mã được.
//  - 'gate' : thiết bị không hỗ trợ PRF → khoá AES không-xuất-được nằm trong IndexedDB, chỉ dùng sau khi xác thực thành công.
//             Ngăn được người cầm máy bấm vào app, KHÔNG chống được ai đọc được dữ liệu trình duyệt của máy (phần mềm độc hại, công cụ lập trình).
//             Yếu hơn chỉ dùng PIN: khoá nằm sẵn trên máy đến khi tắt tính năng, không hết hạn như "nhớ 10 phút".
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

/** Người dùng huỷ, hoặc trình duyệt/hệ điều hành từ chối (web không phân biệt được hai trường hợp). `detail` = lỗi gốc để chẩn đoán. */
export class BioCancelled extends Error {
  constructor(readonly detail = '') { super('Đã huỷ xác thực.'); }
}
const detailOf = (e: DOMException) => `${e.name}: ${e.message}`.slice(0, 160);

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
  // Edge, Opera, Cốc Cốc… đều có chữ "Chrome" trong UA → phải dò tên riêng trước, "Chrome" sau cùng.
  const br = [/SamsungBrowser\/[\d.]+/, /EdgA?\/[\d.]+/, /OPR\/[\d.]+/, /coc_coc_browser\/[\d.]+/, /(?:Firefox|FxiOS)\/[\d.]+/, /CriOS\/[\d.]+/, /Zalo|FBAN|FBAV|Instagram/, /Chrome\/[\d.]+/, /Safari/]
    .map((r) => ua.match(r)?.[0]).find(Boolean) ?? '?';
  const nav = navigator as unknown as { brave?: unknown; userAgentData?: { brands?: { brand: string }[] } };
  const brands = (nav.userAgentData?.brands ?? []).map((b) => b.brand).filter((b) => !/not.{0,3}a.{0,3}brand|^Chromium$/i.test(b)).join('+');
  const wv = /; wv\)|Version\/[\d.]+ Chrome/.test(ua) ? ' · webview' : '';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ? ' · installed-app' : '';
  return { ok: secure && api, platform, diag: `https=${secure} · webauthn=${api} · platform=${platform} · ${os} · ${br}${brands ? ` (${brands})` : ''}${nav.brave ? ' · Brave' : ''}${wv}${standalone}` };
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

async function prfKey(out: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', out, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

let pending: AbortController | null = null;
/** Đóng hộp hỏi vân tay đang chờ (bấm lại nút, hoặc đã mở bằng PIN). */
export function bioAbort(): void { pending?.abort(); pending = null; }

async function assertion(credId: Uint8Array, prfSalt?: Uint8Array): Promise<PublicKeyCredential> {
  bioAbort(); // trình duyệt chỉ cho một yêu cầu cùng lúc
  const ac = new AbortController();
  pending = ac;
  try {
    const opts = {
      signal: ac.signal,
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
    if (!(e instanceof DOMException)) throw e;
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') throw new BioCancelled(detailOf(e));
    throw new Error('Không hỏi được vân tay / khuôn mặt lúc này. Hãy nhập PIN.');
  } finally { if (pending === ac) pending = null; }
}

/**
 * Tạo khoá trên thiết bị. Trên Chrome Android, `residentKey` quyết định đường đi:
 *  - 'discouraged': khoá gắn với máy, qua Google Play Services (hỏi vân tay gọn, không tạo passkey trong tài khoản).
 *  - 'required'   : passkey, có thể qua trình quản lý mật khẩu của máy (Google, Samsung Pass…).
 * Thử cách gọn trước; nếu máy từ chối mà chưa kịp hỏi người dùng thì thử cách kia.
 */
async function createCredential(label: string, prfSalt: Uint8Array): Promise<PublicKeyCredential> {
  const once = async (residentKey: ResidentKeyRequirement) => {
    const c = await navigator.credentials.create({
      publicKey: {
        challenge: buf(rand(32)),
        rp: { name: 'Sổ tài chính' },
        user: { id: buf(rand(16)), name: label, displayName: label },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey, requireResidentKey: residentKey === 'required' },
        attestation: 'none',
        timeout: 60_000,
        extensions: { prf: { eval: { first: buf(prfSalt) } } } as AuthenticationExtensionsClientInputs,
      },
    });
    if (!c) throw new BioCancelled();
    return c as PublicKeyCredential;
  };
  const t0 = performance.now();
  try { return await once('discouraged'); } catch (e) {
    if (!(e instanceof DOMException)) throw e;
    const quick = performance.now() - t0 < 1000; // không ai kịp bấm huỷ trong 1 giây → máy tự từ chối
    const platform = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => null);
    if (!quick && platform !== false) throw new BioCancelled(detailOf(e));
    try { return await once('required'); } catch (e2) {
      if (!(e2 instanceof DOMException)) throw e2;
      throw new BioCancelled(`1) ${detailOf(e)} 2) ${detailOf(e2)}`);
    }
  }
}

/** Bật: tạo khoá trên thiết bị (hệ điều hành hỏi vân tay/khuôn mặt) rồi cất PIN. Trả về cách bảo vệ đã dùng. */
export async function bioEnable(pin: string, cfgSalt: string, label: string): Promise<'prf' | 'gate'> {
  const prfSalt = rand(32);
  const cred = await createCredential(label, prfSalt);
  const credId = new Uint8Array(cred.rawId);
  const p = prfOf(cred);
  let out: ArrayBuffer | undefined = p?.results?.first;
  if (!out && p?.enabled) { // một số máy chỉ trả PRF khi xác thực lần hai; lần hai không được thì vẫn bật, dùng 'gate'
    try { out = prfOf(await assertion(credId, prfSalt))?.results?.first; } catch { /* dùng 'gate' */ }
  }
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
