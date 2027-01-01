/** visual-identity.spec.md — AC-VIS-01, 03, 04, 05 y 06 (planetas de empresa). */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  bogota,
  createCompany,
  createEntry,
  createPlanned,
  createTask,
  registerUser,
  startTimerSince,
} from './support';

/** Valor guardado, nombre, pastel y profundo. */
const COLORS = [
  ['#7C9CFF', 'Voltio', '#B6C9FF', '#2B3585'],
  ['#4FD1C5', 'Menta', '#95EEDC', '#0B4A40'],
  ['#F6AD55', 'Sol', '#F3D595', '#6B3500'],
  ['#F687B3', 'Chicle', '#FAB2D5', '#7A1650'],
  ['#9AE66E', 'Lima', '#D0EDAA', '#2F4A0C'],
  ['#B794F4', 'Lavanda', '#E8D1FF', '#4B2A86'],
  ['#FC8181', 'Rubí', '#FEB7B2', '#7C1A24'],
  ['#63B3ED', 'Cielo', '#8ADCFA', '#0B4560'],
] as const;

const ARCHIVED_DEEP = 'rgb(99, 101, 116)'; // #636574

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** Franjas por ancho: nada por debajo de 16 px, 1 desde 16, 2 desde 32 y 3 desde 56. */
const level = (width: number) => (width >= 56 ? 3 : width >= 32 ? 2 : width >= 16 ? 1 : 0);

/** Vite incrusta las máscaras como `data:`: el nivel de cada una se reconoce por su `viewBox`. */
const MASK_LEVELS: Record<string, number> = { '100 320 20 20': 1, '86 204 48 48': 2, '78 52 64 64': 3 };

/** Máscaras vistas en cada nivel de detalle. */
type Masks = Map<number, Set<string>>;

