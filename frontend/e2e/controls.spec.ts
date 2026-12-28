import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  bogota,
  createCompany,
  createEntry,
  createTask,
  dayName,
  grantAdmin,
  pick,
  pickActivity,
  pickDate,
  registerUser,
  setPreferences,
} from './support';

/**
 * Controles de selección (controls.spec.md). Corre en Chromium, Firefox y WebKit: nada de aquí usa
 * funciones de un solo motor.
 */

const combo = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('combobox', { name, exact: typeof name === 'string' });
const timeInput = (scope: Page | Locator, name: string) => scope.getByRole('textbox', { name, exact: true });
const options = (page: Page) => page.getByRole('option');

/** La petición que guarda: devuelve su cuerpo. */
async function sentBody(page: Page, method: 'POST' | 'PATCH', path: RegExp, action: () => Promise<void>) {
  const request = page.waitForRequest((r) => r.method() === method && path.test(new URL(r.url()).pathname));
  await action();
  return (await request).postDataJSON() as Record<string, unknown>;
}

async function seed(page: Page) {
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Café Andino' });
  const task = await createTask(page.request, company.id, 'Rediseño de la tienda');
  return { company, task };
}

async function openLog(page: Page) {
  await page.goto('/app/activities?log=1');
  const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('AC-CTRL-01: listas propias', () => {
  test('estado y empresa: opción marcada, icono y color, y el mismo filtro en la URL', async ({ page }) => {
    const { company } = await seed(page);
    const archived = await createCompany(page.request, { name: 'Bruma Films' });
    expect((await page.request.post(`/api/v1/companies/${archived.id}/archive`)).ok()).toBeTruthy();
    await page.goto('/app/activities?status=in_progress');

    const status = combo(page, 'Filtrar por estado');
    await expect(status).toContainText('En curso');
    await status.click();
    await expect(options(page)).toHaveText([
      'Todos los estados',
      'Pendiente',
      'En curso',
      'En aprobación',
      'Entregada',
      'Cancelada',
    ]);
    await expect(page.getByRole('option', { selected: true })).toHaveText('En curso');
    for (const name of ['Pendiente', 'En curso', 'En aprobación', 'Entregada', 'Cancelada']) {
      await expect(page.getByRole('option', { name }).locator('svg').first()).toBeVisible();
    }
    await page.keyboard.press('Escape');

    const companies = combo(page, 'Empresa');
    await companies.click();
    await expect(page.getByRole('option', { name: 'Bruma Films (archivada)' })).toBeVisible();
    await page.getByRole('option', { name: 'Café Andino' }).click();
    await expect(page).toHaveURL(new RegExp(`company=${company.id}`));
    await expect(companies).toContainText('Café Andino');
    await expect(page.locator('select, datalist')).toHaveCount(0);
  });

  test('con más de 8 empresas se busca sin tildes ni mayúsculas, y avisa sin resultados', async ({ page }) => {
    await registerUser(page.request);
    const names = ['Andes', 'Bruma', 'Café Lumbre', 'Casa', 'Estudio', 'Nube', 'Pétalo', 'Río', 'Sol'];
    for (const name of names) await createCompany(page.request, { name });
    await page.goto('/app/activities');
    await combo(page, 'Empresa').click();
    const search = page.getByRole('combobox', { name: /^Buscar empresa/ });
    await search.fill('CAFE');
    await expect(options(page)).toHaveCount(1);
    await expect(options(page)).toContainText('Café Lumbre');
    await search.fill('norteño');
    await expect(options(page)).toHaveCount(0);
    await expect(page.getByText(/coincid/i)).toBeVisible();
  });

  test('actividad nueva: empresa, estado y prioridad guardan lo mismo', async ({ page }) => {
    const { company } = await seed(page);
    await page.goto('/app/activities?new=1');
    const dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
    await dialog.getByRole('textbox', { name: 'Actividad', exact: true }).fill('Logo');
    await pick(combo(dialog, 'Empresa'), 'Café Andino');
    await pick(combo(dialog, 'Estado'), 'En aprobación');
    await pick(combo(dialog, 'Prioridad'), 'Alta');
    const body = await sentBody(page, 'POST', /\/api\/v1\/tasks$/, () =>
      dialog.getByRole('button', { name: 'Crear actividad' }).click(),
    );
    expect(body).toMatchObject({ company_id: company.id, status: 'completed', priority: 'high' });
  });

  test('moneda y zona horaria guardan el mismo valor', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/companies?new=1');
    const dialog = page.getByRole('dialog', { name: 'Nueva empresa' });
    await dialog.getByLabel('Nombre', { exact: true }).fill('Nube Cinco');
    await dialog.getByLabel('Tarifa por hora').fill('40');
    // El nombre de cada opción es su texto visible.
    await pick(combo(dialog, 'Moneda'), /^Dólar estadounidense\s*USD$/);
    const company = await sentBody(page, 'POST', /\/api\/v1\/companies$/, () =>
      dialog.getByRole('button', { name: /^(Crear|Guardar)/ }).click(),
    );
    expect(company).toMatchObject({ currency: 'USD' });

    await page.goto('/app/settings');
    const zone = combo(page, 'Zona horaria');
    await zone.click();
    await page.getByRole('combobox', { name: /^Buscar ciudad/ }).fill('madrid');
    // Ciudad, región y desfase: la región distingue dos ciudades del mismo nombre.
    await page.getByRole('option', { name: /^Madrid\s*Europa\s*GMT\+[12]$/ }).click();
    const me = await sentBody(page, 'PATCH', /\/api\/v1\/me$/, () =>
      page.locator('#tiempo').getByRole('button', { name: 'Guardar cambios' }).click(),
    );
    expect(me).toMatchObject({ timezone: 'Europe/Madrid' });
  });

  test('período en Reportes: las mismas fechas en la URL', async ({ page }) => {
    await seed(page);
    await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
    await page.goto('/app/reports');
    await pick(combo(page, 'Período'), 'Mes anterior');
    await expect(page).toHaveURL(/from=2026-11-01/);
    await expect(page).toHaveURL(/to=2026-11-30/);
  });

  test('administración: rol, orden y autor filtran igual', async ({ page }) => {
    // «Hecha por» trae los 100 primeros admins por correo y la base de desarrollo los acumula: este
    // correo ordena antes que los de cualquier ejecución anterior.
    const email = `0-e2e-${1e13 - Date.now()}-${randomUUID()}@example.com`;
    const admin = await registerUser(page.request, 'Ada Admin', email);
    grantAdmin(admin.email);
    await page.goto('/app/admin/users');
    await pick(combo(page, /^Rol/), 'Admin');
    await expect(page).toHaveURL(/role=admin/);

    await page.goto('/app/admin/audit');
    await pick(combo(page, /^Hecha por/), admin.email);
    await expect(page).toHaveURL(/actor=[0-9a-f-]{36}/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/app/admin/users');
    await pick(combo(page, /^Orden/), 'Correo A–Z');
    await expect(page).toHaveURL(/sort=email&order=asc/);
  });
});

test.describe('AC-CTRL-04: teclado y diálogos', () => {
  test('Esc y tocar fuera cierran solo el control, sin perder lo escrito', async ({ page }) => {
    await seed(page);
    const dialog = await openLog(page);
    await dialog.getByLabel('Nota (opcional)').fill('Reunión de avance');
    const company = combo(dialog, 'Empresa');

    await company.click();
    await expect(company).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(company).toHaveAttribute('aria-expanded', 'false');
    await expect(company).toBeFocused();
    await expect(dialog).toBeVisible();

    // Fuera del panel y sobre «Cancelar»: se cierra la lista y el toque no llega al botón.
    const cancel = (await dialog.getByRole('button', { name: 'Cancelar' }).boundingBox())!;
    await company.click();
    await page.mouse.click(cancel.x + cancel.width / 2, cancel.y + cancel.height / 2);
    await expect(company).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Nota (opcional)')).toHaveValue('Reunión de avance');

    // La lista se ve completa: no la recorta el diálogo.
    await company.click();
    await expect(page.getByRole('option', { name: 'Café Andino' })).toBeInViewport({ ratio: 1 });
  });

  test('empresa, actividad, fecha y hora solo con el teclado', async ({ page }) => {
    await seed(page);
    await page.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));
    const dialog = await openLog(page);

    // Cada lista llega de la API: sin opciones a la vista, Enter no tiene qué elegir.
    await combo(dialog, 'Empresa').press('Enter');
    await expect(page.getByRole('option', { name: 'Café Andino' })).toBeVisible();
    await page.keyboard.press('Enter');
    const activity = combo(dialog, 'Actividad');
    await expect(activity).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option', { name: 'Rediseño de la tienda' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(activity).toContainText('Rediseño de la tienda');
    await expect(activity).toBeFocused();

    const date = combo(dialog, 'Fecha');
    await date.press('Enter');
    await expect(page.getByRole('button', { name: dayName('2026-12-02') })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(date).toBeFocused();
    await expect(date).toContainText(/3 dic\.? 2026/);

    const start = timeInput(dialog, 'Inicio');
    await start.press('Alt+ArrowDown');
    await page.getByRole('group', { name: 'Hora' }).getByRole('button', { name: '09' }).press('Enter');
    await page.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '05' }).press('Enter');
    await expect(start).toHaveValue('09:05');
    await expect(page.getByRole('group', { name: 'Minutos' })).toBeVisible();
    await page.getByRole('button', { name: 'Listo' }).press('Enter');
    await expect(page.getByRole('group', { name: 'Minutos' })).toBeHidden();
    await expect(start).toBeFocused();
  });

  test('en una lista corta las flechas se anuncian y Tab cierra y pasa al siguiente campo', async ({ page }) => {
    const { company } = await seed(page);
    for (const title of ['Catálogo', 'Inventario']) await createTask(page.request, company.id, title);
    const dialog = await openLog(page);
    await pick(combo(dialog, 'Empresa'), 'Café Andino');
    const activity = combo(dialog, 'Actividad');
    await expect(activity).toHaveAttribute('aria-expanded', 'true');
    await expect(options(page)).toHaveCount(3);
    await expect(activity).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const second = await options(page).nth(1).getAttribute('id');
    await expect(activity).toHaveAttribute('aria-activedescendant', second!);
    await page.keyboard.press('Tab');
    await expect(activity).toHaveAttribute('aria-expanded', 'false');
    await expect(combo(dialog, 'Fecha')).toBeFocused();
  });

  test('al abrir una lista larga, la opción elegida queda a la vista', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/settings');
    await combo(page, 'Zona horaria').click();
    const chosen = page.getByRole('option', { selected: true });
    await expect(chosen).toContainText('Bogota');
    await expect(chosen).toBeInViewport({ ratio: 1 });
  });

  for (const [shape, viewport] of [
    ['menú', { width: 1440, height: 900 }],
    ['hoja inferior', { width: 375, height: 812 }],
  ] as const) {
    test(`con movimiento reducido, ${shape}: abre y cierra solo con opacidad`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await seed(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const dialog = await openLog(page);
      await page.evaluate(() => {
        const seen: string[] = [];
        Object.assign(window, { seen });
        const record = (e: Event) =>
          (e.target as Element).closest('[popover]') && seen.push((e as TransitionEvent).propertyName);
        document.addEventListener('transitionrun', record, true);
      });
      const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
      await combo(dialog, 'Empresa').click();
      await expect(page.getByRole('option', { name: 'Café Andino' })).toBeVisible();
      // Sin ninguna transición registrada, la comprobación final no diría nada. Además, cerrar antes
      // del primer fotograma cancela la de entrada y Chromium no la anuncia.
      await expect.poll(seen).toContain('opacity');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('option')).toHaveCount(0);
      // La salida también tiene que haber terminado para haberse anunciado entera.
      await expect
        .poll(() =>
          page.evaluate(() => [...document.querySelectorAll('.picker-box')].flatMap((b) => b.getAnimations()).length),
        )
        .toBe(0);
      expect((await seen()).filter((p) => /transform|translate|scale/.test(p))).toEqual([]);
    });
  }
});

