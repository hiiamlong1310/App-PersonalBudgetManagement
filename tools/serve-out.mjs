#!/usr/bin/env node
// Phục vụ thư mục `out/` dưới tiền tố /App-PersonalBudgetManagement (giống GitHub Pages) để kiểm thử cục bộ.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'out');
const port = Number(process.argv[3] ?? 4173);
const base = '/App-PersonalBudgetManagement';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(base)) { res.writeHead(302, { Location: base + '/' }); return res.end(); }
  p = p.slice(base.length) || '/';
  let f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  // Build trên Windows xuất `__next.cai-dat/__PAGE__.txt` còn trình duyệt xin `__next.cai-dat.__PAGE__.txt` (như bản build Linux trên GitHub Pages) → ánh xạ lại cho đúng
  if (!fs.existsSync(f)) {
    const m = /^__next\.(.+)\.(__[A-Za-z]+__)\.txt$/.exec(path.basename(f));
    if (m) { const alt = path.join(path.dirname(f), `__next.${m[1]}`, `${m[2]}.txt`); if (fs.existsSync(alt)) f = alt; }
  }
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}${base}/`));
