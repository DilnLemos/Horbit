import { expect, test } from '@playwright/test';
import { createCompany, createTask, registerUser } from './support';

test('AC-TIME-12: el cronómetro sigue tras recargar y al detenerlo crea el registro', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id, 'Soporte mensual');
  await page.goto('/app/dashboard');

  await page
    .getByRole('region', { name: 'Cronómetro', exact: true })
    .getByRole('button', { name: 'Iniciar cronómetro' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Iniciar cronómetro' });
  await dialog.getByLabel('Actividad').selectOption(task.id);
  await dialog.getByRole('button', { name: 'Iniciar', exact: true }).click();
  await expect(dialog).toBeHidden();

  const running = page.getByRole('region', { name: 'Cronómetro en marcha' });
  await expect(running).toContainText('Soporte mensual');
  await expect(running.getByLabel('Tiempo transcurrido')).not.toHaveText('00:00:00');

  await page.reload();
  await expect(running).toContainText('Soporte mensual');
  await expect(running.getByLabel('Tiempo transcurrido')).not.toHaveText('00:00:00');

  await running.getByRole('button', { name: 'Detener y guardar' }).click();
  await expect(page.getByRole('region', { name: 'Cronómetro', exact: true })).toContainText('Sin actividad en curso');

  const entries = await page.request.get(`/api/v1/time-entries?task_id=${task.id}`);
  expect(entries.ok()).toBeTruthy();
  const body = (await entries.json()) as { items: { ended_at: string | null; duration_seconds: number }[] };
  expect(body.items).toHaveLength(1);
  expect(body.items[0].ended_at).not.toBeNull();
  expect(body.items[0].duration_seconds).toBeGreaterThan(0);
});
