import { expect, test, type Locator, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, pick, pickDate, registerUser } from './support';

test('AC-TASK-10: registrar una actividad con horas y ver duración e importe calculados', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { rate: '90000' });
  await page.goto('/app/activities');

  await page.getByRole('button', { name: 'Nueva actividad' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
  await pick(dialog.getByRole('combobox', { name: 'Empresa' }), company.name);
  await dialog.getByLabel('Actividad', { exact: true }).fill('Rediseño de la tienda');
  await dialog.getByLabel('Registrar ya las horas trabajadas').check();
  await pickDate(dialog.getByRole('combobox', { name: 'Fecha', exact: true }), '2026-11-20');
  await dialog.getByRole('textbox', { name: 'Inicio', exact: true }).fill('09:00');
  await dialog.getByRole('textbox', { name: 'Fin', exact: true }).fill('11:30');
  await dialog.getByRole('button', { name: 'Crear actividad' }).click();
  await expect(dialog).toBeHidden();

  // Al crearla se abre su detalle: 2 h 30 min a $ 90.000 la hora, calculado por el backend.
  const stat = (label: string) => page.locator('dt', { hasText: new RegExp(`^${label}$`) }).locator('+ dd');
  await expect(stat('Horas')).toHaveText('2 h 30 min');
  await expect(stat('Importe')).toHaveText(/^\$\s225\.000$/);
});

/** Controles «Mover «título»» visibles, en el orden en que se ven. */
const movers = (page: Page) => page.getByRole('button', { name: /^Mover «/ });
const mover = (page: Page, title: string) => page.getByRole('button', { name: `Mover «${title}»` });
const action = (page: Page, name: RegExp) => page.getByRole('button', { name });
const UP = /subir un puesto/i;
const DOWN = /bajar un puesto/i;
const TOP = /al principio/i;

async function expectOrder(page: Page, titles: string[]) {
  await expect
    .poll(() =>
      movers(page).evaluateAll((els) =>
        els.map((e) => /«(.*)»/.exec(e.getAttribute('aria-label') ?? e.textContent ?? '')?.[1]),
      ),
    )
    .toEqual(titles);
}

const announced = (page: Page, position: string) =>
  expect(page.getByRole('status').filter({ hasText: position })).toHaveCount(1);

async function seed(page: Page, titles: string[]) {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  // Una a una: el orden de creación es el orden de la lista (misma prioridad).
  for (const title of titles) await createTask(page.request, company.id, title);
}

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2, width: box!.width, height: box!.height };
}

test('AC-TASK-14: arrastrar con ratón y el orden sigue al recargar', async ({ page }) => {
  await seed(page, ['Alfa', 'Beta', 'Gama']);
  await page.goto('/app/activities');
  await expectOrder(page, ['Alfa', 'Beta', 'Gama']);

  const from = await center(mover(page, 'Gama'));
  const to = await center(mover(page, 'Alfa'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();

  await expectOrder(page, ['Gama', 'Alfa', 'Beta']);
  await announced(page, 'Puesto 1 de 3');
  await page.reload();
  await expectOrder(page, ['Gama', 'Alfa', 'Beta']);
});

test('AC-TASK-14: subir, bajar y mover al principio solo con teclado, con foco y anuncio', async ({ page }) => {
  await seed(page, ['Alfa', 'Beta', 'Gama']);
  await page.goto('/app/activities');

  const run = async (title: string, name: RegExp) => {
    await mover(page, title).press('Enter');
    await action(page, name).press('Enter');
  };

  await run('Gama', UP);
  await expectOrder(page, ['Alfa', 'Gama', 'Beta']);
  await announced(page, 'Puesto 2 de 3');
  await expect(mover(page, 'Gama')).toBeFocused();

  await run('Alfa', DOWN);
  await expectOrder(page, ['Gama', 'Alfa', 'Beta']);
  await announced(page, 'Puesto 2 de 3');
  await expect(mover(page, 'Alfa')).toBeFocused();

  await run('Beta', TOP);
  await expectOrder(page, ['Beta', 'Gama', 'Alfa']);
  await announced(page, 'Puesto 1 de 3');
  await expect(mover(page, 'Beta')).toBeFocused();

  await page.reload();
  await expectOrder(page, ['Beta', 'Gama', 'Alfa']);
});

test('AC-TASK-14: cruzar de página sin arrastrar', async ({ page }) => {
  test.slow(); // 52 actividades: dos páginas de 50.
  const titles = Array.from({ length: 52 }, (_, i) => `Actividad ${String(i + 1).padStart(2, '0')}`);
  await seed(page, titles);

  await page.goto('/app/activities?page=1');
  await expectOrder(page, ['Actividad 51', 'Actividad 52']);
  await mover(page, 'Actividad 51').click();
  await action(page, UP).click();

  await announced(page, 'Puesto 50 de 52');
  await expectOrder(page, ['Actividad 50', 'Actividad 52']);
  // La actividad salió de la página: el foco va a la lista, no se pierde en el documento.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const el = document.activeElement;
        return !!el && el !== document.body && (el.matches('table, ul, tbody') || !!el.querySelector('table, ul'));
      }),
    )
    .toBe(true);

  await mover(page, 'Actividad 52').click();
  await action(page, TOP).click();
  await announced(page, 'Puesto 1 de 52');
  await page.goto('/app/activities');
  await expect(movers(page).first()).toHaveAccessibleName('Mover «Actividad 52»');
  await expect(movers(page).last()).toHaveAccessibleName('Mover «Actividad 49»');
});

