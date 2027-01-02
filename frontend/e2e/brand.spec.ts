/** visual-identity.spec.md — AC-VIS-07, 09, 10 y 12 (logo, favicon, imagen para redes y sol). */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { bogota, createCompany, createEntry, createTask, registerUser } from './support';

const here = path.dirname(fileURLToPath(import.meta.url));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());

const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 375, height: 812 };

/** Nivel de detalle por ancho de la caja: dos vetas desde 24 y 28 px, cuatro desde 56. */
const level = (width: number) => (width >= 56 ? 3 : width >= 28 ? 2 : width >= 24 ? 1 : 0);

/**
 * Marcas visibles dentro de `root`. Vite puede incrustar el SVG como `data:`, así que el archivo se
 * reconoce por su `id="mark-N"` y no por el nombre de la URL.
 */
async function marks(root: Page | Locator) {
  const found = root.locator('.brand-mark');
  await expect(found.filter({ visible: true }).first()).toBeVisible();
  return found.filter({ visible: true }).evaluateAll((elements) =>
    Promise.all(
      elements.map(async (el) => {
        const url = getComputedStyle(el, '::before').backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
        const svg = url ? await (await fetch(url.replace(/\\"/g, '"'))).text() : '';
        const found = svg.match(/<svg[^>]*\sid=["']mark-(\d)["']/)?.[1];
        const outline = new DOMParser()
          .parseFromString(svg || '<svg/>', 'image/svg+xml')
          .querySelector('.outline[stroke], .outline [stroke]');
        return {
          width: parseFloat(getComputedStyle(el).width),
          // Sin `content`, el `::before` no se pinta aunque tenga fondo.
          content: getComputedStyle(el, '::before').content,
          level: found === undefined ? null : Number(found),
          on: el.getAttribute('data-on'),
          hidden: el.getAttribute('aria-hidden'),
          outline: outline?.getAttribute('stroke')?.toUpperCase() ?? null,
        };
      }),
    ),
  );
}

/** Cada marca visible usa el archivo de su ancho, es decorativa y no queda el trazo anterior. */
async function checkMarks(page: Page, where: string, atLeast: number, root: Page | Locator = page) {
  const seen = await marks(root);
  expect(seen.length, `${where}: marcas visibles`).toBeGreaterThanOrEqual(atLeast);
  for (const m of seen) {
    const id = `${where}: marca de ${m.width} px`;
    expect(m.content, `${id}: se pinta`).toBe('""');
    expect(m.level, `${id}: archivo`).toBe(level(m.width));
    expect(m.hidden, `${id}: aria-hidden`).toBe('true');
    expect(m.on, `${id}: data-on`).toBeNull();
  }
  await expect(page.locator('path[d^="M28.79"]'), `${where}: logo anterior`).toHaveCount(0);
  return seen;
}

const linkMark = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).locator('.brand-mark');

// AC-VIS-07
test('AC-VIS-07: las páginas públicas y el reporte compartido llevan el logo nuevo', async ({ page }) => {
  const pages = [
    ['/', 'Horbit, inicio', 3],
    ['/login', 'Horbit, ir al inicio', 1],
    ['/privacidad', 'Horbit, ir al inicio', 1],
    ['/terminos', 'Horbit, ir al inicio', 1],
    ['/no-existe', 'Horbit, ir al inicio', 1],
    ['/reporte#no-existe', 'Horbit, ir al inicio', 1],
  ] as const;
  for (const size of [DESKTOP, MOBILE]) {
    await page.setViewportSize(size);
    for (const [url, link, atLeast] of pages) {
      await page.goto(url);
      await expect(linkMark(page, link), `${url}: enlace «${link}»`).toBeVisible();
      // En la portada se cuentan la cabecera, la captura de producto y el pie.
      await checkMarks(page, `${url} a ${size.width}`, atLeast);
    }
  }
});

// AC-VIS-07
test('AC-VIS-07: la app lleva el logo nuevo en la carga, las barras y la cabecera móvil', async ({ page }) => {
  await registerUser(page.request);

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/v1/auth/me', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/app/dashboard');
  const loading = page.getByRole('status', { name: 'Cargando tu cuenta' });
  await checkMarks(page, 'carga de la cuenta', 1, loading);
  release();
  await expect(loading).toBeHidden();

  // Barra ancha, barra estrecha y cabecera móvil.
  for (const size of [DESKTOP, { width: 900, height: 900 }, MOBILE]) {
    await page.setViewportSize(size);
    await page.goto('/app/activities');
    // Solo una de las tres barras está visible en cada ancho.
    await expect(linkMark(page, 'Horbit, ir al dashboard').filter({ visible: true })).toHaveCount(1);
    await checkMarks(page, `app a ${size.width}`, 1);
  }
});

// AC-VIS-07 y 09: el único uso sobre blanco, a 12 px.
test('AC-VIS-07: la vista previa del PDF usa la versión para fondo claro', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await registerUser(page.request);
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id, 'Tablero');
  await createEntry(page.request, task.id, bogota('2026-11-10', '09:00'), bogota('2026-11-10', '11:00'));
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  await page.getByRole('button', { name: 'Exportar cuenta de cobro PDF' }).click();
  const preview = page.getByRole('dialog', { name: 'Exportar cuenta de cobro' }).locator('figure');

  const [m, ...rest] = await marks(preview);
  expect(rest).toHaveLength(0);
  expect(m).toMatchObject({ width: 12, content: '""', level: 0, on: 'paper', hidden: 'true' });
  // El contorno de la versión clara es el oscuro (el de fondo oscuro no llega a 3:1 sobre blanco).
  expect(m.outline).toBe('#8A2A06');
});

// AC-VIS-09
test('AC-VIS-09: el favicon muestra el dibujo simple a 16 px y el detallado a 32 px', async ({ page }) => {
  await page.goto('/login');
  for (const [size, shown, gone] of [
    [16, 'small', 'large'],
    [32, 'large', 'small'],
  ] as const) {
    await page.evaluate((px) => {
      const frame = document.createElement('iframe');
      frame.id = `favicon-${px}`;
      frame.src = '/favicon.svg';
      frame.style.cssText = `position:fixed;top:0;left:0;border:0;width:${px}px;height:${px}px`;
      document.body.append(frame);
    }, size);
    const frame = page.frameLocator(`#favicon-${size}`);
    const group = (name: string) => frame.locator(`[class~="${name}"], [id="${name}"]`);
    await expect(group(shown).locator('.planet'), `a ${size} px se ve ${shown}`).toBeVisible();
    await expect(group(gone).locator('.planet'), `a ${size} px no se ve ${gone}`).toBeHidden();
  }
});

// AC-VIS-10
test('AC-VIS-10: las páginas públicas anuncian la imagen nueva, de 1200 × 630', async ({ page }) => {
  const pages = [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/privacidad',
    '/terminos',
    '/reporte',
    '/no-existe',
  ];
  for (const url of pages) {
    const html = await (await page.request.get(url)).text();
    for (const key of ['og:image', 'twitter:image']) {
      const content = html.match(new RegExp(`(?:property|name)="${key}" content="([^"]*)"`))?.[1];
      expect.soft(content && new URL(content).pathname + new URL(content).search, `${url}: ${key}`).toBe('/og.png?v=3');
    }
  }
  const png = await (await page.request.get('/og.png?v=3')).body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

// AC-VIS-10
test('AC-VIS-10: en la imagen para redes ningún planeta toca a otro ni tapa el sol', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(pathToFileURL(path.resolve(here, '../scripts/og/og.html')).href);
  const circles = (selector: string) =>
    page.locator(selector).evaluateAll((elements) =>
      elements.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 };
      }),
    );
  const planets = await circles('.planet:not(.brand-mark .planet)');
  const logos = (await circles('.brand-mark')).sort((a, b) => b.r - a.r);
  expect(planets).toHaveLength(5);
  expect(logos, 'el sol y el logo').toHaveLength(2);
  const sun = logos[0];
  expect(sun.r * 2, 'sol de radio 64').toBeCloseTo(64 / 0.3, 0);

  // Las cajas no bastan: el sol (213 px), el logo (40 px) y los planetas tienen que pintarse.
  const painted = await page.locator('.brand-mark').evaluateAll((elements) =>
    elements
      .sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)
      .map((el) => {
        // El nombre del archivo se lee del estilo, sin cargarlo: desde file:// no hace falta permiso.
        const before = getComputedStyle(el, '::before');
        return [before.content, before.backgroundImage.match(/brand\/(mark-[\w-]+)\.svg/)?.[1]];
      }),
  );
  expect(painted, 'sol y logo').toEqual([
    ['""', 'mark-3'],
    ['""', 'mark-2'],
  ]);
  const skins = await page
    .locator('.planet:not(.brand-mark .planet)')
    .evaluateAll((elements) =>
      elements.map((el) => [
        getComputedStyle(el).backgroundImage.includes('gradient('),
        getComputedStyle(el, '::after').content,
      ]),
    );
  expect(skins, 'planetas con los estilos de .planet').toEqual(Array(5).fill([true, '""']));

  const touching: string[] = [];
  planets.forEach((a, i) => {
    // `sun.r` es media caja del logo: envuelve también el anillo.
    for (const [j, b] of [...planets.slice(i + 1), sun].entries())
      if (Math.hypot(a.x - b.x, a.y - b.y) <= a.r + b.r) touching.push(`planeta ${i} con ${i + 1 + j}`);
  });
  expect(touching).toEqual([]);
});

