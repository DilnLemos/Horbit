import { expect, test } from '@playwright/test';
import { bogota, createCompany, createEntry, createPlanned, createTask, pick, registerUser } from './support';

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

test('AC-TIME-16: un bloque se guarda sin actividad y se convierte solo con su empresa', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Estudio Norte' });
  const other = await createCompany(page.request, { name: 'Café Lumbre' });
  await createTask(page.request, company.id, 'Web de reservas');
  await createTask(page.request, other.id, 'Identidad de la sede');
  await createPlanned(page.request, {
    title: 'Maquetar el formulario',
    startsAt: bogota('2026-11-18', '09:00'),
    endsAt: bogota('2026-11-18', '10:00'),
  });
  await page.goto('/app/calendar?view=week&date=2026-11-18');
  await page.getByRole('button', { name: /^Planificado:.*Maquetar/ }).click();
  const detail = page.getByRole('dialog', { name: 'Maquetar el formulario' });

  // Primero la empresa; después, solo sus actividades.
  await pick(detail.getByRole('combobox', { name: /^Empresa/ }), 'Estudio Norte');
  const activity = detail.getByRole('combobox', { name: /^Actividad/ });
  await activity.click();
  await expect(page.getByRole('option', { name: 'Web de reservas' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Identidad de la sede' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  const converting = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/convert'));
  await detail.getByRole('button', { name: 'Registrar como hecho' }).click();
  expect((await converting).postDataJSON()).toEqual({ mode: 'log', company_id: company.id });
  await expect(detail).toBeHidden();
  const entries = (await (await page.request.get('/api/v1/time-entries?limit=10')).json()) as {
    items: { task: { title: string }; company: { id: string } }[];
  };
  expect(entries.items.map((e) => [e.task.title, e.company.id])).toEqual([['Maquetar el formulario', company.id]]);
});

test('AC-TIME-16: planificar sin actividad, y cambiar de empresa la quita', async ({ page }) => {
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Estudio Norte' });
  await createCompany(page.request, { name: 'Café Lumbre' });
  await createTask(page.request, company.id, 'Web de reservas');
  await page.goto('/app/calendar?view=week&date=2026-11-18&new=1');
  const dialog = page.getByRole('dialog', { name: 'Planificar bloque' });
  await dialog.getByLabel('Qué vas a hacer').fill('Reunión');
  const companies = dialog.getByRole('combobox', { name: /^Empresa/ });
  const activity = dialog.getByRole('combobox', { name: /^Actividad/ });
  await pick(companies, 'Estudio Norte');
  await pick(activity, 'Web de reservas');
  await pick(companies, 'Café Lumbre');
  await expect(activity).not.toContainText('Web de reservas');
  await activity.click();
  await expect(page.getByText(/(no tiene|sin) actividades/i).first()).toBeVisible();
  await page.keyboard.press('Escape');

  const saving = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/v1/planned-events'));
  await dialog.getByRole('button', { name: 'Planificar', exact: true }).click();
  expect((await saving).postDataJSON()).toMatchObject({ task_id: null });
  await expect(dialog).toBeHidden();
});