/** Comprueba cada planeta pintado dentro de `root` y anota su máscara. */
async function checkPlanets(root: Page | Locator, where: string, masks: Masks, atLeast: number) {
  const planets = root.locator('.planet');
  await expect(planets.first()).toBeAttached();
  const seen = await planets.evaluateAll((elements) =>
    elements
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const own = getComputedStyle(el);
        const width = parseFloat(own.width);
        const pseudo = ['::before', '::after'].map((name) => getComputedStyle(el, name));
        const drawn = pseudo.filter((s) => s.content !== 'none' && s.display !== 'none');
        const outside = (s: CSSStyleDeclaration) =>
          parseFloat(s.width) > width + 0.5 ||
          parseFloat(s.height) > width + 0.5 ||
          parseFloat(s.left) < -0.5 ||
          parseFloat(s.top) < -0.5;
        const spills = (s: CSSStyleDeclaration) =>
          (s.boxShadow !== 'none' && !s.boxShadow.includes('inset')) || s.outlineStyle !== 'none';
        const [before] = pseudo;
        const bands = before.content !== 'none' && before.display !== 'none';
        return {
          width,
          pastel: own.getPropertyValue('--planet-c').trim().toUpperCase(),
          deep: own.getPropertyValue('--planet-d').trim().toUpperCase(),
          light: (own.backgroundImage.match(/gradient\(/g) ?? []).length,
          archived: el.hasAttribute('data-archived'),
          flat: el.hasAttribute('data-flat'),
          mask: bands ? before.maskImage : null,
          fits: !drawn.some(outside) && ![own, ...drawn].some(spills),
        };
      }),
  );

  const problems: string[] = [];
  for (const p of seen) {
    const id = `${where}: planeta de ${p.width.toFixed(1)} px (${p.pastel || 'sin --planet-c'})`;
    if (!COLORS.some(([, , pastel, deep]) => p.pastel === pastel && p.deep === deep))
      problems.push(`${id} no usa un color de la tabla`);
    if (!p.fits) problems.push(`${id} dibuja fuera de su caja`);
    if (!p.archived && p.light < 2) problems.push(`${id} no tiene luz y sombra (${p.light} degradados)`);
    const expected = p.flat ? 0 : level(p.width);
    if (expected === 0) {
      if (p.mask !== null) problems.push(`${id} lleva franjas y no debería`);
    } else if (p.mask === null || p.mask === 'none') {
      problems.push(`${id} no lleva la máscara de franjas`);
    } else {
      const found = MASK_LEVELS[decodeURIComponent(p.mask).match(/viewBox=['"]([^'"]+)/)?.[1] ?? ''];
      if (found !== expected)
        problems.push(`${id} lleva la máscara de nivel ${found ?? 'no reconocido'} y pide la ${expected}`);
      masks.set(expected, (masks.get(expected) ?? new Set()).add(p.mask));
    }
  }
  expect.soft(seen.length, `${where}: planetas pintados`).toBeGreaterThanOrEqual(atLeast);
  expect.soft(problems, where).toEqual([]);
}

/** Cada nivel usa una sola máscara y las tres son distintas. */
function expectThreeMasks(masks: Masks) {
  expect([...masks.keys()].sort()).toEqual([1, 2, 3]);
  expect([...masks.values()].map((set) => set.size)).toEqual([1, 1, 1]);
  expect(new Set([...masks.values()].flatMap((set) => [...set])).size).toBe(3);
}

// AC-VIS-01
test('AC-VIS-01: portada, acceso y 404 pintan los planetas nuevos con el detalle de su tamaño', async ({ page }) => {
  const masks: Masks = new Map();

  await page.goto('/');
  await checkPlanets(page, '/ a 1440', masks, 15);
  await page.setViewportSize({ width: 375, height: 812 });
  await checkPlanets(page, '/ a 375', masks, 10);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/login');
  await checkPlanets(page, '/login', masks, 5);

  await page.goto('/no-existe');
  await checkPlanets(page, '404', masks, 3);

  expectThreeMasks(masks);
});

// AC-VIS-01
test('AC-VIS-01: la app pinta los planetas nuevos y la empresa archivada en gris y con texto', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Estudio Norte', color: '#63B3ED' });
  const old = await createCompany(page.request, { name: 'Café Lumbre', color: '#63B3ED' });
  expect((await page.request.post(`/api/v1/companies/${old.id}/archive`)).ok()).toBeTruthy();
  const task = await createTask(page.request, company.id, 'Catálogo');
  await createEntry(page.request, task.id, bogota(today(), '00:00'), bogota(today(), '00:01'));
  await createPlanned(page.request, {
    title: 'Revisión',
    startsAt: bogota(today(), '23:00'),
    endsAt: bogota(today(), '23:30'),
    companyId: company.id,
  });
  await startTimerSince(page.request, task.id, 30);
  const masks: Masks = new Map();

  await page.goto('/app/dashboard');
  await expect(page.getByRole('link', { name: /^Estudio Norte, .*en marcha/ })).toBeVisible();
  await checkPlanets(page, 'dashboard', masks, 2);

  await page.goto('/app/activities');
  await expect(page.getByText('Catálogo').first()).toBeVisible();
  await checkPlanets(page.getByRole('main'), 'actividades', masks, 1);

  await page.goto('/app/companies?status=all');
  await expect(page.getByRole('heading', { name: 'Café Lumbre' })).toBeVisible();
  await checkPlanets(page.getByRole('main'), 'empresas', masks, 2);

  const card = (name: string) => page.getByRole('article').filter({ hasText: name });
  const look = (scope: Locator) =>
    scope.locator('.planet').evaluate((el) => ({
      archived: el.hasAttribute('data-archived'),
      bands: getComputedStyle(el, '::before').backgroundColor,
      fill: getComputedStyle(el).backgroundImage,
    }));
  const active = await look(card('Estudio Norte'));
  const archived = await look(card('Café Lumbre'));
  expect(active).toMatchObject({ archived: false, bands: rgb('#0B4560') });
  expect(archived).toMatchObject({ archived: true, bands: ARCHIVED_DEEP });
  // Mismo color guardado: el relleno de la archivada tiene que verse distinto (gris, sin luz).
  expect(archived.fill).not.toBe(active.fill);
  await expect(card('Café Lumbre')).toContainText('Archivada');

  await page.goto(`/app/companies?status=all&id=${old.id}`);
  const dialog = page.getByRole('dialog', { name: 'Café Lumbre' });
  await expect(dialog.locator('header')).toContainText('Archivada');
  await checkPlanets(dialog.locator('header'), 'ficha', masks, 1);
  expect(await look(dialog.locator('header'))).toMatchObject({ archived: true, bands: ARCHIVED_DEEP });

  await dialog.getByRole('button', { name: 'Editar empresa' }).click();
  await checkPlanets(page.getByRole('dialog', { name: 'Editar empresa' }), 'selector de color', masks, 8);

  expectThreeMasks(masks);
});

// AC-VIS-03: protege el valor guardado; pasa desde antes del cambio.
test('AC-VIS-03: editar sin tocar el color conserva cada uno de los 8 valores', async ({ page }) => {
  test.setTimeout(90_000);
  await registerUser(page.request);
  for (const [color, name] of COLORS) {
    const company = await createCompany(page.request, { name: `Empresa ${name}`, color });
    await page.goto(`/app/companies?id=${company.id}`);
    await page.getByRole('button', { name: 'Editar empresa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar empresa' });
    await expect(dialog.getByRole('radio', { name, exact: true })).toBeChecked();
    await dialog.getByLabel('Nombre', { exact: true }).fill(`Renombrada ${name}`);
    const saving = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith(`/companies/${company.id}`));
    await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
    const request = await saving;
    expect(request.postDataJSON()).toMatchObject({ name: `Renombrada ${name}`, color });
    expect(await (await request.response())!.json()).toMatchObject({ color });
    await expect(dialog).toBeHidden();
  }
});

