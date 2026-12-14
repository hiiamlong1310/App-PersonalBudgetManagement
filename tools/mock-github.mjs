#!/usr/bin/env node
// Máy chủ giả lập GitHub REST API (Contents + Git Data) để kiểm thử đồng bộ cục bộ.
// Nạp thư mục dữ liệu vào BỘ NHỚ (không ghi ngược ra đĩa).
//   node tools/mock-github.mjs [thư-mục-dữ-liệu] [cổng]
// Trong app: Nâng cao → API URL = http://localhost:8787, owner/repo bất kỳ, token = test-token
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = path.resolve(process.argv[2] ?? '../finance-data');
const port = Number(process.argv[3] ?? 8787);
const TOKEN = process.env.MOCK_TOKEN ?? 'test-token';

const sha1 = (buf) => crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');
const files = new Map(); // path -> { buf, sha }
const blobs = new Map(); // sha -> buf
const trees = new Map(); // id -> Map(path -> sha)
const commits = new Map(); // id -> { tree, parent }
let head = null;
let counter = 0;
const log = [];

function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === '.git') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const buf = fs.readFileSync(p);
      const rel = path.relative(dir, p).split(path.sep).join('/');
      files.set(rel, { buf, sha: sha1(buf) });
    }
  }
}
walk(dir);
function snapshot(parent) {
  const t = new Map([...files].map(([p, f]) => [p, f.sha]));
  const tid = crypto.randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40);
  trees.set(tid, t);
  const cid = crypto.randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40);
  commits.set(cid, { tree: tid, parent });
  head = cid; counter++;
}
snapshot(null);
console.log(`Mock GitHub: ${files.size} file từ ${dir} → http://localhost:${port} (token: ${TOKEN})`);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, accept, if-none-match, x-github-api-version',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'etag, x-ratelimit-remaining',
};
const send = (res, code, obj, extra = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json', ...cors, ...extra });
  res.end(obj === undefined ? '' : JSON.stringify(obj));
};
const readBody = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(c.length ? JSON.parse(Buffer.concat(c).toString('utf8')) : {})); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const p = decodeURIComponent(url.pathname);

  // Hook quản trị (giả lập thiết bị khác ghi)
  if (p === '/__admin/put' && req.method === 'POST') {
    const b = await readBody(req);
    const buf = Buffer.from(b.content, 'utf8');
    files.set(b.path, { buf, sha: sha1(buf) });
    snapshot(head);
    log.push(`admin put ${b.path}`);
    return send(res, 200, { ok: true });
  }
  if (p === '/__admin/log') return send(res, 200, log);
  if (p === '/__admin/file') { const f = files.get(url.searchParams.get('path')); res.writeHead(f ? 200 : 404, { ...cors, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(f?.buf); }

  if ((req.headers.authorization ?? '') !== `Bearer ${TOKEN}`) return send(res, 401, { message: 'Bad credentials' });
  const m = /^\/repos\/[^/]+\/[^/]+(\/.*)$/.exec(p);
  if (!m) return send(res, 404, { message: 'Not Found' });
  const r = m[1];

  if (req.method === 'GET' && r.startsWith('/git/trees/')) {
    const etag = `W/"${counter}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ...cors, ETag: etag }); return res.end(); }
    log.push('GET tree');
    return send(res, 200, { sha: commits.get(head).tree, tree: [...files].map(([pp, f]) => ({ path: pp, type: 'blob', mode: '100644', sha: f.sha })), truncated: false }, { ETag: etag });
  }
  if (r.startsWith('/contents/')) {
    const fp = r.slice('/contents/'.length);
    if (req.method === 'GET') {
      const f = files.get(fp);
      if (!f) return send(res, 404, { message: 'Not Found' });
      log.push(`GET ${fp}`);
      return send(res, 200, { path: fp, sha: f.sha, encoding: 'base64', content: f.buf.toString('base64') });
    }
    if (req.method === 'PUT') {
      const b = await readBody(req);
      const cur = files.get(fp);
      if (cur && b.sha !== cur.sha) return send(res, b.sha ? 409 : 422, { message: `${fp} does not match` });
      if (!cur && b.sha) return send(res, 422, { message: 'sha supplied but file does not exist' });
      const buf = Buffer.from(b.content, 'base64');
      const nf = { buf, sha: sha1(buf) };
      files.set(fp, nf);
      snapshot(head);
      log.push(`PUT ${fp} :: ${b.message}`);
      return send(res, cur ? 200 : 201, { content: { path: fp, sha: nf.sha } });
    }
  }
  if (req.method === 'GET' && r.startsWith('/git/ref/')) return send(res, 200, { object: { sha: head } });
  if (req.method === 'GET' && r.startsWith('/git/commits/')) { const c = commits.get(r.split('/').pop()); return c ? send(res, 200, { sha: r.split('/').pop(), tree: { sha: c.tree } }) : send(res, 404, {}); }
  if (req.method === 'POST' && r === '/git/blobs') { const b = await readBody(req); const buf = Buffer.from(b.content, b.encoding === 'base64' ? 'base64' : 'utf8'); const s = sha1(buf); blobs.set(s, buf); return send(res, 201, { sha: s }); }
  if (req.method === 'POST' && r === '/git/trees') {
    const b = await readBody(req);
    const base = new Map(trees.get(b.base_tree));
    for (const t of b.tree) base.set(t.path, t.sha);
    const id = crypto.randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40);
    trees.set(id, base);
    return send(res, 201, { sha: id });
  }
  if (req.method === 'POST' && r === '/git/commits') {
    const b = await readBody(req);
    const id = crypto.randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40);
    commits.set(id, { tree: b.tree, parent: b.parents?.[0], message: b.message });
    return send(res, 201, { sha: id });
  }
  if (req.method === 'PATCH' && r.startsWith('/git/refs/')) {
    const b = await readBody(req);
    const c = commits.get(b.sha);
    if (!c || c.parent !== head) return send(res, 422, { message: 'Update is not a fast forward' });
    head = b.sha; counter++;
    const old = [...files.values()];
    files.clear();
    for (const [pp, s] of trees.get(c.tree)) { const buf = blobs.get(s) ?? old.find((f) => f.sha === s)?.buf; files.set(pp, { buf: buf ?? Buffer.alloc(0), sha: s }); }
    log.push(`COMMIT ${c.message}`);
    return send(res, 200, { object: { sha: head } });
  }
  return send(res, 404, { message: `Not Found: ${req.method} ${r}` });
}).listen(port);
