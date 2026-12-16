#!/usr/bin/env node
// Máy chủ giả lập Supabase (Auth/GoTrue + PostgREST + schema.sql) chạy trong BỘ NHỚ, để kiểm thử đăng nhập + đồng bộ cục bộ.
//   node tools/mock-supabase.mjs [cổng]      (mặc định 8788, mã mời = MOCK_INVITE hoặc "MA-MOI")
// Trong app (chỉ chạy trên localhost): localStorage['dev.cloud'] = JSON {"url":"http://localhost:8788","key":"anon"}
// Quản trị: GET /__admin/otp?email=… (mã vừa "gửi"), GET /__admin/file?email=…&path=…, POST /__admin/ttl?sec=… (thời hạn access token), POST /__admin/reset
import http from 'node:http';
import crypto from 'node:crypto';

export function createMock({ invite = process.env.MOCK_INVITE ?? 'MA-MOI' } = {}) {
  const users = new Map(); // email -> { id, email, password, confirmed }
  const otps = new Map(); // email -> { code, type }
  const access = new Map(); // token -> { uid, exp }
  const refresh = new Map(); // token -> uid
  const files = new Map(); // uid -> Map(path -> { content, version })
  const sent = [];
  let ttl = 3600;
  const state = { ttl: () => ttl };

  const id = () => crypto.randomUUID();
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, accept, prefer, x-client-info, x-supabase-api-version',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  };
  const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', ...cors }); res.end(obj === undefined ? '' : JSON.stringify(obj)); };
  const authErr = (res, code, error_code, msg) => send(res, code, { code, error_code, msg });
  const body = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => { try { r(c.length ? JSON.parse(Buffer.concat(c).toString('utf8')) : {}); } catch { r({}); } }); });

  const issue = (u) => {
    const at = 'at_' + id(), rt = 'rt_' + id();
    access.set(at, { uid: u.id, exp: Date.now() + ttl * 1000 });
    refresh.set(rt, u.id);
    return { access_token: at, refresh_token: rt, token_type: 'bearer', expires_in: ttl, expires_at: Math.floor(Date.now() / 1000) + ttl, user: { id: u.id, email: u.email } };
  };
  const sendOtp = (email, type) => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    otps.set(email, { code, type });
    sent.push({ email, type, code });
  };
  const bearer = (req) => {
    const t = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const a = access.get(t);
    return a && a.exp > Date.now() ? users.get([...users.values()].find((u) => u.id === a.uid)?.email) : null;
  };
  const fileMap = (uid) => { if (!files.has(uid)) files.set(uid, new Map()); return files.get(uid); };

  async function handle(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    // ---- quản trị (chỉ để kiểm thử) ----
    if (p === '/__admin/otp') return send(res, 200, sent.filter((s) => s.email === url.searchParams.get('email')).at(-1) ?? null);
    if (p === '/__admin/sent') return send(res, 200, sent);
    if (p === '/__admin/file') {
      const u = users.get(url.searchParams.get('email') ?? '');
      const f = u && files.get(u.id)?.get(url.searchParams.get('path') ?? '');
      res.writeHead(f ? 200 : 404, { 'Content-Type': 'text/plain; charset=utf-8', ...cors }); return res.end(f?.content ?? '');
    }
    if (p === '/__admin/paths') { const u = users.get(url.searchParams.get('email') ?? ''); return send(res, 200, u ? [...fileMap(u.id).keys()].sort() : []); }
    if (p === '/__admin/ttl') { ttl = Number(url.searchParams.get('sec') ?? 3600); return send(res, 200, { ttl }); }
    if (p === '/__admin/reset') { for (const m of [users, otps, access, refresh, files]) m.clear(); sent.length = 0; ttl = 3600; return send(res, 200, {}); }

    // ---- Auth ----
    if (p === '/auth/v1/signup' && req.method === 'POST') {
      const b = await body(req);
      const email = String(b.email ?? '').toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return authErr(res, 400, 'validation_failed', 'Unable to validate email address: invalid format');
      if ((b.data?.invite ?? '') !== invite) return authErr(res, 500, 'unexpected_failure', 'Database error saving new user');
      if (String(b.password ?? '').length < 8) return authErr(res, 422, 'weak_password', 'Password should be at least 8 characters.');
      const ex = users.get(email);
      if (ex?.confirmed) return send(res, 200, { id: id(), email }); // Supabase che giấu: email đã tồn tại → không gửi mã
      if (!ex) users.set(email, { id: id(), email, password: b.password, confirmed: false });
      else ex.password = b.password;
      sendOtp(email, 'signup');
      return send(res, 200, { id: users.get(email).id, email });
    }
    if (p === '/auth/v1/resend' && req.method === 'POST') {
      const b = await body(req); const email = String(b.email ?? '').toLowerCase();
      if (users.get(email) && !users.get(email).confirmed) sendOtp(email, 'signup');
      return send(res, 200, {});
    }
    if (p === '/auth/v1/verify' && req.method === 'POST') {
      const b = await body(req); const email = String(b.email ?? '').toLowerCase();
      const o = otps.get(email), u = users.get(email);
      if (!o || !u || o.type !== b.type || o.code !== String(b.token)) return authErr(res, 403, 'otp_expired', 'Token has expired or is invalid');
      otps.delete(email); u.confirmed = true;
      return send(res, 200, issue(u));
    }
    if (p === '/auth/v1/recover' && req.method === 'POST') {
      const b = await body(req); const email = String(b.email ?? '').toLowerCase();
      if (users.get(email)?.confirmed) sendOtp(email, 'recovery');
      return send(res, 200, {});
    }
    if (p === '/auth/v1/token' && req.method === 'POST') {
      const b = await body(req); const g = url.searchParams.get('grant_type');
      if (g === 'password') {
        const u = users.get(String(b.email ?? '').toLowerCase());
        if (!u || u.password !== b.password) return authErr(res, 400, 'invalid_credentials', 'Invalid login credentials');
        if (!u.confirmed) return authErr(res, 400, 'email_not_confirmed', 'Email not confirmed');
        return send(res, 200, issue(u));
      }
      if (g === 'refresh_token') {
        const uid = refresh.get(b.refresh_token);
        const u = [...users.values()].find((x) => x.id === uid);
        if (!u) return authErr(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
        refresh.delete(b.refresh_token); // dùng một lần
        return send(res, 200, issue(u));
      }
    }
    if (p === '/auth/v1/user' && req.method === 'PUT') {
      const u = bearer(req); if (!u) return authErr(res, 401, 'bad_jwt', 'invalid JWT');
      const b = await body(req);
      if (String(b.password ?? '').length < 8) return authErr(res, 422, 'weak_password', 'Password should be at least 8 characters.');
      if (b.password === u.password) return authErr(res, 422, 'same_password', 'New password should be different from the old password.');
      u.password = b.password; return send(res, 200, { id: u.id, email: u.email });
    }
    if (p === '/auth/v1/logout' && req.method === 'POST') { access.delete((req.headers.authorization ?? '').replace(/^Bearer /, '')); return send(res, 204); }

    // ---- PostgREST (bảng files + RPC) ----
    if (p.startsWith('/rest/v1/')) {
      const u = bearer(req);
      if (!u) return send(res, 401, { code: 'PGRST303', message: 'JWT expired' });
      const fm = fileMap(u.id);
      if (p === '/rest/v1/files' && req.method === 'GET') {
        const eq = url.searchParams.get('path'); const only = eq?.startsWith('eq.') ? eq.slice(3) : null;
        const sel = (url.searchParams.get('select') ?? '').split(',');
        const rows = [...fm].filter(([path]) => only === null || path === only).map(([path, f]) => Object.fromEntries(sel.map((c) => [c, c === 'path' ? path : f[c]])));
        return send(res, 200, rows);
      }
      if (p === '/rest/v1/rpc/put_file' && req.method === 'POST') {
        const b = await body(req); const cur = fm.get(b.p_path);
        if (String(b.p_content).length > 4_000_000) return send(res, 413, { code: 'PT413', message: 'too_large' });
        if (!cur) { if (b.p_expected !== null && b.p_expected !== undefined) return send(res, 409, { code: 'PT409', message: 'conflict' }); fm.set(b.p_path, { content: b.p_content, version: 1 }); return send(res, 200, 1); }
        if (b.p_expected !== cur.version) return send(res, 409, { code: 'PT409', message: 'conflict' });
        cur.content = b.p_content; cur.version++; return send(res, 200, cur.version);
      }
      if (p === '/rest/v1/rpc/put_files' && req.method === 'POST') {
        const b = await body(req); const out = {};
        for (const c of b.p_changes ?? []) {
          if (c.delete) { fm.delete(c.path); continue; }
          const cur = fm.get(c.path);
          if (cur) { cur.content = c.content; cur.version++; out[c.path] = cur.version; } else { fm.set(c.path, { content: c.content, version: 1 }); out[c.path] = 1; }
        }
        return send(res, 200, out);
      }
    }
    send(res, 404, { message: 'not found' });
  }
  return { handle, state };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('mock-supabase.mjs')) {
  const port = Number(process.argv[2] ?? 8788);
  const m = createMock();
  http.createServer((req, res) => { m.handle(req, res).catch((e) => { console.error(e); res.writeHead(500); res.end(); }); }).listen(port, () => console.log(`Mock Supabase → http://localhost:${port} (mã mời: ${process.env.MOCK_INVITE ?? 'MA-MOI'})`));
}
