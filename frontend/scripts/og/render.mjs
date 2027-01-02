import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
// Sin reducir a 256 colores: los degradados salen a bandas y los planetas pierden su color.

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../public/og.png');
// og.html usa las máscaras y los SVG de global.css, que desde file:// el navegador bloquea sin esto.
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve(here, 'og.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log('wrote', out);

