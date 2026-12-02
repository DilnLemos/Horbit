import { expect, test } from '@playwright/test';
import { bogota, createCompany, createEntry, createPlanned, createTask, registerUser } from './support';

test('AC-CAL-08: navegar entre semanas y meses y ver planificado y trabajado diferenciados', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id, 'Catálogo de producto');
  await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '11:00'));
  await createPlanned(page.request, {
    title: 'Revisión con el cliente',
    startsAt: bogota('2026-11-19', '14:00'),
    endsAt: bogota('2026-11-19', '15:30'),
    companyId: company.id,
  });

  await page.goto('/app/calendar?view=week&date=2026-11-18');
  const planned = page.getByRole('button', { name: /^Planificado:.*Revisión con el cliente/ });
  const worked = page.getByRole('button', { name: /^Trabajado:.*Catálogo de producto/ });
  await expect(planned).toBeVisible();
  await expect(worked).toBeVisible();

  // Planificado en trazo discontinuo, trabajado en sólido.
  expect(await planned.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');
  expect(await worked.evaluate((el) => getComputedStyle(el).borderTopStyle)).not.toBe('dashed');

  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(planned).toHaveCount(0);
  await expect(worked).toHaveCount(0);

  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(planned).toBeVisible();
  await expect(worked).toBeVisible();

  await page.getByRole('group', { name: 'Vista' }).getByRole('button', { name: 'Mes' }).click();
  await expect(page).toHaveURL(/view=month/);
  await expect(planned).toBeVisible();
  await expect(worked).toBeVisible();

  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(planned).toHaveCount(0);
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  await expect(planned).toBeVisible();
});
