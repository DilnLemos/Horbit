import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  bogota,
  createCompany,
  createEntry,
  createPlanned,
  createTask,
  grantAdmin,
  pick,
  pickActivity,
  pickDate,
  registerUser,
  setPreferences,
  startTimerSince,
  verificationLink,
} from './support';

/** Reglas WCAG 2.2 A/AA. Cada pantalla se revisa con datos reales, no vacía. */
async function audit(page: Page) {
  expect(await violations(page)).toEqual([]);
}

async function violations(page: Page, ignore: string[] = []): Promise<string[]> {
  // A mitad de un fundido, axe mide un contraste que nadie llega a ver.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === 'running' &&
            a.timeline instanceof DocumentTimeline &&
            a.effect?.getComputedTiming().endTime !== Infinity,
        )
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.flatMap((v) => {
    const nodes = v.nodes.map((n) => n.target.join(' ')).filter((target) => !ignore.includes(`${v.id} ${target}`));
    return nodes.length ? [`${v.id} (${v.impact}): ${nodes.join(', ')}`] : [];
  });
}

/**
 * Lo que axe marca a 375 px en el tablero y Reportes también con todo cerrado: regiones con
 * desplazamiento horizontal sin foco, anteriores a F1-22. Solo esa regla en esos tres elementos.
 */
const BEHIND = [
  'scrollable-region-focusable figure',
  'scrollable-region-focusable section[aria-labelledby="by-task"] > .overflow-x-auto',
  'scrollable-region-focusable section[aria-labelledby="detail"] > .overflow-x-auto',
];

/** Como `audit`, pero sigue: así una corrida dice todos los controles que fallan. */
async function auditOpen(page: Page, control: string, ignore?: string[]) {
  await expect(page.locator('.picker:popover-open'), control).toHaveCount(1);
  expect.soft(await violations(page, ignore), control).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.picker:popover-open'), control).toHaveCount(0);
}

