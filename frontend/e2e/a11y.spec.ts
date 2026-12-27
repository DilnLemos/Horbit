import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  bogota,
  createCompany,
  createEntry,
  createPlanned,
  createTask,
  grantAdmin,
  registerUser,
  startTimerSince,
  verificationLink,
} from './support';

/** Reglas WCAG 2.2 A/AA. Cada pantalla se revisa con datos reales, no vacía. */
async function audit(page: Page) {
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
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(summary).toEqual([]);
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
    await expect(dialog.getByRole('combobox', { name: /^Estado/ }).locator('option:checked')).toHaveText(
      'En aprobación',
    );
    await audit(page);

    for (const path of ['/app/dashboard', `/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`]) {
      await page.goto(path);
      await expect(page.getByText('En aprobación').first()).toBeVisible();
      await expect(page.getByText('Completada')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      await audit(page);
    }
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
    await dialog.getByLabel('Actividad').selectOption(task.id);
    await dialog.getByLabel('Fecha').fill('2026-11-18');
    await dialog.getByLabel('Inicio').fill('09:30');
    await dialog.getByLabel('Fin').fill('11:00');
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