// ── Sistemas de órbitas (AC-VIS-12) ──

/** Lienzo, líneas, tamaño del sol y planetas de hoy: [radio, ángulo, diámetro, segundos por vuelta]. */
interface System {
  canvas: number;
  sun: number;
  ellipses: string[];
  planets: [number, number, number, number][];
}
const line = (cx: number, cy: number, r: number, k: number, tilt: number, color: string, dash = '') =>
  [cx, cy, r, +(r * k).toFixed(2), `rotate(${tilt} ${cx} ${cy})`, color, dash].join(' ');
const FAINT = 'rgb(245 245 247 / 0.24)';
const DASHED = 'rgb(245 245 247 / 0.32)';

const HERO: System = {
  canvas: 860,
  sun: 45,
  ellipses: [
    ...[150, 245, 335].map((r) => line(430, 300, r, 0.36, -10, FAINT)),
    line(430, 300, 420, 0.36, -10, DASHED, '3 6'),
  ],
  planets: [
    [335, -100, 30, 120],
    [245, -45, 56, 80],
    [150, 150, 40, 50],
    [335, 128, 34, 120],
    [150, 60, 14, 50],
    [420, 8, 20, 170],
    [420, 178, 16, 170],
  ],
};
const SHOT_DESKTOP: System = {
  canvas: 520,
  sun: 22,
  ellipses: [90, 150, 205].map((r) => line(260, 150, r, 0.4, -12, FAINT)),
  planets: [
    [90, 40, 26, 60],
    [150, 160, 22, 84],
    [150, -30, 18, 84],
    [205, 120, 16, 110],
  ],
};
const SHOT_MOBILE: System = {
  canvas: 320,
  sun: 14,
  ellipses: [55, 95, 135].map((r) => line(160, 95, r, 0.4, -12, FAINT)),
  planets: [
    [55, 200, 16, 60],
    [95, 20, 14, 84],
    [95, 210, 11, 84],
    [135, 110, 10, 110],
  ],
};
const LOGIN: System = {
  canvas: 780,
  sun: 48,
  ellipses: [
    ...[154, 248].map((r) => line(470, 180, r, 0.3, -20, FAINT)),
    line(470, 180, 330, 0.3, -20, DASHED, '3 6'),
  ],
  planets: [
    [154, 148, 40, 46],
    [154, 255, 18, 46],
    [248, -15, 58, 78],
    [248, 95, 22, 78],
    [330, -70, 28, 120],
  ],
};
/** Con 1, 2 y 4 minutos: tamaño 16 + √(horas ÷ máximo) × 16; la más reciente va en la órbita interior. */
const TU_ORBITA: System = {
  canvas: 520,
  sun: 23.25,
  ellipses: [96, 156, 214].map((r) => line(260, 238, r, 0.4, -12, '#3A3A48')),
  planets: [
    [96, 25, 32, 70],
    [156, 72, 27.3, 96],
    [214, 119, 24, 124],
  ],
};

