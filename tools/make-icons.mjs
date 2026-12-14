// Sinh icon PWA (PNG) từ SVG bằng Edge headless: node tools/make-icons.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14B8A6"/><stop offset=".55" stop-color="#0D9488"/><stop offset="1" stop-color="#0E7490"/></linearGradient>
<radialGradient id="s" cx=".25" cy=".15" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="100" height="100" fill="url(#g)"/>
<rect width="100" height="100" fill="url(#s)"/>
<g transform="translate(${pad} ${pad}) scale(${(100 - 2 * pad) / 100})">
<text x="50" y="69" font-family="'Segoe UI', Arial, sans-serif" font-weight="700" font-size="56" text-anchor="middle" fill="#fff">₫</text>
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
