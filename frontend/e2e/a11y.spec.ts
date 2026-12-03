import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createPlanned, createTask, registerUser } from './support';

/** Reglas WCAG 2.2 A/AA. Cada pantalla se revisa con datos reales, no vacía. */
async function audit(page: Page) {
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

    await test.step('diálogo de nueva actividad', async () => {
      await page.goto('/app/activities?new=1');
      await expect(page.getByRole('dialog', { name: 'Nueva actividad' })).toBeVisible();
      await audit(page);
    });
  });
});
