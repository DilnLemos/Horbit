import { expect, test } from '@playwright/test';
import { registerUser } from './support';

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