test.describe('AC-CTRL-02: calendario', () => {
  // El navegador en Madrid; la cuenta sigue en Bogotá.
  test.use({ timezoneId: 'Europe/Madrid' });

  test('semana y «hoy» según Configuración, y la misma fecha a la API', async ({ page }) => {
    await seed(page);
    await setPreferences(page.request, { preferences: { week_starts_on: 'sunday' } });
    await page.clock.setFixedTime(new Date('2026-12-03T01:00:00Z')); // 2 dic en Bogotá, 3 dic en Madrid
    const dialog = await openLog(page);
    await pickActivity(dialog, 'Café Andino', 'Rediseño de la tienda');

    const date = combo(dialog, 'Fecha');
    await date.click();
    // Detrás del diálogo está la tabla de Actividades, con sus propios encabezados.
    const calendar = page.getByRole('dialog', { name: 'Elegir fecha' });
    await expect(calendar.getByRole('columnheader').first()).toHaveText('D');
    await expect(page.getByRole('button', { name: dayName('2026-12-02') })).toHaveAttribute('aria-current', 'date');
    await expect(page.getByRole('button', { name: dayName('2026-12-03') })).not.toHaveAttribute('aria-current', 'date');
    await page.keyboard.press('Escape');

    await pickDate(date, '2026-11-20');
    await timeInput(dialog, 'Inicio').fill('09:00');
    await timeInput(dialog, 'Fin').fill('10:00');
    const body = await sentBody(page, 'POST', /\/api\/v1\/time-entries$/, () =>
      dialog.getByRole('button', { name: 'Registrar', exact: true }).click(),
    );
    expect(body.started_at).toBe('2026-11-20T14:00:00.000Z');
  });

  test('la fecha límite se puede quitar', async ({ page }) => {
    const { task } = await seed(page);
    const saved = await page.request.patch(`/api/v1/tasks/${task.id}`, { data: { due_date: '2026-12-12' } });
    expect(saved.ok()).toBeTruthy();
    await page.goto(`/app/activities?id=${task.id}`);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Editar/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog', { name: 'Editar actividad' });
    await combo(dialog, /^Fecha límite/).click();
    await page.getByRole('button', { name: 'Quitar fecha' }).click();
    const body = await sentBody(page, 'PATCH', /\/api\/v1\/tasks\//, () =>
      dialog.getByRole('button', { name: 'Guardar cambios' }).click(),
    );
    expect(body.due_date).toBeNull();
  });

  test('en el período, «Desde» no puede quedar después de «Hasta»', async ({ page }) => {
    await seed(page);
    await page.goto('/app/reports?from=2026-11-10&to=2026-11-20');
    await combo(page, 'Hasta').click();
    await expect(page.getByRole('button', { name: dayName('2026-11-09') })).toBeDisabled();
    await page.getByRole('button', { name: dayName('2026-11-25') }).click();
    await combo(page, 'Desde').click();
    await expect(page.getByRole('button', { name: dayName('2026-11-26') })).toBeDisabled();
    await page.getByRole('button', { name: dayName('2026-11-12') }).click();
    await page.getByRole('button', { name: 'Aplicar' }).click();
    await expect(page).toHaveURL(/from=2026-11-12/);
    await expect(page).toHaveURL(/to=2026-11-25/);
  });
});