test.describe('accesibilidad (axe, WCAG 2.2 AA)', () => {
  for (const path of ['/', '/login', '/register', '/forgot-password']) {
    test(`página pública ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      await audit(page);
    });
  }

  test('ruta inexistente: 404 propia en español', async ({ page }) => {
    // Hallazgo H-04 del validador: antes salía la 404 genérica de Astro, en inglés.
    const response = await page.goto('/app/no-existe');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: /se salió de órbita/i })).toBeVisible();
    await expect(page.getByText('/app/no-existe')).toBeVisible();
    const routes = page.getByRole('navigation', { name: 'Rutas de regreso' });
    await expect(routes.getByRole('link', { name: /Ir al dashboard/ })).toHaveAttribute('href', '/app/dashboard');
    await expect(routes.getByRole('link', { name: /Página de inicio/ })).toHaveAttribute('href', '/');
    // Devolver el planeta a su órbita anuncia el resultado.
    await page.getByRole('button', { name: 'Devolver el planeta a su órbita' }).click();
    await expect(page.getByRole('status')).toContainText('volvió a su órbita');
    await audit(page);
  });

  test('pantallas de la app con datos', async ({ page }) => {
    test.slow(); // Siembra varios datos y audita varias pantallas: en la corrida completa pasa de 30 s.
    await registerUser(page.request);
    const company = await createCompany(page.request, { name: 'Café Andino S.A.S.' });
    const task = await createTask(page.request, company.id, 'Rediseño de la tienda');
    await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '11:00'));
    await createPlanned(page.request, {
      title: 'Revisión con el cliente',
      startsAt: bogota('2026-11-19', '14:00'),
      endsAt: bogota('2026-11-19', '15:30'),
      companyId: company.id,
    });

    const screens: [string, string][] = [
      ['/app/dashboard', 'Dashboard'],
      ['/app/activities', 'Actividades'],
      ['/app/calendar?view=week&date=2026-11-18', 'Calendario'],
      ['/app/calendar?view=month&date=2026-11-18', 'Calendario'],
      ['/app/companies', 'Empresas'],
      [`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`, 'Reportes'],
      ['/app/settings', 'Configuración'],
    ];
    for (const [path, heading] of screens) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await page.waitForLoadState('networkidle');
        await audit(page);
      });
    }

    // AC-PDF-10: los dos diálogos de PDF de Reportes.
    for (const [button, name] of [
      ['Enviar a aprobación', 'Enviar a aprobación'],
      ['Exportar cuenta de cobro PDF', 'Exportar cuenta de cobro'],
    ] as const) {
      await test.step(`diálogo «${name}»`, async () => {
        await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
        await page.getByRole('button', { name: button }).click();
        await expect(page.getByRole('dialog', { name })).toBeVisible();
        await audit(page);
      });
    }

    // AC-REP-13: el enlace temporal en el diálogo y la página pública que abre.
    await test.step('enlace temporal y /reporte', async () => {
      await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
      await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
      const dialog = page.getByRole('dialog', { name: 'Enviar a aprobación' });
      await dialog.getByRole('button', { name: 'Enlace temporal' }).click();
      await audit(page);
      await dialog.getByRole('button', { name: 'Crear enlace' }).click();
      const url = await dialog.getByRole('textbox', { name: 'Enlace', exact: true }).inputValue();
      await expect(dialog.getByRole('button', { name: /^Revocar/ })).toBeVisible();
      await audit(page);

      await page.goto(`/reporte#${url.split('#')[1]}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Reporte de horas' })).toBeVisible();
      await expect(page.getByText('Detalle de registros')).toBeVisible();
      await audit(page);
      await page.goto('/reporte');
      await expect(page.getByRole('heading', { level: 1, name: 'Este enlace no está disponible' })).toBeVisible();
      await audit(page);
    });

    await test.step('diálogo de nueva actividad', async () => {
      await page.goto('/app/activities?new=1');
      await expect(page.getByRole('dialog', { name: 'Nueva actividad' })).toBeVisible();
      await audit(page);
    });
  });
  test('todos los estados y prioridades, con el menú y el detalle abiertos', async ({ page }) => {
    // AC-TASK-15
    test.slow();
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const statuses = ['pending', 'in_progress', 'completed', 'delivered', 'cancelled'];
    const priorities = ['high', 'medium', 'low'] as const;
    for (const [i, status] of statuses.entries()) {
      const task = await createTask(page.request, company.id, `Actividad ${status}`, {
        status,
        priority: priorities[i % 3],
      });
      if (status !== 'cancelled') {
        await createEntry(
          page.request,
          task.id,
          bogota('2026-11-18', `0${i + 1}:00`),
          bogota('2026-11-18', `0${i + 1}:30`),
        );
      }
    }
    // Registrar horas saca a una pendiente de «Pendiente»: se crea otra sin horas.
    await createTask(page.request, company.id, 'Sin empezar', { status: 'pending' });

    await page.goto('/app/activities');
    await expect(page.getByRole('button', { name: 'Actividad completed', exact: true })).toBeVisible();
    await expect(page.getByText('Completada')).toHaveCount(0);
    await audit(page);
    await page.getByRole('button', { name: 'Mover «Actividad pending»' }).click();
    await expect(page.getByRole('button', { name: /bajar un puesto/i })).toBeVisible();
    await audit(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Actividad completed', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const state = dialog.getByRole('combobox', { name: /^Estado/ });
    await expect(state).toContainText('En aprobación');
    await state.click();
    await expect(page.getByRole('option', { selected: true })).toHaveText('En aprobación');
    await audit(page);
    await page.keyboard.press('Escape');
    await audit(page);

    for (const path of ['/app/dashboard', `/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`]) {
      await page.goto(path);
      await expect(page.getByText('En aprobación').first()).toBeVisible();
      await expect(page.getByText('Completada')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      await audit(page);
    }
  });

  test('cada control abierto en registrar horas', async ({ page }) => {
    // AC-CTRL-04
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const task = await createTask(page.request, company.id);
    await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
    await page.goto('/app/activities?log=1');
    const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
    await expect(dialog.getByRole('group', { name: 'Recientes' })).toBeVisible();

    await dialog.getByRole('combobox', { name: 'Empresa' }).click();
    await expect(page.getByRole('option').first()).toBeVisible();
    await audit(page);
    await page.keyboard.press('Escape');
    await pick(dialog.getByRole('combobox', { name: 'Empresa' }), company.name);
    await expect(page.getByRole('option').first()).toBeVisible(); // actividad, abierta sola
    await audit(page);
    await page.keyboard.press('Escape');

    await dialog.getByRole('combobox', { name: 'Fecha' }).click();
    await expect(page.getByRole('columnheader').first()).toBeVisible();
    await audit(page);
    await page.keyboard.press('Escape');
    await dialog.getByRole('textbox', { name: 'Inicio', exact: true }).press('Alt+ArrowDown');
    await expect(page.getByRole('group', { name: 'Minutos' })).toBeVisible();
    await audit(page);
  });

  test('aviso de correo sin verificar y /verify-email', async ({ page }) => {
    // AC-AUTH-23: el aviso va en cada pantalla de /app/* mientras el correo no esté verificado.
    const user = await registerUser(page.request);
    for (const path of ['/app/dashboard', '/app/settings']) {
      await page.goto(path);
      await expect(page.getByRole('region', { name: 'Verificación del correo' })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await audit(page);
    }
    await page.goto(verificationLink(user.email));
    await expect(page.getByRole('button', { name: 'Confirmar mi correo' })).toBeVisible();
    await audit(page);
    await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /confirmado/i })).toBeVisible();
    await audit(page);
  });

  test('aviso de cronómetro encendido', async ({ page }) => {
    // AC-TIME-15
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const task = await createTask(page.request, company.id);
    await startTimerSince(page.request, task.id, 2 * 3600 + 60);
    await page.goto('/app/dashboard');
    await expect(page.getByRole('region', { name: 'Aviso del cronómetro' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await audit(page);
  });

  test('panel de administración', async ({ page, request }) => {
    const admin = await registerUser(page.request, 'Ada Admin');
    grantAdmin(admin.email);
    const target = await registerUser(request, 'Bea Objetivo');

    const screens: [string, string][] = [
      ['/app/admin', 'Administración'],
      [`/app/admin/users?q=${encodeURIComponent(target.email)}`, 'Administración'],
      ['/app/admin/audit', 'Administración'],
    ];
    for (const [path, heading] of screens) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await page.waitForLoadState('networkidle');
        await audit(page);
      });
    }

    await test.step('ficha y diálogo de suspensión', async () => {
      await page.goto(`/app/admin/users?q=${encodeURIComponent(target.email)}`);
      await page.getByRole('table').getByTestId('admin-user-link').first().click();
      await expect(page.getByTestId('admin-user-name')).toHaveText('Bea Objetivo');
      await page.waitForLoadState('networkidle');
      await audit(page);
      await page.getByTestId('admin-action-suspend').click();
      await expect(page.getByRole('dialog', { name: '¿Suspender a Bea Objetivo?' })).toBeVisible();
      await audit(page);
    });
  });

  test('«Sin acceso» para quien no es admin', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/admin');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Esta sección es solo para administradores' }),
    ).toBeVisible();
    await audit(page);
  });
});

