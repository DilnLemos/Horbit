import { expect, test } from '@playwright/test';
import { PASSWORD, registerUser } from './support';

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
