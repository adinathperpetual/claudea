// Renders public/icons/icon.svg to the PNG sizes the PWA manifest and iOS need.
// Run once after changing the logo: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // pre-installed in this repo's CI image; npm i -D playwright elsewhere
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const mask = readFileSync(new URL('./.maskable.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, src] of [['icon-192.png', 192, svg], ['icon-512.png', 512, svg], ['apple-touch-icon.png', 180, mask], ['icon-maskable-512.png', 512, mask]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), await page.screenshot({ omitBackground: true }));
}
await browser.close();
unlinkSync(new URL('./.maskable.svg', import.meta.url));
console.log('icons written');
