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

  await page.getByLabel('Empresa', { exact: true }).selectOption({ label: company.name });
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('3 h 30 min');
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('Tablero de envíos');
});

test('AC-PDF-06: «Exportar cuenta de cobro PDF» descarga el archivo', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);

  await page.getByRole('button', { name: 'Exportar cuenta de cobro PDF' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar cuenta de cobro' });
  await expect(dialog).toContainText('Nube Logística');

  // Sin número de reporte no se descarga: error inline y ninguna petición al PDF.
  const pdfRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/reports/pdf')) pdfRequests.push(r.url());
  });
  const numberField = dialog.getByRole('textbox', { name: 'Número de reporte', exact: true });
  await expect(numberField).toBeFocused();
  await dialog.getByRole('button', { name: 'Descargar PDF' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Escribe el número de reporte, de 1 a 9999.');
  await expect(numberField).toHaveAttribute('aria-invalid', 'true');
  expect(pdfRequests).toHaveLength(0);
  await expect(dialog).toBeVisible();

  // Con número: la petición lleva number=4 y el PDF se descarga.
  await numberField.fill('4');
  await expect(dialog).toContainText('N4°');
  const downloading = page.waitForEvent('download');
  const pdfRequest = page.waitForRequest((r) => r.url().includes('/reports/pdf'));
  await dialog.getByRole('button', { name: 'Descargar PDF' }).click();
  expect(new URL((await pdfRequest).url()).searchParams.get('number')).toBe('4');
  const download = await downloading;
  await expect(dialog).toBeHidden();

  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(1000);
});
