/** visual-identity.spec.md — AC-VIS-07, 08 y 09 (el dibujo del logo y del favicon). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const parse = (file: string) => {
  const svg = new DOMParser().parseFromString(read(file), 'image/svg+xml').documentElement;
  expect(svg.tagName, file).toBe('svg');
  return svg;
};
const mark = (name: string) => parse(`src/styles/brand/${name}.svg`);

const DARK = ['#07070B', '#15151D', '#1D1D27'];
/** Archivo, nivel (`id="mark-N"`) y fondos donde se pinta. */
const MARKS = [
  ['mark-0', 0, DARK],
  ['mark-0-paper', 0, ['#FFFFFF']],
  ['mark-1', 1, DARK],
  ['mark-2', 2, DARK],
  ['mark-3', 3, DARK],
] as const;

const SHAPES = 'path, circle, ellipse, rect';

// ── Color: contraste WCAG con la opacidad compuesta sobre el fondo ──
type Triple = number[];
const rgb = (color: string): Triple => {
  if (color.toLowerCase() === 'white') return [255, 255, 255];
  const hex = color.length === 4 ? color.replace(/[0-9a-f]/gi, '$&$&') : color;
  expect(hex, `color no reconocido: ${color}`).toMatch(/^#[0-9a-f]{6}$/i);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
};
const luminance = (c: Triple) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Triple, b: Triple) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Atributo propio o heredado de un antecesor. */
const inherited = (el: Element | null, name: string): string | null =>
  el === null ? null : (el.getAttribute(name) ?? inherited(el.parentElement, name));
/** Opacidad acumulada del elemento y sus antecesores. */
const opacity = (el: Element | null): number =>
  el === null ? 1 : Number(el.getAttribute('opacity') ?? 1) * opacity(el.parentElement);