/** Sistema de órbitas visible número `index` (el orden del documento). */
const system = (page: Page, index: number) => page.locator('.orbit-system').filter({ visible: true }).nth(index);

/** AC-VIS-12, protección: las líneas y el tamaño, el recorrido y la velocidad de los planetas. */
async function checkOrbits(page: Page, index: number, expected: System, where: string) {
  const root = system(page, index);
  await expect(root.locator('.orbit-arm').first()).toBeAttached();
  const seen = await root.evaluate((el: HTMLElement) => {
    const canvas = el.querySelector('svg:has(> ellipse)') as SVGSVGElement;
    const width = canvas.viewBox.baseVal.width;
    const unit = parseFloat(getComputedStyle(el).width) / width;
    return {
      canvas: width,
      ellipses: [...canvas.querySelectorAll(':scope > ellipse')].map((e) =>
        ['cx', 'cy', 'rx', 'ry', 'transform', 'stroke', 'stroke-dasharray']
          .map((name) => {
            const value = e.getAttribute(name) ?? '';
            return name === 'ry' ? String(+Number(value).toFixed(2)) : value;
          })
          .join(' '),
      ),
      planets: [...el.querySelectorAll<HTMLElement>('.orbit-arm')].map((arm) => {
        const body = arm.querySelector<HTMLElement>('.orbit-body')!;
        const planet = body.querySelector<HTMLElement>('.planet')!;
        const seconds = parseFloat(getComputedStyle(arm).animationDuration);
        return {
          r: (parseFloat(body.style.getPropertyValue('--r')) / 100) * width,
          angle: parseFloat(arm.style.getPropertyValue('--a')),
          size: parseFloat(getComputedStyle(planet).width) / unit,
          seconds,
          back: parseFloat(getComputedStyle(body).animationDuration),
        };
      }),
    };
  });
  expect(seen.canvas, `${where}: lienzo`).toBe(expected.canvas);
  expect(seen.ellipses, `${where}: líneas`).toEqual(expected.ellipses);
  expect(seen.planets, `${where}: planetas`).toHaveLength(expected.planets.length);
  seen.planets.forEach((p, i) => {
    const [r, angle, size, seconds] = expected.planets[i];
    expect(p.r, `${where}: recorrido del planeta ${i}`).toBeCloseTo(r, 1);
    expect(p.size, `${where}: tamaño del planeta ${i}`).toBeCloseTo(size, 0);
    expect([p.angle, p.seconds, p.back], `${where}: ángulo y vuelta del planeta ${i}`).toEqual([
      angle,
      seconds,
      seconds,
    ]);
  });
}

