import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, registerUser } from './support';

/** Empresa a $ 80.000/h con 2 h + 1 h 30 min en noviembre de 2026: total $ 280.000. */
async function seedNovember(page: Page) {
  await registerUser(page.request);
  const company = await createCompany(page.request, { name: 'Nube Logística', rate: '80000' });
  const task = await createTask(page.request, company.id, 'Tablero de envíos');
  await createEntry(page.request, task.id, bogota('2026-11-10', '09:00'), bogota('2026-11-10', '11:00'));
  await createEntry(page.request, task.id, bogota('2026-11-12', '14:00'), bogota('2026-11-12', '15:30'));
  return company;
}

test('AC-REP-07: generar el reporte del mes desde la UI y ver los totales', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto('/app/reports?from=2026-11-01&to=2026-11-30');

  await page.getByLabel('Empresa').selectOption({ label: company.name });
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('3 h 30 min');
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('Tablero de envíos');
});

test('AC-PDF-06: «Exportar cuenta de cobro PDF» descarga el archivo', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);

  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Exportar cuenta de cobro PDF' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(1000);
});