// AC-VIS-04: protege barras, calendario y efemérides; pasa desde antes del cambio.
test('AC-VIS-04: calendario, efemérides y barras pintan los tonos de siempre', async ({ page }) => {
  const FILL = rgb('#4FC3FF');
  const TINT = rgb('#DDF3FF');
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Estudio Norte', color: '#63B3ED' });
  const task = await createTask(page.request, company.id, 'Catálogo');
  await createEntry(page.request, task.id, bogota(today(), '00:00'), bogota(today(), '00:30'));
  await createPlanned(page.request, {
    title: 'Revisión',
    startsAt: bogota(today(), '10:00'),
    endsAt: bogota(today(), '11:00'),
    companyId: company.id,
  });

  for (const view of ['week', 'month']) {
    await page.goto(`/app/calendar?view=${view}&date=${today()}`);
    await expect(page.getByRole('button', { name: /^Trabajado:.*Catálogo/ })).toHaveCSS('background-color', FILL);
    await expect(page.getByRole('button', { name: /^Planificado:.*Revisión/ })).toHaveCSS('background-color', TINT);
  }

  await page.goto('/app/dashboard');
  const day = page.locator('ol > li').filter({ hasText: 'Trabajado: Catálogo' });
  await expect(day).toBeVisible();
  const blocks = await day.locator('div > span').evaluateAll((spans) =>
    spans
      .map((el) => getComputedStyle(el))
      .filter((s) => parseFloat(s.borderTopWidth) > 0)
      .map((s) => [s.borderTopStyle, s.backgroundColor]),
  );
  expect(blocks).toEqual([
    ['dashed', TINT],
    ['solid', FILL],
  ]);
  const byCompany = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: 'Estudio Norte', exact: true }) });
  await expect(byCompany.locator('div[aria-hidden="true"] > div')).toHaveCSS('background-color', FILL);
});