/**
 * AC-VIS-12: el sol es el logo, centrado en las órbitas, del tamaño del diseño (caja = radio ÷ 0,3) y
 * con el anillo, medido sobre los trazados del propio SVG, dentro de la primera línea.
 */
async function checkSun(page: Page, index: number, expected: System, where: string) {
  const root = system(page, index);
  await expect(root.locator('.brand-mark'), `${where}: sol`).toHaveCount(1);
  await expect(root.locator('circle[stroke]'), `${where}: sol anterior`).toHaveCount(0);
  const [m] = await marks(root);
  expect(m.content, `${where}: el sol se pinta`).toBe('""');
  expect(m.level, `${where}: archivo del sol (${m.width} px)`).toBe(level(m.width));

  const seen = await root.evaluate(async (el: HTMLElement) => {
    const mark = el.querySelector<HTMLElement>('.brand-mark')!;
    const canvas = el.querySelector('svg:has(> ellipse)') as SVGSVGElement;
    const first = [...canvas.querySelectorAll(':scope > ellipse')].sort(
      (a, b) => +a.getAttribute('rx')! - +b.getAttribute('rx')!,
    )[0];
    const ctm = canvas.getScreenCTM()!;
    const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((name) => Number(first.getAttribute(name)));
    const center = new DOMPoint(cx, cy).matrixTransform(ctm);
    const box = mark.getBoundingClientRect();

    // Puntos del anillo, en fracciones de la caja del logo.
    const url = getComputedStyle(mark, '::before').backgroundImage.slice(5, -2).replace(/\\"/g, '"');
    const host = document.createElement('div');
    host.innerHTML = await (await fetch(url)).text();
    document.body.append(host);
    const svg = host.querySelector('svg')!;
    const view = svg.viewBox.baseVal;
    svg.setAttribute('width', String(view.width));
    svg.setAttribute('height', String(view.height));
    const origin = svg.getScreenCTM()!.inverse();
    const ring = [
      ...svg.querySelectorAll<SVGGeometryElement>(
        ':is(.ring-back, .ring-front) :is(path, ellipse), :is(path, ellipse):is(.ring-back, .ring-front)',
      ),
    ].flatMap((path) => {
      const toView = origin.multiply(path.getScreenCTM()!);
      const length = path.getTotalLength();
      return Array.from({ length: 200 }, (_, i) => {
        const p = path.getPointAtLength((length * i) / 199).matrixTransform(toView);
        return { x: p.x / view.width - 0.5, y: p.y / view.height - 0.5 };
      });
    });
    host.remove();

    // Cada punto del anillo, llevado al marco de la primera órbita: 1 es la propia línea.
    const tilt = Number(first.getAttribute('transform')!.match(/rotate\(([-\d.]+)/)![1]) * (Math.PI / 180);
    const reach = Math.max(
      ...ring.map(({ x, y }) => {
        const dx = (box.x + box.width / 2 + x * box.width - center.x) / ctm.a;
        const dy = (box.y + box.height / 2 + y * box.height - center.y) / ctm.a;
        return Math.hypot(
          (dx * Math.cos(tilt) + dy * Math.sin(tilt)) / rx,
          (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / ry,
        );
      }),
    );
    return {
      points: ring.length,
      reach,
      box: box.width / ctm.a,
      off: Math.hypot(box.x + box.width / 2 - center.x, box.y + box.height / 2 - center.y),
    };
  });
  expect(seen.points, `${where}: trazados del anillo`).toBeGreaterThan(0);
  expect(seen.off, `${where}: sol centrado`).toBeLessThan(1);
  expect(seen.box, `${where}: caja del sol en el lienzo`).toBeCloseTo(expected.sun / 0.3, 0);
  expect(seen.reach, `${where}: el anillo no cruza la primera línea`).toBeLessThan(1);
}

/** Abre cada superficie con órbitas y entrega sus sistemas visibles, en el orden del documento. */
async function visitSystems(page: Page, check: typeof checkOrbits, where: 'public' | 'app') {
  if (where === 'app') {
    await registerUser(page.request);
    for (const [name, from, to] of [
      ['Uno', '00:00', '00:01'],
      ['Dos', '00:01', '00:03'],
      ['Tres', '00:03', '00:07'],
    ]) {
      const company = await createCompany(page.request, { name });
      const task = await createTask(page.request, company.id);
      await createEntry(page.request, task.id, bogota(today(), from), bogota(today(), to));
    }
  }
  for (const size of [DESKTOP, MOBILE]) {
    await page.setViewportSize(size);
    const surfaces: [string, System[]][] =
      where === 'app'
        ? [['/app/dashboard', [TU_ORBITA]]]
        : [
            ['/', [HERO, size === MOBILE ? SHOT_MOBILE : SHOT_DESKTOP]],
            ['/login', [LOGIN]],
          ];
    for (const [url, systems] of surfaces) {
      await page.goto(url);
      await expect(page.locator('.orbit-system').filter({ visible: true })).toHaveCount(systems.length);
      for (const [i, expected] of systems.entries())
        await check(page, i, expected, `${url} a ${size.width}, sistema ${i}`);
    }
  }
}

// AC-VIS-12
for (const [where, label] of [
  ['public', 'la portada, sus capturas y el acceso'],
  ['app', '«Tu órbita»'],
] as const) {
  // Protege lo que F1-23 no toca: pasa desde antes del cambio.
  test(`AC-VIS-12: ${label} conservan líneas, tamaños, recorridos y velocidades`, async ({ page }) => {
    await visitSystems(page, checkOrbits, where);
  });
  test(`AC-VIS-12: en ${label} el sol es el logo y su anillo no cruza la primera línea`, async ({ page }) => {
    await visitSystems(page, checkSun, where);
  });
}