// AC-NOTI-05
test.describe('accesibilidad de la notificación de error (390 px)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  /** Con el foco en «Cerrar aviso» la notificación no caduca mientras corre axe. */
  async function auditWithNotice(page: Page) {
    const close = page.getByRole('button', { name: 'Cerrar aviso' });
    await expect(close).toBeVisible();
    await close.focus();
    await audit(page);
    await expect(close).toBeFocused();
  }

  test('con un diálogo abierto', async ({ page }) => {
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const task = await createTask(page.request, company.id);
    await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
    await page.goto('/app/activities?log=1');
    const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
    await pickActivity(dialog, company.name, task.title);
    await pickDate(dialog.getByRole('combobox', { name: 'Fecha' }), '2026-11-18');
    await dialog.getByRole('textbox', { name: 'Inicio', exact: true }).fill('09:30');
    await dialog.getByRole('textbox', { name: 'Fin', exact: true }).fill('11:00');
    await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
    await auditWithNotice(page);
  });

  test('en Configuración', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/settings');
    await page.getByLabel('Nombre completo').fill('Ana Sin Red');
    await page.route('**/api/v1/me', (route) => route.abort());
    await page.locator('#tiempo').getByRole('button', { name: 'Guardar cambios' }).click();
    await auditWithNotice(page);
  });
});