// AC-VIS-05
const LONG_NAME = 'Corporación Internacional de Consultoría Estratégica del Pacífico';
for (const width of [375, 1280]) {
  for (const status of ['activa', 'archivada']) {
    test(`AC-VIS-05: ficha ${status} a ${width} px, planeta sin órbita que no tapa nada`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await registerUser(page.request);
      const company = await createCompany(page.request, { name: LONG_NAME });
      if (status === 'archivada')
        expect((await page.request.post(`/api/v1/companies/${company.id}/archive`)).ok()).toBeTruthy();
      await page.goto(`/app/companies?status=all&id=${company.id}`);
      const header = page.getByRole('dialog', { name: LONG_NAME }).locator('header');
      const title = header.getByRole('heading', { name: LONG_NAME });
      await expect(title).toBeVisible();
      // La hoja entra animada: se mide cuando ya está quieta.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
      );

      const planet = header.locator('.planet');
      await expect(planet).toHaveCount(1);
      // Los únicos dibujos SVG de la cabecera son los iconos de los botones: ni órbita ni luna.
      expect(await header.locator('svg').evaluateAll((all) => all.filter((svg) => !svg.closest('button')).length)).toBe(
        0,
      );

      const box = (await planet.boundingBox())!;
      const buttons = await header.getByRole('button').all();
      expect(buttons).toHaveLength(3);
      for (const other of [title, ...buttons]) {
        const o = (await other.boundingBox())!;
        const overlaps =
          box.x < o.x + o.width && o.x < box.x + box.width && box.y < o.y + o.height && o.y < box.y + box.height;
        expect(overlaps, `el planeta tapa ${await other.evaluate((el) => el.textContent || el.ariaLabel)}`).toBe(false);
      }
      const around = (await header.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(around.x);
      expect(box.x + box.width).toBeLessThanOrEqual(around.x + around.width);
    });
  }
}

// AC-VIS-06: protege teclado, nombres y foco; pasa desde antes del cambio.
test('AC-VIS-06: los 8 colores se recorren y eligen con el teclado, con nombre y foco visible', async ({ page }) => {
  await registerUser(page.request);
  await page.goto('/app/companies?new=1');
  const dialog = page.getByRole('dialog', { name: 'Nueva empresa' });
  await dialog.getByLabel('Nombre', { exact: true }).fill('Estudio Norte');
  await dialog.getByLabel('Tarifa por hora').fill('85.000');
  await expect(dialog.getByRole('radio')).toHaveCount(8);
  await dialog.getByLabel('Descripción (opcional)').focus();
  await page.keyboard.press('Tab');

  for (const [i, [, name]] of COLORS.entries()) {
    await page.keyboard.press(i === 0 ? 'Space' : 'ArrowRight');
    const radio = dialog.getByRole('radio', { name, exact: true });
    await expect(radio).toBeFocused();
    await expect(radio).toBeChecked();
    const ring = radio.locator('xpath=following-sibling::span[@aria-hidden="true"]');
    await expect(ring).toHaveCSS('outline-style', 'solid');
    await expect(ring).toHaveCSS('outline-width', '2px');
  }

  const results = await new AxeBuilder({ page })
    .include('dialog')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  const saving = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/v1/companies'));
  await page.keyboard.press('Shift+Tab');
  await dialog.getByLabel('Nombre', { exact: true }).press('Enter');
  expect((await saving).postDataJSON()).toMatchObject({ color: '#63B3ED' });
});

// AC-VIS-06
test('AC-VIS-06: el elegido se ve liso, con una marca de tinta', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { color: '#63B3ED' });
  await page.goto(`/app/companies?id=${company.id}`);
  await page.getByRole('button', { name: 'Editar empresa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar empresa' });
  await expect(dialog.getByRole('radio', { name: 'Cielo', exact: true })).toBeChecked();

  const selected = dialog.locator('input:checked ~ span .planet');
  await expect(selected).toHaveAttribute('data-flat', /.*/);
  await expect(dialog.locator('.planet[data-flat]')).toHaveCount(1);
  expect(await selected.evaluate((el) => getComputedStyle(el, '::before').content)).toBe('none');
  await expect(dialog.locator('input:checked ~ span svg')).toHaveCSS('color', 'rgb(13, 13, 18)');
});
