import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, pdfText, registerUser } from './support';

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

/** Pulsa «Descargar PDF» y devuelve la petición, el nombre y el texto del archivo. */
async function downloadPdf(page: Page) {
  const downloading = page.waitForEvent('download');
  const requesting = page.waitForRequest((r) => r.url().includes('/reports/pdf'));
  await page.getByRole('dialog').getByRole('button', { name: 'Descargar PDF' }).click();
  const params = new URL((await requesting).url()).searchParams;
  const download = await downloading;
  await expect(page.getByRole('dialog')).toBeHidden();
  return { params, filename: download.suggestedFilename(), text: pdfText(await download.path()) };
}

test('AC-PDF-10: «Enviar a aprobación» descarga el PDF de horas, con firmas solo si se marcan', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);

  for (const signed of [false, true]) {
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
    const dialog = page.getByRole('dialog', { name: 'Enviar a aprobación' });
    await expect(dialog).toContainText('Nube Logística');
    await expect(dialog.getByRole('textbox', { name: 'Número de reporte' })).toHaveCount(0);
    const signatures = dialog.getByRole('checkbox', { name: /Incluir espacio para firmas/ });
    await expect(signatures).not.toBeChecked();
    if (signed) await signatures.check();

    const pdf = await downloadPdf(page);
    expect(pdf.params.get('kind')).toBe('hours');
    expect(pdf.params.has('number')).toBe(false);
    expect(pdf.filename).toBe('horbit-reporte-de-horas-nube-logistica-2026-11-01_2026-11-30.pdf');
    expect(pdf.text).toContain('Reporte de horas — Para aprobación');
    expect(pdf.text).toContain('Valor de las horas');
    expect(/aprobado por/i.test(pdf.text)).toBe(signed);
  }
});

test('AC-PDF-10: la cuenta de cobro trae las firmas solo si se marcan', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);

  for (const signed of [false, true]) {
    await page.getByRole('button', { name: 'Exportar cuenta de cobro PDF' }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar cuenta de cobro' });
    // R6: la vista previa ya no promete el detalle de cada registro.
    await expect(dialog).not.toContainText('Detalle de actividades');
    await dialog.getByRole('textbox', { name: 'Número de reporte', exact: true }).fill('4');
    const signatures = dialog.getByRole('checkbox', { name: /Incluir espacio para firmas/ });
    await expect(signatures).not.toBeChecked();
    if (signed) await signatures.check();

    const pdf = await downloadPdf(page);
    expect(pdf.filename).toBe('horbit-cuenta-de-cobro-nube-logistica-2026-11-01_2026-11-30.pdf');
    expect(pdf.text).toContain('Total a cobrar');
    expect(/aprobado por/i.test(pdf.text)).toBe(signed);
  }
});