// AC-CTRL-04: axe con cada control abierto, en escritorio y en hoja inferior.
for (const [shape, viewport] of [
  ['escritorio', { width: 1440, height: 900 }],
  ['375 px', { width: 375, height: 812 }],
] as const) {
  test.describe(`accesibilidad de cada control abierto (${shape})`, () => {
    test.use({ viewport });
    test.beforeEach(() => test.slow()); // Varias auditorías seguidas.

    const combo = (scope: Page | Locator, name: string | RegExp) =>
      scope.getByRole('combobox', { name, exact: typeof name === 'string' });

    async function open(page: Page, control: Locator, label: string, ignore?: string[]) {
      await control.click();
      await auditOpen(page, label, ignore);
    }

    /** Una empresa con más de 8 actividades: la lista lleva buscador y desplazamiento. */
    async function seed(page: Page) {
      await registerUser(page.request);
      const company = await createCompany(page.request, { name: 'Café Andino' });
      const titles = Array.from({ length: 12 }, (_, i) => `Actividad ${String(i + 1).padStart(2, '0')}`);
      const tasks = [];
      for (const title of titles) tasks.push(await createTask(page.request, company.id, title));
      return { company, task: tasks[0]! };
    }

    test('zona horaria, hora del correo y moneda', async ({ page }) => {
      await registerUser(page.request);
      await setPreferences(page.request, { preferences: { blocks_reminder_enabled: true } });
      await page.goto('/app/settings');
      await open(page, combo(page, 'Zona horaria'), 'zona horaria');
      await page.getByRole('button', { name: 'Elegir hora del correo' }).click();
      await auditOpen(page, 'hora del correo');

      await page.goto('/app/companies?new=1');
      const dialog = page.getByRole('dialog', { name: 'Nueva empresa' });
      await open(page, combo(dialog, 'Moneda'), 'moneda');
    });

    test('actividades: filtros, estado de fila y actividad nueva', async ({ page }) => {
      await seed(page);
      await page.goto('/app/activities');
      await open(page, combo(page, 'Filtrar por estado'), 'filtro de estado');
      await open(page, combo(page, 'Empresa'), 'filtro de empresa');
      await open(page, combo(page, /^Estado de/).first(), 'estado de la actividad');

      await page.goto('/app/activities?new=1');
      const dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
      await open(page, combo(dialog, 'Empresa'), 'empresa de la actividad nueva');
      await open(page, combo(dialog, 'Estado'), 'estado de la actividad nueva');
      await open(page, combo(dialog, 'Prioridad'), 'prioridad');
      await open(page, combo(dialog, /^Fecha límite/), 'fecha límite');
    });

    test('registrar horas y cronómetro con más de 8 actividades', async ({ page }) => {
      const { company } = await seed(page);
      await page.goto('/app/activities?log=1');
      const log = page.getByRole('dialog', { name: 'Registrar horas' });
      await pick(combo(log, 'Empresa'), company.name);
      await expect(page.getByRole('combobox', { name: /^Buscar en / })).toBeVisible();
      await auditOpen(page, 'actividades al registrar horas');

      await page.goto('/app/dashboard');
      await page.getByRole('button', { name: 'Iniciar cronómetro' }).filter({ visible: true }).first().click();
      const timer = page.getByRole('dialog', { name: 'Iniciar cronómetro' });
      await open(page, combo(timer, 'Empresa'), 'empresa del cronómetro');
      await pick(combo(timer, 'Empresa'), company.name);
      await expect(page.getByRole('combobox', { name: /^Buscar en / })).toBeVisible();
      await auditOpen(page, 'actividades del cronómetro');
      await timer.getByRole('button', { name: 'Nueva actividad' }).click();
      await open(page, combo(timer, 'Empresa'), 'empresa de actividad nueva en el cronómetro');
    });

    test('actividades recortadas a 500: la nota cierra la lista', async ({ page }) => {
      await registerUser(page.request);
      const company = await createCompany(page.request, { name: 'Café Andino' });
      // Crear 501 de verdad no aporta nada a lo que se mira: se simula la respuesta de la API.
      await page.route(/\/api\/v1\/tasks\?.*company_id=/, async (route) => {
        const items = Array.from({ length: 500 }, (_, i) => ({
          id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
          title: `Actividad ${String(i + 1).padStart(3, '0')}`,
          status: 'in_progress',
          priority: 'medium',
          due_date: null,
          company: { id: company.id, name: company.name },
        }));
        await route.fulfill({ json: { items, total: 501 } });
      });
      await page.goto('/app/activities?log=1');
      await pick(combo(page.getByRole('dialog', { name: 'Registrar horas' }), 'Empresa'), company.name);
      await expect(page.getByRole('option')).toHaveCount(500);
      const list = page.getByRole('listbox');
      await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const note = list.getByText('Se muestran las primeras 500 actividades de esta empresa.');
      await expect(note).toBeInViewport({ ratio: 1 });
      // Va después de la última actividad y dentro de lo que se ve de la lista.
      const last = (await page.getByRole('option').last().boundingBox())!;
      const box = (await note.boundingBox())!;
      const shown = (await list.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(last.y + last.height);
      expect(box.y + box.height).toBeLessThanOrEqual(shown.y + shown.height + 1);
      await page.screenshot({
        path: `../.sdd/trabajo/F1-22/evidencia/lista-recortada-${viewport.width}.png`,
        animations: 'disabled',
      });
      await auditOpen(page, 'lista recortada a 500');
    });

    test('planificar un bloque y corregir la hora de fin', async ({ page }) => {
      const { company, task } = await seed(page);
      await page.goto('/app/calendar?view=week&date=2026-11-18&new=1');
      const planned = page.getByRole('dialog', { name: 'Planificar bloque' });
      await open(page, combo(planned, 'Fecha'), 'fecha del bloque');
      await planned.getByRole('button', { name: 'Elegir hora de inicio' }).click();
      await auditOpen(page, 'hora del bloque');
      await open(page, combo(planned, /^Empresa/), 'empresa del bloque');
      await pick(combo(planned, /^Empresa/), company.name);
      await open(page, combo(planned, /^Actividad/), 'actividad del bloque');

      await startTimerSince(page.request, task.id, 25 * 3600);
      await page.goto('/app/dashboard');
      await page
        .getByRole('button', { name: /^Detener/ })
        .filter({ visible: true })
        .first()
        .click();
      const end = page.getByRole('dialog', { name: '¿A qué hora terminaste?' });
      await open(page, combo(end, 'Fecha de fin'), 'fecha de fin');
      await end.getByRole('button', { name: 'Elegir hora de fin' }).click();
      await auditOpen(page, 'hora de fin');
    });

    test('tablero y reportes: empresa, período y sus calendarios', async ({ page }) => {
      const { company, task } = await seed(page);
      await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
      await page.goto('/app/dashboard');
      await open(page, combo(page, 'Período').last(), 'período del tablero', BEHIND);

      await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
      await expect(page.getByText('Actividad 01').first()).toBeAttached();
      await page.waitForLoadState('networkidle');
      await open(page, combo(page, 'Empresa'), 'empresa de reportes', BEHIND);
      await open(page, combo(page, 'Período').last(), 'período de reportes', BEHIND);
      await pick(combo(page, 'Período').last(), /Personalizado/);

      // V3: a 375 px axe no entiende la capa superior y cree que la barra inferior, que queda detrás,
      // tapa «Ir a hoy». Se comprueba con el navegador que nada de la barra está encima y solo entonces
      // se la hace invisible para axe (ninguna regla se desactiva).
      await combo(page, 'Desde').click();
      const today = page.getByRole('button', { name: 'Ir a hoy' });
      await expect(today).toBeVisible();
      await page
        .locator('.picker:popover-open')
        .evaluate((layer) => Promise.all(layer.getAnimations({ subtree: true }).map((a) => a.finished)));
      const covered = await today.evaluate((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [0.05, 0.25, 0.5, 0.75, 0.95].flatMap((x) =>
          [0.05, 0.5, 0.95].filter((y) =>
            document.elementFromPoint(left + width * x, top + height * y)?.closest('nav'),
          ),
        ).length;
      });
      expect(covered).toBe(0);
      await page.keyboard.press('Escape');
      await page.addStyleTag({ content: 'nav[aria-label="Principal"] { visibility: hidden !important }' });

      await open(page, combo(page, 'Desde'), 'calendario «Desde»', BEHIND);
      await open(page, combo(page, 'Hasta'), 'calendario «Hasta»', BEHIND);
      await combo(page, 'Desde').click();
      await page
        .locator('.picker:popover-open')
        .getByRole('button', { name: /^Noviembre/ })
        .click();
      await auditOpen(page, 'meses del calendario', BEHIND);
    });

    test('administración: rol, orden y «Hecha por»', async ({ page }) => {
      const admin = await registerUser(page.request, 'Ada Admin');
      grantAdmin(admin.email);
      // La lista de autores crece con la plataforma: se alarga aquí para que tenga desplazamiento.
      await page.route(/\/api\/v1\/admin\/users\?.*role=admin/, async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as { items: object[] };
        const items = Array.from({ length: 30 }, (_, i) => ({
          ...body.items[0],
          id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
          email: `admin-${i}@example.com`,
        }));
        await route.fulfill({ response, json: { ...body, items } });
      });
      await page.goto('/app/admin/audit');
      await page.waitForLoadState('networkidle');
      await open(page, combo(page, /^Hecha por/), 'Hecha por');

      await page.unrouteAll({ behavior: 'wait' });
      await page.goto('/app/admin/users');
      await page.waitForLoadState('networkidle');
      await open(page, combo(page, /^Rol/), 'rol');
      // En escritorio se ordena desde la cabecera de la tabla.
      if (viewport.width < 768) await open(page, combo(page, /^Orden/), 'orden');
    });
  });
}

// AC-FEED-06: el formulario «Reportar o sugerir», recién abierto y con error.
for (const [shape, viewport] of [
  ['escritorio', { width: 1440, height: 900 }],
  ['375 px', { width: 375, height: 812 }],
] as const) {
  test.describe(`accesibilidad de «Reportar o sugerir» (${shape})`, () => {
    test.use({ viewport });

    test('inicial y con error', async ({ page }) => {
      await registerUser(page.request);
      await page.goto('/app/dashboard');
      if (viewport.width < 768) await page.getByRole('button', { name: 'Más', exact: true }).click();
      await page.getByRole('button', { name: 'Reportar o sugerir' }).click();
      const dialog = page.getByRole('dialog', { name: 'Reportar o sugerir' });
      await expect(dialog).toBeVisible();
      await audit(page);
      await dialog.getByRole('button', { name: 'Enviar', exact: true }).click();
      await expect(dialog.getByText('Escribe qué pasó.')).toBeVisible();
      await audit(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(
        0,
      );
    });
  });
}
