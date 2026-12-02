import { expect, test } from '@playwright/test';
import { createCompany, registerUser } from './support';

test('AC-TASK-10: registrar una actividad con horas y ver duración e importe calculados', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { rate: '90000' });
  await page.goto('/app/activities');

  await page.getByRole('button', { name: 'Nueva actividad' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
  await dialog.getByLabel('Empresa').selectOption({ label: company.name });
  await dialog.getByLabel('Actividad', { exact: true }).fill('Rediseño de la tienda');
  await dialog.getByLabel('Registrar ya las horas trabajadas').check();
  await dialog.getByLabel('Fecha', { exact: true }).fill('2026-11-20');
  await dialog.getByLabel('Inicio').fill('09:00');
  await dialog.getByLabel('Fin', { exact: true }).fill('11:30');
  await dialog.getByRole('button', { name: 'Crear actividad' }).click();
  await expect(dialog).toBeHidden();

  // Al crearla se abre su detalle: 2 h 30 min a $ 90.000 la hora, calculado por el backend.
  const stat = (label: string) => page.locator('dt', { hasText: new RegExp(`^${label}$`) }).locator('+ dd');
  await expect(stat('Horas')).toHaveText('2 h 30 min');
  await expect(stat('Importe')).toHaveText(/^\$\s225\.000$/);
});
