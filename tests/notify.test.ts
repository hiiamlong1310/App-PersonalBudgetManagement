import { createDecipheriv, createECDH, createHmac, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDigest, encrypt, parseCsv, plan, vapidAuth, vnToday, WELCOME } from '../tools/notify/send.mjs';

const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString('base64url');
const hmac = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest();

/** Giải mã phía điện thoại (RFC 8291) — dùng để kiểm tra chiều ngược lại. */
function decrypt(body: Buffer, uaPrivate: Buffer, auth: Buffer): string {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(uaPrivate);
  const uaPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(asPublic);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from('WebPush: info\0', 'latin1'), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'latin1')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'latin1')).subarray(0, 12);
  const data = body.subarray(21 + idlen);
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const out = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  expect(out[out.length - 1]).toBe(2);
  return out.subarray(0, out.length - 1).toString('utf8');
}

describe('Web Push: mã hoá aes128gcm', () => {
  it('khớp vector mẫu của RFC 8291 (phụ lục A)', () => {
    const out = encrypt(
      'When I grow up, I want to be a watermelon',
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      'BTBZMqHH6r4Tts7J_aSIgg',
      { asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw' },
    );
    expect(b64u(out)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('điện thoại giải mã lại được nội dung tiếng Việt', () => {
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = Buffer.from('0123456789abcdef');
    const msg = JSON.stringify({ title: 'Kỷ niệm 3 tháng yêu nhau', body: 'Thứ Bảy, 10/01' });
    const out = encrypt(msg, b64u(ua.getPublicKey()), b64u(auth));
    expect(decrypt(out, ua.getPrivateKey(), auth)).toBe(msg);
  });
});

describe('Web Push: VAPID', () => {
  it('JWT ký đúng bằng khoá của app, aud = máy chủ đẩy', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = privateKey.export({ format: 'jwk' }) as { d: string; x: string; y: string };
    const pub = b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]));
    const h = vapidAuth('https://fcm.googleapis.com/fcm/send/abc', { publicKey: pub, privateKey: jwk.d, subject: 'https://example.github.io/' }, 1_700_000_000_000);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h)!;
    expect(m[4]).toBe(pub);
    const claims = JSON.parse(Buffer.from(m[2], 'base64url').toString());
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_700_000_000 + 43200, sub: 'https://example.github.io/' });
    const ok = verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: createPublicKey(publicKey.export({ format: 'pem', type: 'spki' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url'));
    expect(ok).toBe(true);
  });
});

const CAL = '﻿date,hen_ho,xe,ban_be,event\r\n2026-12-20,1,0,0,Avengers Doom Day\r\n2026-12-21,0,1,0,\r\n2026-12-28,0,0,0,"Sinh nhật mẹ, mua bánh"\r\n2026-12-28,0,0,1,Họp lớp\r\n';
const CATS = 'order,name,group,flow,color,note\n7,Hẹn hò,Linh động,out,#EE7FAC,"Đi cùng, người yêu"\n10,Bạn bè & hiếu hỉ,Linh động,out,#F47230,\n';

describe('Bản tin buổi sáng', () => {
  it('đọc CSV có ngoặc kép, BOM, CRLF', () => {
    const rows = parseCsv(CAL);
    expect(rows).toHaveLength(4);
    expect(rows[2]).toEqual({ date: '2026-12-28', hen_ho: '0', xe: '0', ban_be: '0', event: 'Sinh nhật mẹ, mua bánh' });
  });

  it('ngày giờ Việt Nam: 23:50 UTC đã là sáng hôm sau', () => {
    expect(vnToday(Date.parse('2026-12-19T23:50:00Z'))).toBe('2026-12-20');
    expect(vnToday(Date.parse('2026-12-20T16:59:00Z'))).toBe('2026-12-20');
  });

  it('1 sự kiện: tiêu đề = sự kiện, kèm lịch chi hôm nay', () => {
    expect(buildDigest(CAL, CATS, '2026-12-20')).toEqual({
      title: 'Avengers Doom Day', body: 'Chủ nhật, 20/12\nLịch chi: Hẹn hò', tag: 'ngay-2026-12-20', path: 'thong-bao/',
    });
  });

  it('nhiều sự kiện gộp 1 thông báo; ngày chỉ có lịch chi thì không gửi', () => {
    expect(buildDigest(CAL, CATS, '2026-12-28')?.title).toBe('2 sự kiện hôm nay');
    expect(buildDigest(CAL, CATS, '2026-12-28')?.body).toBe('Thứ Hai, 28/12: Sinh nhật mẹ, mua bánh · Họp lớp\nLịch chi: Bạn bè & hiếu hỉ');
    expect(buildDigest(CAL, CATS, '2026-12-21')).toBeNull();
  });

  it('chọn người nhận theo cách chạy', () => {
    const dev = (id: string, at: string) => ({ id, endpoint: 'https://x/' + id, p256dh: '', auth: '', created_at: at });
    const cfg = { vapid: { publicKey: 'p', privateKey: 'k', subject: 's' }, devices: [dev('a', '2026-12-01T00:00:00Z'), dev('b', '2026-12-19T23:40:00Z')] };
    const at = Date.parse('2026-12-19T23:50:00Z'); // 06:50 ngày 20/12 giờ VN
    const files = { calendar: CAL, categories: CATS };
    expect(plan('schedule', cfg, files, at)?.targets.map((d) => d.id)).toEqual(['a', 'b']);
    expect(plan('schedule', cfg, files, at)?.message.title).toBe('Avengers Doom Day');
    expect(plan('schedule', cfg, files, Date.parse('2026-12-20T23:50:00Z'))).toBeNull(); // 21/12 không có sự kiện
    expect(plan('workflow_dispatch', cfg, files, Date.parse('2026-12-20T23:50:00Z'))?.message.title).toBe('Thử thông báo');
    expect(plan('push', cfg, files, at)).toEqual({ targets: [cfg.devices[1]], message: WELCOME });
    expect(plan('schedule', { devices: [] }, files, at)).toBeNull();
    expect(plan('schedule', null, files, at)).toBeNull();
  });
});
