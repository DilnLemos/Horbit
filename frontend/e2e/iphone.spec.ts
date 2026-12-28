import { expect, test } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, registerUser } from './support';

/**
 * Interfaz en el iPhone (proyecto `iphone`: WebKit con el perfil del iPhone 16 Pro). WebKit no pinta
 * los campos nativos de iOS ni hace su zoom: aquí se comprueban los estilos que los evitan.
 */
let reportUrl: string;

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

test('los campos miden lo mismo, sin aspecto nativo en fecha y hora, y con letra de 16 px', async ({ page }) => {
  await page.goto('/app/activities');
  await page.getByRole('button', { name: 'Registrar horas' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
  await expect(dialog.getByLabel('Fecha')).toBeVisible();
  const fields = await dialog.locator('select, textarea, input:not([type="checkbox"])').evaluateAll((all) =>
    all.map((el) => {
      const style = getComputedStyle(el);
      return {
        type: (el as HTMLInputElement).type,
        width: (el as HTMLElement).offsetWidth,
        fontSize: parseFloat(style.fontSize),
        appearance: style.appearance,
        minWidth: style.minWidth,
      };
    }),
  );
  expect(new Set(fields.map((f) => f.width)).size).toBe(1);
  for (const field of fields) expect(field.fontSize, field.type).toBeGreaterThanOrEqual(16);
  const native = fields.filter((f) => f.type === 'date' || f.type === 'time');
  expect(native).toHaveLength(3);
  for (const field of native) expect(field).toMatchObject({ appearance: 'none', minWidth: '0px' });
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
