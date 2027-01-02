import { expect, test, type Locator, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, registerUser } from './support';

/**
 * Interfaz en el iPhone (proyecto `iphone`: WebKit con el perfil del iPhone 16 Pro). WebKit no pinta
 * los campos nativos de iOS ni hace su zoom: aquí se comprueban los estilos que los evitan.
 */
let reportUrl: string;

/**
 * Espera a que termine de subir la hoja. Mientras se mueve, WebKit puede dar la posición de dos
 * elementos en instantes distintos, aunque se midan seguidos. Las del fondo (estrellas) no terminan nunca.
 */
const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );

test.beforeEach(async ({ page }) => {
  await registerUser(page.request, 'Iris iPhone');
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id);
  await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
  reportUrl = `reports?company=${company.id}&from=2026-11-01&to=2026-11-30`;
});

test('el texto de la cabecera conserva un ancho legible junto a los botones', async ({ page }) => {
  for (const path of ['dashboard', 'activities', 'calendar', 'companies', 'reports', 'settings']) {
    await page.goto(`/app/${path}`);
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    for (const width of [320, 402, 430, 440]) {
      await page.setViewportSize({ width, height: 800 });
      const box = (await heading.locator('..').boundingBox())!;
      expect(box.width, `${path} a ${width}px`).toBeGreaterThanOrEqual(240);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} a ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('los campos miden lo mismo, sin controles nativos y con letra de 16 px', async ({ page }) => {
  await page.goto('/app/activities?log=1');
  const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
  await expect(dialog.getByLabel('Fecha')).toBeVisible();
  await expect(dialog.locator('select, input[type="date"], input[type="time"]')).toHaveCount(0);
  const fields = await dialog
    .locator('[role="combobox"], textarea, input:not([type="checkbox"]):not([type="search"])')
    .filter({ visible: true })
    .evaluateAll((all) =>
      all.map((el) => {
        // La caja que se ve: el campo de hora lleva su reloj dentro.
        const box = (el.closest('.field') ?? el) as HTMLElement;
        const { left, right, top } = box.getBoundingClientRect();
        return { width: box.offsetWidth, left, right, top, fontSize: parseFloat(getComputedStyle(el).fontSize) };
      }),
    );
  // Empresa, actividad, fecha, inicio, fin, tarifa y nota.
  expect(fields).toHaveLength(7);
  // Diseño aprobado: Inicio y Fin en dos columnas iguales; los demás, a todo el ancho.
  const [company, activity, date, start, end, rate, note] = fields;
  expect(new Set([company, activity, date, rate, note].map((f) => f.width)).size).toBe(1);
  expect(start.width).toBe(end.width);
  expect(start.top).toBe(end.top);
  expect(start.right).toBeLessThan(end.left);
  expect(Math.abs(start.left - company.left)).toBeLessThan(1);
  expect(Math.abs(end.right - company.right)).toBeLessThan(1);
  expect(company.left).toBeGreaterThanOrEqual(0);
  expect(company.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  for (const field of fields) expect(field.fontSize).toBeGreaterThanOrEqual(16);
});

// AC-CTRL-04: a 375 px nada se sale de la pantalla y cada objetivo táctil mide al menos 44 × 44 px.
test('cada control abierto cabe a 375 px y sus objetivos miden 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/app/activities?log=1');
  const dialog = page.getByRole('dialog', { name: 'Registrar horas' });

  async function check(targets: Locator, name: string) {
    await expect(targets.first(), name).toBeVisible();
    await settled(page);
    const boxes = await targets.evaluateAll((all) =>
      all.map((el) => {
        const { left, right, width, height } = el.getBoundingClientRect();
        return { left, right, width, height };
      }),
    );
    for (const box of boxes) {
      expect(box.width, name).toBeGreaterThanOrEqual(44);
      expect(box.height, name).toBeGreaterThanOrEqual(44);
      expect(box.left, name).toBeGreaterThanOrEqual(0);
      expect(box.right, name).toBeLessThanOrEqual(375);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      name,
    ).toBeLessThanOrEqual(0);
  }

  await dialog.getByRole('combobox', { name: 'Empresa' }).tap();
  await check(page.getByRole('option'), 'empresa');
  await page.getByRole('option').first().tap();
  await check(page.getByRole('option'), 'actividad');
  await page.keyboard.press('Escape');

  await dialog.getByRole('combobox', { name: 'Fecha' }).tap();
  await check(page.getByRole('button', { name: / de \d{4}$|^Mes (anterior|siguiente)$|^Ir a hoy$/ }), 'fecha');
  await page.keyboard.press('Escape');

  await dialog
    .getByRole('button', { name: /^Elegir hora/ })
    .first()
    .tap();
  await check(page.getByRole('group', { name: /^(Hora|Minutos)$/ }).getByRole('button'), 'hora');
  await check(page.getByRole('button', { name: 'Listo' }), 'listo');
});

test('los selectores pequeños y los del acceso también usan letra de 16 px', async ({ page, browser, baseURL }) => {
  const guest = await browser.newContext({ baseURL });
  const login = await guest.newPage();
  await login.goto('/login');
  await page.goto('/app/activities');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const target of [page, login]) {
    const field = target.locator('select:visible, input:visible:not([type="checkbox"])');
    await expect(field.first()).toBeVisible();
    const sizes = await field.evaluateAll((all) => all.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  }
  await guest.close();
});

test('la opción activa de los controles segmentados queda dentro del borde', async ({ page }) => {
  for (const path of ['calendar', 'companies', reportUrl]) {
    await page.goto(`/app/${path}`);
    if (path === reportUrl) await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
    const active = page.locator('[role="group"] > button[aria-pressed="true"]:visible').first();
    await expect(active).toBeVisible();
    await settled(page);
    const { above, below, height } = await active.evaluate((el) => {
      const inner = el.getBoundingClientRect();
      const bar = el.parentElement!.getBoundingClientRect();
      return { above: inner.top - bar.top, below: bar.bottom - inner.bottom, height: (el as HTMLElement).offsetHeight };
    });
    expect(height, path).toBeGreaterThanOrEqual(44);
    expect(above, path).toBeGreaterThanOrEqual(3);
    expect(Math.abs(above - below), path).toBeLessThan(1);
  }
});

test('en Inicio, el período y «Registrar horas» comparten línea, y en Reportes no deja huecos', async ({ page }) => {
  await page.goto('/app/dashboard');
  const period = (await page.getByLabel('Período', { exact: true }).last().boundingBox())!;
  const log = (await page.getByRole('link', { name: 'Registrar horas' }).first().boundingBox())!;
  expect(Math.abs(period.y - log.y)).toBeLessThan(4);

  // En Reportes va en columna: el selector sigue pegado a su etiqueta.
  await page.goto(`/app/${reportUrl}`);
  const label = (await page.getByText('Período', { exact: true }).filter({ visible: true }).first().boundingBox())!;
  const select = (await page.getByLabel('Período', { exact: true }).last().boundingBox())!;
  expect(select.y - (label.y + label.height)).toBeLessThan(16);
});

test('la barra inferior es opaca', async ({ page }) => {
  await page.goto('/app/dashboard');
  const bar = page.getByRole('navigation', { name: 'Principal' }).filter({ visible: true });
  await expect(bar).toHaveCSS('background-color', 'rgb(13, 13, 18)');
});

// AC-TASK-14. Playwright no simula un dedo en WebKit: se comprueba que el control retiene el gesto.
test('el control de mover no deja que iOS desplace la página; el resto de la tarjeta sí', async ({ page }) => {
  await page.goto('/app/activities');
  const control = page.getByRole('button', { name: /^Mover «/ });
  await expect(control).toBeVisible();
  const held = (el: Element) => !el.dispatchEvent(new Event('touchmove', { bubbles: true, cancelable: true }));
  expect(await control.locator('svg').evaluate(held)).toBe(true);
  expect(await page.getByRole('combobox', { name: /^Estado de/ }).evaluate(held)).toBe(false);
});

// AC-FEED-06: a 375 px el formulario cabe, sus objetivos miden 44 px y el foco vuelve a «Más».
test('«Reportar o sugerir» desde «Más»: cabe, sin zoom al escribir y devuelve el foco', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/app/dashboard');
  const more = page.getByRole('button', { name: 'Más', exact: true });
  await more.tap();
  await page.getByRole('button', { name: 'Reportar o sugerir' }).tap();
  const dialog = page.getByRole('dialog', { name: 'Reportar o sugerir' });
  const message = dialog.getByRole('textbox', { name: 'Cuéntanos qué pasó' });
  await expect(message).toBeVisible();
  expect(await message.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  for (const name of ['Cerrar', 'Un error', 'Una sugerencia', 'Cancelar', 'Enviar']) {
    const box = (await dialog.getByRole('button', { name, exact: true }).boundingBox())!;
    expect(box.height, name).toBeGreaterThanOrEqual(44);
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(375);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: 'Cancelar' }).tap();
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();
});
