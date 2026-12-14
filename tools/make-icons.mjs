// Sinh icon PWA (PNG) từ SVG bằng Edge headless: node tools/make-icons.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<rect width="100" height="100" fill="#404040"/>
<g transform="translate(${pad} ${pad}) scale(${(100 - 2 * pad) / 100})">
<rect x="14" y="30" width="72" height="46" rx="8" fill="#2E9C8F"/>
<rect x="14" y="22" width="52" height="12" rx="5" fill="#E0A93B"/>
<circle cx="70" cy="53" r="7" fill="#fff"/>
<text x="50" y="62" font-family="Arial" font-weight="700" font-size="22" text-anchor="middle" fill="#fff" dx="-14">₫</text>
</g></svg>`;

const b = await chromium.launch({ channel: 'msedge', headless: true });
const page = await b.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 14]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, pad)}</body>`);
  await page.screenshot({ path: `public/${name}` });
  console.log('public/' + name, fs.statSync(`public/${name}`).size);
}
await b.close();