test('AC-TASK-14: si falla el guardado, la actividad vuelve a su lugar y sale un aviso', async ({ page }) => {
  await seed(page, ['Alfa', 'Beta']);
  await page.goto('/app/activities');
  await page.route('**/api/v1/tasks/*/move', (route) => route.abort());

  await mover(page, 'Beta').click();
  await action(page, UP).click();

  await expect(page.getByRole('alert').getByRole('button', { name: 'Cerrar aviso' })).toBeVisible();
  await expectOrder(page, ['Alfa', 'Beta']);
});

test.describe('en táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  /** Dedo real por CDP: `dispatchEvent` de Playwright no genera Pointer Events ni desplaza la página. */
  async function swipe(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const cdp = await page.context().newCDPSession(page);
    const point = (x: number, y: number) => ({ touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(from.x, from.y) });
    for (let i = 1; i <= 12; i++) {
      const at = point(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at });
    }
    // El dedo se detiene antes de levantarse: si sale con velocidad, Chromium descarta la pulsación siguiente.
    await page.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(to.x, to.y) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }

  test('AC-TASK-14: arrastrar con el dedo y mover con toques', async ({ page }) => {
    await seed(page, ['Alfa', 'Beta', 'Gama']);
    await page.goto('/app/activities');
    await expectOrder(page, ['Alfa', 'Beta', 'Gama']);

    const from = await center(mover(page, 'Beta'));
    expect(from.width).toBeGreaterThanOrEqual(44);
    expect(from.height).toBeGreaterThanOrEqual(44);
    await swipe(page, from, await center(mover(page, 'Alfa')));
    await expectOrder(page, ['Beta', 'Alfa', 'Gama']);

    await mover(page, 'Gama').tap();
    await action(page, TOP).tap();
    await expectOrder(page, ['Gama', 'Beta', 'Alfa']);
    await page.reload();
    await expectOrder(page, ['Gama', 'Beta', 'Alfa']);
  });

  test('AC-TASK-14: fuera del control, el dedo desplaza la página', async ({ page }) => {
    const titles = Array.from({ length: 12 }, (_, i) => `Actividad ${i + 1}`);
    await seed(page, titles);
    await page.goto('/app/activities');
    await expectOrder(page, titles);

    const first = mover(page, 'Actividad 1');
    const before = await center(first);
    const title = await center(page.getByRole('button', { name: 'Actividad 3', exact: true }));
    await swipe(page, title, { x: title.x, y: title.y - 300 });
    await expect.poll(async () => (await center(first)).y).toBeLessThan(before.y - 100);
    await expectOrder(page, titles);
  });
});

const stateFilter = (page: Page) => page.getByRole('combobox', { name: /^(Filtrar por estado|Estado)$/ });

