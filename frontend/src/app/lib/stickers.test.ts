/** visual-identity.spec.md — AC-VIS-01, 02, 04 y 06 (planetas de empresa). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { planetStyle, stickerFill, stickerTint } from './stickers';

/** Valor guardado, nombre, pastel y profundo del planeta, y relleno y tinte de barras y calendario. */
const COLORS = [
  ['#7C9CFF', 'Voltio', '#B6C9FF', '#2B3585', '#6F7CFF', '#E3E6FF'],
  ['#4FD1C5', 'Menta', '#95EEDC', '#0B4A40', '#2FD9B9', '#D5F7F0'],
  ['#F6AD55', 'Sol', '#F3D595', '#6B3500', '#FFC633', '#FFF2CC'],
  ['#F687B3', 'Chicle', '#FAB2D5', '#7A1650', '#FF8AD0', '#FFE3F3'],
  ['#9AE66E', 'Lima', '#D0EDAA', '#2F4A0C', '#B4EF3E', '#EDFBD1'],
  ['#B794F4', 'Lavanda', '#E8D1FF', '#4B2A86', '#C5A6FF', '#F0E8FF'],
  ['#FC8181', 'Rubí', '#FEB7B2', '#7C1A24', '#FF5C7A', '#FFE0E6'],
  ['#63B3ED', 'Cielo', '#8ADCFA', '#0B4560', '#4FC3FF', '#DDF3FF'],
] as const;

const INK = '#0D0D12';
/** Papel (fondo y hoja), espacio (fondo, tarjeta y elevada) y Solar. Tokens de global.css. */
const BACKGROUNDS = ['#F1F2F6', '#FFFFFF', '#07070B', '#15151D', '#1D1D27', '#FF5A1F'];

// ── Color: sRGB → Lab (D65), CIEDE2000 y contraste WCAG ──
type Triple = [number, number, number];

const rgb = (hex: string): Triple => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Triple;
const mix = (a: Triple, b: Triple, share: number): Triple => a.map((v, i) => v * (1 - share) + b[i] * share) as Triple;
const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

function lab(color: Triple): Triple {
  const [r, g, b] = color.map(linear);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function ciede2000([L1, a1, b1]: Triple, [L2, a2, b2]: Triple): number {
  const rad = Math.PI / 180;
  const mean7 = ((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(mean7 / (mean7 + 25 ** 7)));
  const ap1 = a1 * (1 + G);
  const ap2 = a2 * (1 + G);
  const C1 = Math.hypot(ap1, b1);
  const C2 = Math.hypot(ap2, b2);
  const hue = (b: number, a: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1 = hue(b1, ap1);
  const h2 = hue(b2, ap2);
  let dh = C1 * C2 === 0 ? 0 : h2 - h1;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dL = L2 - L1;
  const dC = C2 - C1;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * rad);
  const L = (L1 + L2) / 2;
  const C = (C1 + C2) / 2;
  let h = h1 + h2;
  if (C1 * C2 !== 0) h = Math.abs(h1 - h2) <= 180 ? h / 2 : h < 360 ? (h + 360) / 2 : (h - 360) / 2;
  const T =
    1 -
    0.17 * Math.cos((h - 30) * rad) +
    0.24 * Math.cos(2 * h * rad) +
    0.32 * Math.cos((3 * h + 6) * rad) -
    0.2 * Math.cos((4 * h - 63) * rad);
  const SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2);
  const SC = 1 + 0.045 * C;
  const SH = 1 + 0.015 * C * T;
  const RT = -2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

const luminance = (c: Triple) => {
  const [r, g, b] = c.map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Triple, b: Triple) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Pastel y profundo tal como los entrega la interfaz. */
function planet(stored: string): { c: Triple; d: Triple } {
  const style = planetStyle(stored);
  return { c: rgb(style['--planet-c']), d: rgb(style['--planet-d']) };
}
/** Final del degradado de sombra: pastel con 25 % de profundo. */
const shade = ({ c, d }: { c: Triple; d: Triple }) => mix(c, d, 0.25);
/** Parte de un disco de 12 px que cubre un contorno de 1,25 px hacia dentro. */
const RING = 1 - (4.75 / 6) ** 2;

describe('planetStyle (AC-VIS-01)', () => {
  // AC-VIS-01
  it.each(COLORS)('%s (%s) usa su pastel y su tono profundo', (stored, _name, pastel, deep) => {
    const expected = { '--planet-c': pastel, '--planet-d': deep };
    expect(planetStyle(stored)).toEqual(expected);
    expect(planetStyle(stored.toLowerCase())).toEqual(expected);
  });

  // AC-VIS-01
  it('un valor desconocido usa el propio valor y tinta', () => {
    expect(planetStyle('#123456')).toEqual({ '--planet-c': '#123456', '--planet-d': INK });
  });

  // AC-VIS-01
  it('no queda ningún planeta con las variables del dibujo anterior en src', () => {
    const root = path.resolve(process.cwd(), 'src');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.(astro|css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    expect(files.length).toBeGreaterThan(30);
    const old = files.filter((file) => /--planet-edge|--c['"]?\s*:/.test(readFileSync(path.join(root, file), 'utf8')));
    expect(old).toEqual([]);
  });
});

describe('los 8 planetas se distinguen (AC-VIS-02)', () => {
  it('la fórmula CIEDE2000 de la prueba da el valor publicado', () => {
    expect(ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 4);
  });

  const pairs = COLORS.flatMap((a, i) => COLORS.slice(i + 1).map((b) => [a[0], b[0]] as const));

  // AC-VIS-02
  it.each([
    ['relleno', (p: { c: Triple; d: Triple }) => p.c],
    ['sombra', shade],
    ['pastel con el contorno a 12 px', (p: { c: Triple; d: Triple }) => mix(p.c, p.d, RING)],
  ])('%s: los 28 pares difieren en 10 o más', (_label, seen) => {
    expect(pairs).toHaveLength(28);
    const close = pairs
      .map(([a, b]) => ({ a, b, dE: ciede2000(lab(seen(planet(a))), lab(seen(planet(b)))) }))
      .filter(({ dE }) => !(dE >= 10));
    expect(close).toEqual([]);
  });

  // AC-VIS-02
  it.each(COLORS)('%s (%s): contorno o relleno contrasta 3:1 con papel, espacio y Solar', (stored) => {
    const { c, d } = planet(stored);
    const weak = BACKGROUNDS.filter((bg) => !(Math.max(contrast(c, rgb(bg)), contrast(d, rgb(bg))) >= 3));
    expect(weak).toEqual([]);
  });
});

describe('barras, calendario y efemérides (AC-VIS-04)', () => {
  // AC-VIS-04: protege los 16 tonos actuales.
  it.each(COLORS)('%s (%s) conserva su relleno y su tinte', (stored, _name, _pastel, _deep, fill, tint) => {
    expect([stickerFill(stored), stickerTint(stored)]).toEqual([fill, tint]);
  });
});

describe('marca de elegido (AC-VIS-06)', () => {
  // AC-VIS-06
  it.each(COLORS)('%s (%s): la marca de tinta contrasta 3:1 con el pastel y la sombra', (stored) => {
    const p = planet(stored);
    expect(contrast(rgb(INK), p.c)).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(INK), shade(p))).toBeGreaterThanOrEqual(3);
  });
});