test.describe('AC-CTRL-03: hora', () => {
  test('en 12 h se escribe 9:07 p. m. y se guarda como 21:07; lo imposible no se guarda', async ({ page }) => {
    await seed(page);
    await setPreferences(page.request, { preferences: { time_format: '12h' } });
    const dialog = await openLog(page);
    await pickActivity(dialog, 'Café Andino', 'Rediseño de la tienda');
    await pickDate(combo(dialog, 'Fecha'), '2026-11-18');
    const start = timeInput(dialog, 'Inicio');
    const end = timeInput(dialog, 'Fin');
    const submit = dialog.getByRole('button', { name: 'Registrar', exact: true });
    const posts: string[] = [];
    page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/api/v1/time-entries') && posts.push(r.url()));

    for (const wrong of ['25:99', '9:07']) {
      await start.fill(wrong);
      await end.fill('10:00 p. m.');
      await submit.click();
      await expect(start).toHaveAttribute('aria-invalid', 'true');
      await expect(start).toHaveValue(wrong);
    }
    expect(posts).toEqual([]);

    await start.fill('9:07 p. m.');
    const body = await sentBody(page, 'POST', /\/api\/v1\/time-entries$/, () => submit.click());
    expect(body).toMatchObject({ started_at: '2026-11-19T02:07:00.000Z', ended_at: '2026-11-19T03:00:00.000Z' });
  });

  test('«Ahora» y las duraciones completan las horas, también al pasar la medianoche', async ({ page }) => {
    await seed(page);
    await page.clock.setFixedTime(new Date('2026-12-02T15:07:00Z')); // 10:07 en Bogotá
    const dialog = await openLog(page);
    const start = timeInput(dialog, 'Inicio');
    const end = timeInput(dialog, 'Fin');
    await dialog.getByRole('button', { name: 'Ahora en inicio' }).click();
    await expect(start).toHaveValue('10:07');
    await dialog.getByRole('button', { name: 'Ahora en fin' }).click();
    await expect(end).toHaveValue('10:07');

    const durations = dialog.getByRole('group', { name: 'Duración' });
    await expect(durations.getByRole('button')).toHaveText(['30 min', '1 h', '2 h', '4 h']);
    await start.fill('22:00');
    await durations.getByRole('button', { name: '4 h' }).click();
    await expect(end).toHaveValue('02:00');
    await expect(dialog.getByText('Termina el día siguiente.')).toBeVisible();
  });

  test('actividad nueva con horas: duración y los mismos instantes', async ({ page }) => {
    await seed(page);
    await page.goto('/app/activities?new=1');
    const dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
    await dialog.getByRole('textbox', { name: 'Actividad', exact: true }).fill('Logo');
    await pick(combo(dialog, 'Empresa'), 'Café Andino');
    await dialog.getByLabel('Registrar ya las horas trabajadas').check();
    await pickDate(combo(dialog, 'Fecha'), '2026-11-20');
    await timeInput(dialog, 'Inicio').fill('09:00');
    await dialog.getByRole('group', { name: 'Duración' }).getByRole('button', { name: '2 h' }).click();
    await expect(dialog.getByRole('button', { name: 'Ahora en fin' })).toBeVisible();
    const body = await sentBody(page, 'POST', /\/api\/v1\/tasks$/, () =>
      dialog.getByRole('button', { name: 'Crear actividad' }).click(),
    );
    expect(body.initial_entry).toEqual({
      started_at: '2026-11-20T14:00:00.000Z',
      ended_at: '2026-11-20T16:00:00.000Z',
    });
  });

  test('planificar bloque elige la hora en la rejilla, sin «Ahora» ni duraciones', async ({ page }) => {
    await seed(page);
    await page.goto('/app/calendar?view=week&date=2026-11-18&new=1');
    const dialog = page.getByRole('dialog', { name: 'Planificar bloque' });
    await dialog.getByLabel('Qué vas a hacer').fill('Maquetar');
    const start = timeInput(dialog, 'Inicio');
    await start.press('Alt+ArrowDown');
    await page.getByRole('group', { name: 'Hora' }).getByRole('button', { name: '07' }).click();
    await page.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '45' }).click();
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(start).toHaveValue('07:45');
    await expect(dialog.getByRole('button', { name: /^Ahora/ })).toHaveCount(0);
    await expect(dialog.getByRole('group', { name: 'Duración' })).toHaveCount(0);
    const body = await sentBody(page, 'POST', /\/api\/v1\/planned-events$/, () =>
      dialog.getByRole('button', { name: 'Planificar', exact: true }).click(),
    );
    expect(body.starts_at).toBe('2026-11-18T12:45:00.000Z');
  });

  test('editar un registro sin tocar fecha ni horas solo envía la nota', async ({ page }) => {
    const { task } = await seed(page);
    await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
    await page.goto('/app/calendar?view=week&date=2026-11-18');
    await page.getByRole('button', { name: /^Trabajado:/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar registro' });
    await expect(combo(dialog, 'Empresa')).toContainText('Café Andino');
    await expect(combo(dialog, 'Actividad')).toContainText('Rediseño de la tienda');
    await dialog.getByLabel('Nota (opcional)').fill('Ajustes');
    const body = await sentBody(page, 'PATCH', /\/api\/v1\/time-entries\//, () =>
      dialog.getByRole('button', { name: 'Guardar cambios' }).click(),
    );
    expect(body).toEqual({ notes: 'Ajustes' });
  });
});
