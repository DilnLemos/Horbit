import { expect, test } from '@playwright/test';
import { grantAdmin, PASSWORD, registerUser } from './support';

/** Panel de administración (admin.spec.md) de punta a punta, contra la API real. */

test('un usuario normal no ve el enlace y en /app/admin recibe «Sin acceso» sin pedir datos de admin', async ({
  page,
}) => {
  await registerUser(page.request, 'Nora Normal');
  const adminRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/admin/')) adminRequests.push(r.url());
  });

  await page.goto('/app/dashboard');
  await expect(page.getByTestId('account-name')).toHaveText('Nora Normal');
  await expect(page.getByRole('link', { name: 'Administración' })).toHaveCount(0);

  for (const path of ['/app/admin', '/app/admin/users', '/app/admin/audit']) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Esta sección es solo para administradores' }),
    ).toBeVisible();
  }
  await page.getByRole('link', { name: 'Volver al dashboard' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  expect(adminRequests).toEqual([]);
});

test('un admin busca una cuenta, la suspende con motivo, la reactiva y lo ve en Auditoría', async ({
  page,
  request,
}) => {
  const admin = await registerUser(page.request, 'Ada Admin');
  grantAdmin(admin.email);
  // La cuenta afectada se registra en otro contexto: el navegador sigue con la sesión del admin.
  const target = await registerUser(request, 'Bea Objetivo');

  await test.step('resumen', async () => {
    await page.goto('/app/dashboard');
    await page.getByRole('link', { name: 'Administración' }).click();
    await expect(page).toHaveURL(/\/app\/admin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Administración' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Altas por día' })).toBeVisible();
    await expect(page.getByText('Usuarios', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('table', { name: /Altas por día/ })).toHaveCount(1);
  });

  await test.step('busca la cuenta y abre la ficha', async () => {
    await page.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name: 'Usuarios' }).click();
    await page.getByTestId('admin-user-search').fill(target.email);
    await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(target.email).replace(/\./g, '\\.')}`));
    const rows = page.getByRole('table').getByTestId('admin-user-link');
    await expect(rows).toHaveCount(1);
    await rows.first().click();
    await expect(page.getByTestId('admin-user-name')).toHaveText('Bea Objetivo');
    await expect(page.getByText(target.email, { exact: true })).toBeVisible();
  });

  await test.step('suspende con motivo (validación en el diálogo)', async () => {
    await page.getByTestId('admin-action-suspend').click();
    const dialog = page.getByRole('dialog', { name: '¿Suspender a Bea Objetivo?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('admin-suspend-reason')).toBeFocused();

    await dialog.getByTestId('admin-suspend-reason').fill('ok');
    await dialog.getByTestId('admin-suspend-confirm').click();
    await expect(dialog.getByText('Escribe al menos 3 caracteres.')).toBeVisible();
    await expect(dialog.getByTestId('admin-suspend-reason')).toHaveAttribute('aria-invalid', 'true');

    await dialog.getByTestId('admin-suspend-reason').fill('Comparte la cuenta con terceros.');
    await dialog.getByTestId('admin-suspend-confirm').click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').getByText('Cuenta suspendida')).toBeVisible();
  });

  await test.step('ve el estado suspendido', async () => {
    await expect(page.getByText(/^Cuenta suspendida el /)).toBeVisible();
    await expect(page.getByText('Motivo: «Comparte la cuenta con terceros.»', { exact: false }).first()).toBeVisible();
    await expect(page.getByTestId('admin-action-reactivate')).toBeVisible();
    await expect(page.getByTestId('admin-action-suspend')).toHaveCount(0);
    // Enviar enlace y Cambiar rol quedan bloqueados con su motivo enlazado.
    const reset = page.getByTestId('admin-action-password_reset');
    await expect(reset).toHaveAttribute('aria-disabled', 'true');
    await expect(reset).toHaveAccessibleDescription(/No se envían enlaces a una cuenta suspendida/);
  });

  await test.step('el login de la cuenta suspendida da 403', async () => {
    const response = await request.post('/api/v1/auth/login', {
      data: { email: target.email, password: PASSWORD },
    });
    expect(response.status()).toBe(403);
  });

  await test.step('reactiva', async () => {
    await page.getByTestId('admin-action-reactivate').click();
    await expect(page.getByRole('status').getByText('Cuenta reactivada')).toBeVisible();
    await expect(page.getByTestId('admin-action-suspend')).toBeVisible();
    await expect(page.getByText(/^Cuenta suspendida el /)).toHaveCount(0);
  });

  await test.step('Auditoría muestra las dos acciones sobre la cuenta', async () => {
    await page.getByRole('link', { name: 'Ver en Auditoría' }).first().click();
    await expect(page).toHaveURL(/\/app\/admin\/audit\?target=/);
    const rows = page.getByTestId('audit-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Reactivación');
    await expect(rows.nth(1)).toContainText('Suspensión');
    await expect(rows.nth(1)).toContainText(admin.email);
    await expect(rows.nth(1)).toContainText(target.email);
    await expect(rows.nth(1)).toContainText('Motivo: «Comparte la cuenta con terceros.»');

    // Filtro por acción en la URL; «atrás» lo deshace.
    await page.getByRole('button', { name: 'Suspensión' }).click();
    await expect(page).toHaveURL(/action=suspend/);
    await expect(rows).toHaveCount(1);
    await page.goBack();
    await expect(rows).toHaveCount(2);
  });
});

test('un admin no puede actuar sobre sí mismo: las acciones quedan bloqueadas con su motivo', async ({ page }) => {
  const admin = await registerUser(page.request, 'Ada Admin');
  grantAdmin(admin.email);
  await page.goto(`/app/admin/users?q=${encodeURIComponent(admin.email)}`);
  await page.getByRole('table').getByTestId('admin-user-link').first().click();
  await expect(page.getByTestId('admin-user-name')).toHaveText('Ada Admin');

  const suspend = page.getByTestId('admin-action-suspend');
  await expect(suspend).toHaveAttribute('aria-disabled', 'true');
  await expect(suspend).toHaveAccessibleDescription('No puedes suspender tu propia cuenta.');
  await suspend.click({ force: true }); // aria-disabled: Playwright no lo pulsa sin force
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('admin-action-role')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('admin-action-password_reset')).not.toHaveAttribute('aria-disabled', 'true');
});

test.describe('en pantalla táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('la pastilla activa de la subnavegación queda dentro del borde', async ({ page }) => {
    const admin = await registerUser(page.request, 'Ada Admin');
    grantAdmin(admin.email);
    for (const path of ['/app/admin', '/app/admin/users', '/app/admin/audit']) {
      await page.goto(path);
      const nav = page.getByRole('navigation', { name: 'Administración' });
      const bar = (await nav.getByRole('list').boundingBox())!;
      const active = (await nav.locator('[aria-current="page"]').boundingBox())!;
      const above = active.y - bar.y;
      const below = bar.y + bar.height - (active.y + active.height);
      expect(active.height).toBeGreaterThanOrEqual(44);
      expect(above).toBeGreaterThan(0);
      expect(Math.abs(above - below)).toBeLessThan(1);
    }
  });
});
