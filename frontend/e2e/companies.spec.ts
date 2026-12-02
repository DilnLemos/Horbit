import { expect, test } from '@playwright/test';
import { registerUser } from './support';

test('AC-COMP-10: crear una empresa desde la UI y verla en la lista tras recargar', async ({ page }) => {
  await registerUser(page.request);
  await page.goto('/app/companies');

  await page.getByRole('button', { name: 'Nueva empresa' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Nueva empresa' });
  await dialog.getByLabel('Nombre', { exact: true }).fill('Café Andino S.A.S.');
  await dialog.getByLabel('Tarifa por hora').fill('85.000');
  await dialog.getByRole('button', { name: 'Crear empresa' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
  await expect(page.getByText('Café Andino S.A.S.').first()).toBeVisible();
  await expect(page.getByText(/\$\s85\.000/).first()).toBeVisible();
});
