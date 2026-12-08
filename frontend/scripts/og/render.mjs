import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../public/og.png');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve(here, 'og.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log('wrote', out);

// Optional: shrink to an 8-bit palette PNG (needs python3 + Pillow); keeps full-colour PNG otherwise.
import { spawnSync } from 'node:child_process';
const py = `
from PIL import Image
import sys
im = Image.open(sys.argv[1]).convert('RGB')
im.quantize(256, method=Image.Quantize.MEDIANCUT, kmeans=5, dither=Image.Dither.FLOYDSTEINBERG).save(sys.argv[1], optimize=True)
`;
const r = spawnSync('python3', ['-c', py, out]);
console.log(r.status === 0 ? 'optimized (256-colour PNG)' : 'skipped optimization (python3/Pillow missing)');
