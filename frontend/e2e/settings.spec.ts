import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createCompany, createTask, PASSWORD, registerUser } from './support';

test('AC-SET-05: cambiar el nombre en Configuración se refleja en la barra lateral tras recargar', async ({ page }) => {
  await registerUser(page.request, 'Ana Prueba');
  await page.goto('/app/settings');

  await page.getByLabel('Nombre completo').fill('Ana María Prueba');
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/api/v1/') && r.ok());
  await page.getByRole('button', { name: 'Guardar cambios' }).first().click();
  await saved;

  await page.reload();
  await expect(page.getByTestId('account-name')).toHaveText('Ana María Prueba');
  await expect(page.getByText('Ana Prueba', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
});

test('AC-SET-11: «Descargar mis datos» descarga un ZIP con los cinco CSV', async ({ page }) => {
  await registerUser(page.request, 'Ana Prueba');
  const company = await createCompany(page.request, { name: 'Estudio Órbita' });
  await createTask(page.request, company.id);
  await page.goto('/app/settings');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar mis datos' }).click();
  const file = await download;

  expect(file.suggestedFilename()).toMatch(/^horbit-datos-\d{4}-\d{2}-\d{2}\.zip$/);
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04])); // cabecera ZIP
  for (const name of ['perfil.csv', 'empresas.csv', 'actividades.csv', 'registros.csv', 'planificados.csv']) {
    expect(bytes.includes(Buffer.from(name)), name).toBe(true);
  }
  await expect(page.getByText('Tus datos se descargaron.')).toBeVisible();
});

test('AC-SET-12: eliminar la cuenta termina sin sesión en la portada y el correo ya no entra', async ({ page }) => {
  const user = await registerUser(page.request, 'Ana Prueba');
  await createCompany(page.request);
  await page.goto('/app/settings');

  await page.getByRole('button', { name: 'Eliminar cuenta' }).click();
  const dialog = page.getByRole('dialog', { name: '¿Eliminar tu cuenta?' });
  const password = dialog.getByLabel('Tu contraseña actual');
  const confirm = dialog.getByRole('button', { name: 'Eliminar cuenta' });
  await expect(password).toBeFocused();
  await expect(confirm).toBeDisabled(); // falta escribir el correo

  await password.fill('incorrecta-123');
  await dialog.getByLabel(`Escribe «${user.email}» para confirmar`).fill(user.email);
  await confirm.click();
  await expect(dialog.getByText('La contraseña no es correcta.')).toBeVisible();
  await expect(password).toHaveAttribute('aria-invalid', 'true');

  await password.fill(PASSWORD);
  await confirm.click();
  await page.waitForURL((url) => url.pathname === '/');
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);

  await page.goto('/login');
  await page.getByLabel('Correo').fill(user.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByText('Correo o contraseña incorrectos.')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