/** Títulos de la lista (el botón que abre el detalle). */
const row = (page: Page, title: string) => page.getByRole('button', { name: title, exact: true });

test('AC-TASK-16: un desplegable filtra por un solo estado', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  await createTask(page.request, company.id, 'Por hacer', { status: 'pending' });
  await createTask(page.request, company.id, 'Haciendo');
  await page.goto('/app/activities?page=1');

  const filter = stateFilter(page);
  await filter.click();
  await expect(page.getByRole('option')).toHaveText([
    'Todos los estados',
    'Pendiente',
    'En curso',
    'En aprobación',
    'Entregada',
    'Cancelada',
  ]);
  await expect(page.getByRole('listbox')).not.toHaveAttribute('aria-multiselectable', 'true'); // solo uno

  await pick(filter, 'Pendiente');
  await expect(page).toHaveURL(/\/app\/activities\?status=pending$/); // vuelve a la primera página
  await expect(row(page, 'Por hacer')).toBeVisible();
  await expect(row(page, 'Haciendo')).toHaveCount(0);

  await pick(filter, 'En curso');
  await expect(page).toHaveURL(/\?status=in_progress$/);
  await expect(row(page, 'Haciendo')).toBeVisible();
  await expect(row(page, 'Por hacer')).toHaveCount(0);

  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(filter).toHaveText('Todos los estados');
  await expect(page).not.toHaveURL(/status=/);
  await expect(row(page, 'Por hacer')).toBeVisible();
  await expect(row(page, 'Haciendo')).toBeVisible();
});

test('AC-TASK-16: el enlace del tablero y una dirección con varios estados', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  await createTask(page.request, company.id, 'Por hacer', { status: 'pending' });
  await createTask(page.request, company.id, 'Lista', { status: 'completed' });

  await page.goto('/app/dashboard');
  await page.locator('a[href="/app/activities?status=pending"]').click();
  await expect(stateFilter(page)).toHaveText('Pendiente');
  await expect(row(page, 'Por hacer')).toBeVisible();
  await expect(row(page, 'Lista')).toHaveCount(0);

  // E14: manda el primer estado válido.
  await page.goto('/app/activities?status=otro&status=completed&status=pending');
  await expect(stateFilter(page)).toHaveText('En aprobación');
  await expect(row(page, 'Lista')).toBeVisible();
  await expect(row(page, 'Por hacer')).toHaveCount(0);
});

test.describe('en tarjetas', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('AC-TASK-14: el autodesplazamiento se detiene al final de la lista', async ({ page }) => {
    const titles = Array.from({ length: 12 }, (_, i) => `Actividad ${i + 1}`);
    await seed(page, titles);
    await page.goto('/app/activities');
    await expectOrder(page, titles);

    const height = () => page.evaluate(() => document.documentElement.scrollHeight);
    const before = await height();
    const from = await center(mover(page, 'Actividad 1'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, 844 - 10, { steps: 8 });

    // Se detiene: 30 fotogramas seguidos sin moverse, ya lejos del principio.
    await page.waitForFunction(
      () => {
        const w = window as unknown as { last?: number; still?: number };
        w.still = window.scrollY > 0 && w.last === window.scrollY ? (w.still ?? 0) + 1 : 0;
        w.last = window.scrollY;
        return w.still >= 30;
      },
      undefined,
      { polling: 'raf', timeout: 10_000 },
    );
    expect(await height()).toBe(before);

    await page.keyboard.press('Escape');
    await page.mouse.up();
  });
});

