import { expect, test } from '@playwright/test';
import { PASSWORD, registerUser, verificationLink } from './support';

test('AC-AUTH-15: sin sesión, /app redirige a /login y al entrar vuelve a la ruta pedida', async ({
  page,
  request,
}) => {
  // `request` es un contexto aparte: el usuario existe, pero el navegador no tiene sesión.
  const user = await registerUser(request);

  await page.goto('/app/calendar');
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)app(%2F|\/)calendar/);

  await page.getByLabel('Correo').fill(user.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();

  await expect(page).toHaveURL(/\/app\/calendar$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Calendario' })).toBeVisible();
});

test('AC-AUTH-23: el aviso de correo sin verificar persiste en /app/* y desaparece al confirmar', async ({ page }) => {
  const user = await registerUser(page.request);

  for (const [path, heading] of [
    ['/app/dashboard', 'Dashboard'],
    ['/app/settings', 'Configuración'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const notice = page.getByRole('region', { name: 'Verificación del correo' });
    await expect(notice).toBeVisible();
    await expect(notice.getByRole('button', { name: 'Reenviar correo' })).toBeVisible();
  }

  // El enlace se abre y solo confirma al pulsar el botón (D4).
  const link = verificationLink(user.email);
  await page.goto(link);
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /confirmado/i })).toBeVisible();

  await page.goto('/app/dashboard');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Verificación del correo' })).toHaveCount(0);
});
