// Gửi thông báo đẩy (Web Push) cho Sổ tài chính.
// Chạy trong GitHub Actions của repo DỮ LIỆU (riêng tư): đọc push.json + calendar.csv rồi gửi tới điện thoại.
// Bản gốc (có test) nằm ở repo code: tools/notify/send.mjs. Chỉ dùng thư viện có sẵn của Node (≥ 18), không cài gói ngoài.
//
// MODE (biến môi trường, = github.event_name):
//   schedule          → 7 giờ sáng: chỉ gửi khi hôm nay có sự kiện ở Lịch.
//   push              → push.json vừa đổi: gửi lời chào tới thiết bị vừa bật (trong 30 phút gần nhất).
//   workflow_dispatch → chạy tay: gửi bản tin hôm nay, không có sự kiện thì gửi tin thử.
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (s) => Buffer.from(s, 'base64url');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/**
 * Mã hoá nội dung theo RFC 8291 (Content-Encoding: aes128gcm).
 * `opts.asPrivate`, `opts.salt` chỉ dùng cho test (vector mẫu của RFC).
 */
export function encrypt(plaintext, p256dh, auth, opts = {}) {
  const uaPublic = unb64u(p256dh);
  const authSecret = unb64u(auth);
  const ecdh = createECDH('prime256v1');
  if (opts.asPrivate) ecdh.setPrivateKey(unb64u(opts.asPrivate)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const salt = opts.salt ? unb64u(opts.salt) : randomBytes(16);

  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'latin1'), uaPublic, asPublic]);
  const ikm = hmac(prkKey, Buffer.concat([keyInfo, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'latin1')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'latin1')).subarray(0, 12);

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const padded = Buffer.concat([Buffer.from(plaintext, 'utf8'), Buffer.from([2])]); // 0x02 = bản ghi cuối
  const body = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

/** Tiêu đề Authorization theo VAPID (RFC 8292): JWT ES256 ký bằng khoá riêng của app. */
export function vapidAuth(endpoint, vapid, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject }));
  const pub = unb64u(vapid.publicKey);
  const key = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: 'jwk',
  });
  const sig = sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}

/** Gửi 1 thông báo tới 1 thiết bị. Trả về mã HTTP (201 = đã nhận; 404/410 = đăng ký hết hạn). */
export async function sendPush(device, message, vapid, fetchImpl = fetch) {
  const body = encrypt(JSON.stringify(message), device.p256dh, device.auth);
  const res = await fetchImpl(device.endpoint, {
    method: 'POST',
    headers: {
      Authorization: vapidAuth(device.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '43200', // điện thoại tắt mạng thì giữ tối đa 12 giờ
      Urgency: 'normal',
    },
    body,
  });
  return res.status;
}

/** Ngày hôm nay theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD. */
export const vnToday = (now = Date.now()) => new Date(now + 7 * 3600e3).toISOString().slice(0, 10);

/** Đọc CSV (có ngoặc kép, BOM, CRLF) thành mảng object theo dòng tiêu đề. */
export function parseCsv(text) {
  const s = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head = [], ...body] = rows.filter((r) => r.some((x) => x !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
/** Cột đánh dấu ở Lịch → danh mục (theo `order`, nên đổi tên danh mục vẫn đúng). */
const MARKS = [['hen_ho', 7, 'Hẹn hò'], ['xe', 8, 'Xe & đi lại'], ['ban_be', 10, 'Bạn bè & hiếu hỉ']];

/**
 * Bản tin buổi sáng: chỉ có khi hôm nay có sự kiện ở Lịch. Kèm các khoản đã lên lịch chi hôm nay (nếu có).
 * Trả về null khi không có sự kiện.
 */
export function buildDigest(calendarCsv, categoriesCsv, date) {
  const cal = parseCsv(calendarCsv).filter((r) => r.date === date);
  const events = cal.map((r) => r.event).filter(Boolean);
  if (!events.length) return null;
  const names = new Map(parseCsv(categoriesCsv ?? '').map((c) => [Number(c.order), c.name]));
  const marks = MARKS.filter(([col]) => cal.some((r) => r[col] === '1' || r[col]?.toLowerCase() === 'true'))
    .map(([, order, fallback]) => names.get(order) || fallback);
  const [y, m, d] = date.split('-').map(Number);
  const day = `${WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  const title = events.length === 1 ? events[0] : `${events.length} sự kiện hôm nay`;
  const lines = [events.length === 1 ? day : `${day}: ${events.join(' · ')}`];
  if (marks.length) lines.push(`Lịch chi: ${marks.join(', ')}`);
  return { title, body: lines.join('\n'), tag: `ngay-${date}`, path: 'thong-bao/' };
}

export const WELCOME = {
  title: 'Đã bật thông báo',
  body: 'Mỗi sáng khoảng 7 giờ, Sổ tài chính sẽ nhắc nếu hôm nay có sự kiện ở Lịch.',
  tag: 'chao', path: 'thong-bao/',
};
const TEST = { title: 'Thử thông báo', body: 'Hôm nay không có sự kiện nào ở Lịch.', tag: 'thu', path: 'thong-bao/' };

/** Chọn thiết bị nhận và nội dung theo MODE. Trả về null nếu không cần gửi gì. */
export function plan(mode, cfg, files, now = Date.now()) {
  const devices = cfg?.devices ?? [];
  if (!cfg?.vapid || !devices.length) return null;
  if (mode === 'push') {
    const fresh = devices.filter((d) => now - Date.parse(d.created_at) <= 30 * 60e3);
    return fresh.length ? { targets: fresh, message: WELCOME } : null;
  }
  const digest = buildDigest(files.calendar ?? '', files.categories ?? '', vnToday(now));
  if (digest) return { targets: devices, message: digest };
  return mode === 'workflow_dispatch' ? { targets: devices, message: TEST } : null;
}

async function main() {
  const mode = process.env.MODE || 'schedule';
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return undefined; } };
  let cfg;
  try { cfg = JSON.parse(read('push.json') ?? 'null'); } catch { console.log('push.json hỏng, bỏ qua.'); return; }
  const job = plan(mode, cfg, { calendar: read('calendar.csv'), categories: read('categories.csv') });
  if (!job) { console.log(`Không có gì để gửi (${mode}, ngày ${vnToday()}).`); return; }
  let ok = 0;
  for (const d of job.targets) {
    try {
      const status = await sendPush(d, job.message, cfg.vapid);
      console.log(`Thiết bị ${d.id}: HTTP ${status}`);
      if (status >= 200 && status < 300) ok++;
      else if (status === 404 || status === 410) console.log('  → Đăng ký đã hết hạn: mở app, tắt rồi bật lại thông báo.');
    } catch (e) {
      console.log(`Thiết bị ${d.id}: lỗi ${e instanceof Error ? e.message : e}`);
    }
  }
  // Không gửi được tới thiết bị nào thì báo lỗi để GitHub gửi email cho chủ repo.
  if (!ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