/** Colores con los que se pinta `paint` en `el` (todas las paradas, si es un degradado), sin transparencia. */
function colors(svg: Element, el: Element, paint: 'fill' | 'stroke'): { color: Triple; alpha: number }[] {
  const value = inherited(el, paint);
  if (value === null || value === 'none') return [];
  const alpha = opacity(el) * Number(inherited(el, `${paint}-opacity`) ?? 1);
  const id = value.match(/^url\(['"]?#([^'")]+)/)?.[1];
  if (!id) return [{ color: rgb(value), alpha }];
  const stops = [...svg.querySelectorAll(`[id="${id}"] stop`)];
  expect(stops.length, `degradado ${id} sin paradas`).toBeGreaterThan(0);
  return stops.map((stop) => ({
    color: rgb(stop.getAttribute('stop-color') ?? '#000000'),
    alpha: alpha * Number(stop.getAttribute('stop-opacity') ?? 1),
  }));
}

/** Pares (color, fondo) por debajo de 3:1. */
const weak = (paints: { color: Triple; alpha: number }[], backgrounds: readonly string[]) =>
  paints.flatMap(({ color, alpha }) =>
    backgrounds
      .map((bg) => {
        const under = rgb(bg);
        const seen = color.map((v, i) => v * alpha + under[i] * (1 - alpha));
        return { color: color.join(','), alpha, bg, ratio: contrast(seen, under) };
      })
      .filter(({ ratio }) => !(ratio >= 3)),
  );

const shapesIn = (svg: Element, group: string) =>
  [...svg.querySelectorAll(`.${group}`)].flatMap((g) => (g.matches(SHAPES) ? [g] : [...g.querySelectorAll(SHAPES)]));
/** Bandas principales de una mitad del anillo: las que no son vetas tenues. */
const bands = (svg: Element, half: 'ring-back' | 'ring-front') =>
  shapesIn(svg, half).filter((el) => !el.closest('.faint'));

// AC-VIS-07
it('AC-VIS-07: no queda ninguna copia del trazo del logo anterior', () => {
  const files = ['src', 'public', 'scripts'].flatMap((dir) =>
    readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(astro|css|tsx?|mjs|html|svg)$/.test(file) && !/\.test\.tsx?$/.test(file))
      .map((file) => `${dir}/${file}`),
  );
  expect(files.length).toBeGreaterThan(30);
  expect(files.filter((file) => read(file).includes('M28.79 10.306'))).toEqual([]);
});

// AC-VIS-08
describe.each(MARKS)('AC-VIS-08: %s', (name, level, backgrounds) => {
  it('pinta, en este orden, anillo de detrás, planeta y anillo de delante', () => {
    const svg = mark(name);
    expect(svg.getAttribute('id')).toBe(`mark-${level}`);
    expect(svg.getAttribute('viewBox')).toBeTruthy();
    const order = [...svg.querySelectorAll('.ring-back, .planet, .ring-front')].map((g) => g.getAttribute('class'));
    expect(order).toEqual(['ring-back', 'planet', 'ring-front']);
    for (const group of ['ring-back', 'planet', 'ring-front'])
      expect(shapesIn(svg, group).length, group).toBeGreaterThan(0);
  });

  it('las bandas principales y el contorno contrastan 3:1 con el fondo', () => {
    const svg = mark(name);
    const ring = [...bands(svg, 'ring-back'), ...bands(svg, 'ring-front')];
    expect(bands(svg, 'ring-back').length).toBeGreaterThan(0);
    expect(bands(svg, 'ring-front').length).toBeGreaterThan(0);
    const ringPaints = ring.flatMap((el) => [...colors(svg, el, 'fill'), ...colors(svg, el, 'stroke')]);
    expect(ringPaints.length).toBeGreaterThan(0);
    expect(weak(ringPaints, backgrounds), 'anillo').toEqual([]);

    const outline = shapesIn(svg, 'outline').flatMap((el) => colors(svg, el, 'stroke'));
    expect(outline.length, 'contorno con trazo').toBeGreaterThan(0);
    expect(weak(outline, backgrounds), 'contorno').toEqual([]);
  });
});

// AC-VIS-09
it.each(['mark-0', 'mark-0-paper'])('AC-VIS-09: %s es una sola banda y el planeta liso', (name) => {
  const svg = mark(name);
  expect(shapesIn(svg, 'ring-back')).toHaveLength(1);
  expect(shapesIn(svg, 'ring-front')).toHaveLength(1);
  expect(svg.querySelectorAll('.bands, .storm')).toHaveLength(0);
});

// AC-VIS-07: el detalle que fija el diseño para cada tamaño.
it.each([
  ['mark-1', 2, 1, 0],
  ['mark-2', 2, 2, 0],
  ['mark-3', 4, 3, 1],
] as const)('AC-VIS-07: %s lleva %i vetas, %i franjas y %i tormenta', (name, veins, stripes, storms) => {
  const svg = mark(name);
  expect(shapesIn(svg, 'ring-back')).toHaveLength(veins);
  expect(shapesIn(svg, 'ring-front')).toHaveLength(veins);
  expect(shapesIn(svg, 'bands')).toHaveLength(stripes);
  expect(shapesIn(svg, 'storm')).toHaveLength(storms);
});

// AC-VIS-09
describe('AC-VIS-09: favicon', () => {
  const GEOMETRY = ['d', 'cx', 'cy', 'r', 'rx', 'ry'];
  const drawn = (scope: Element, group: string) =>
    shapesIn(scope, group).map((el) => GEOMETRY.map((name) => el.getAttribute(name) ?? '').join('|'));

  it.each([
    ['small', 'mark-0'],
    ['large', 'mark-2'],
  ])('el grupo %s repite los trazados de %s sobre la ficha oscura', (group, source) => {
    const favicon = parse('public/favicon.svg');
    const own = favicon.querySelector(`[class~="${group}"], [id="${group}"]`);
    expect(own, `grupo ${group}`).not.toBeNull();
    const original = mark(source);
    for (const part of ['ring-back', 'planet', 'ring-front']) {
      expect(drawn(original, part).length, part).toBeGreaterThan(0);
      expect(drawn(own!, part), part).toEqual(drawn(original, part));
    }
    const tiles = [...own!.querySelectorAll('rect')].filter((r) => r.getAttribute('fill')?.toUpperCase() === '#07070B');
    expect(tiles.length, 'ficha oscura').toBeGreaterThan(0);
  });

  it('no repite identificadores y todas sus referencias existen', () => {
    const favicon = parse('public/favicon.svg');
    const ids = [...favicon.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    const used = [...read('public/favicon.svg').matchAll(/url\(['"]?#([^'")]+)/g)].map((m) => m[1]);
    expect(used.filter((id) => !ids.includes(id))).toEqual([]);
  });
});