test('AC-TASK-14: sin `priority` en la respuesta y con estados mezclados, no hay separador ni error', async ({
  page,
}) => {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  await createTask(page.request, company.id, 'Abierta uno');
  await createTask(page.request, company.id, 'Cerrada', { status: 'delivered' });
  await createTask(page.request, company.id, 'Abierta dos', { status: 'pending' });

  // El backend anterior al despliegue: sin `priority` y con las cerradas intercaladas.
  await page.route(/\/api\/v1\/tasks(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { items: { title: string; priority?: string }[] };
    const mixed = ['Abierta uno', 'Cerrada', 'Abierta dos'];
    body.items.sort((a, b) => mixed.indexOf(a.title) - mixed.indexOf(b.title));
    for (const item of body.items) delete item.priority;
    await route.fulfill({ response, json: body });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/app/activities');

  for (const title of ['Abierta uno', 'Cerrada', 'Abierta dos']) await expect(row(page, title)).toBeVisible();
  await expect(page.getByText('Entregadas y canceladas')).toHaveCount(0);
  await expect(movers(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

// AC-TASK-17
const STATUSES = ['Pendiente', 'En curso', 'En aprobación', 'Entregada', 'Cancelada'];

/** Abre el selector de estado, comprueba las cinco opciones con icono y elige una; devuelve lo guardado. */
async function changeStatus(page: Page, control: Locator, to: string) {
  await control.click();
  const options = page.getByRole('option');
  await expect(options).toHaveText(STATUSES);
  for (const name of STATUSES) await expect(page.getByRole('option', { name }).locator('svg').first()).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/api/v1/tasks/'));
  await page.getByRole('option', { name: to }).click();
  const response = await saved;
  expect(response.ok()).toBeTruthy();
  await expect(control).toContainText(to);
  return ((await response.json()) as { status: string }).status;
}

test('AC-TASK-17: el estado se cambia desde la fila, la tarjeta y el detalle', async ({ page }) => {
  await seed(page, ['Alfa']);
  await page.goto('/app/activities');
  const control = page.getByRole('combobox', { name: 'Estado de Alfa' });
  expect(await changeStatus(page, control, 'Pendiente')).toBe('pending');
  await expect(control).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await changeStatus(page, control, 'En aprobación')).toBe('completed');

  await row(page, 'Alfa').click();
  const detail = page.getByRole('dialog').getByRole('combobox', { name: /^Estado/ });
  expect(await changeStatus(page, detail, 'En curso')).toBe('in_progress');
});

test('AC-TASK-17: a 375 px la cabecera tiene un solo «+» con las dos acciones', async ({ page }) => {
  await seed(page, ['Alfa']);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/app/activities');
  await expect(row(page, 'Alfa')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registrar horas' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nueva actividad' })).toHaveCount(0);
  const more = page.getByRole('button', { name: 'Crear o registrar' });
  const item = (name: string) =>
    page.getByRole('menuitem', { name }).or(page.getByRole('button', { name, exact: true }));

  for (const name of ['Nueva actividad', 'Registrar horas']) {
    await more.click();
    await item(name).click();
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

for (const width of [1024, 1279]) {
  test(`AC-TASK-17: a ${width} px la tabla muestra «Fecha límite» sin desborde`, async ({ page }) => {
    await registerUser(page.request);
    const company = await createCompany(page.request, { name: 'Estudio de diseño del norte', rate: '950000' });
    const task = await createTask(page.request, company.id, 'Rediseño completo del flujo de pago de la tienda', {
      status: 'completed',
      priority: 'medium',
    });
    expect(
      (await page.request.patch(`/api/v1/tasks/${task.id}`, { data: { due_date: '2026-12-12' } })).ok(),
    ).toBeTruthy();
    await createEntry(page.request, task.id, bogota('2026-11-18', '00:00'), bogota('2026-11-18', '23:30'));
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/app/activities');

    await expect(page.getByRole('columnheader', { name: 'Fecha límite' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /12(\/12| dic)/ })).toBeVisible();
    const problems = await page.getByRole('table').evaluate((table) => ({
      scroll: document.documentElement.scrollWidth - window.innerWidth,
      table: table.scrollWidth - table.parentElement!.clientWidth,
      // Celdas cuyo contenido se sale de su columna: es lo que encima un texto sobre el vecino.
      cells: [...table.querySelectorAll('th, td')]
        .filter((cell) => cell.scrollWidth > cell.clientWidth + 1)
        .map((cell) => cell.textContent),
    }));
    expect(problems.scroll).toBeLessThanOrEqual(0);
    expect(problems.table).toBeLessThanOrEqual(0);
    expect(problems.cells).toEqual([]);
  });
}
