import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, pdfText, pick, registerUser } from './support';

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

  await pick(page.getByRole('combobox', { name: 'Empresa', exact: true }), company.name);
  await expect(page.getByTestId('report-total')).toHaveText(/\$\s280\.000/);
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('3 h 30 min');
  await expect(page.getByRole('article', { name: 'Reporte' })).toContainText('Tablero de envíos');
});

test('las cifras del resumen no tapan el nombre ni las fechas de la empresa', async ({ page }) => {
  const company = await seedNovember(page);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);
  const header = page.getByRole('article', { name: 'Reporte' }).locator('header');
  await expect(header).toContainText(company.name);

  for (const width of [320, 402, 640, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await header.evaluate((el) => {
      const chips = [...el.querySelectorAll('dl > div')].map((chip) => chip.getBoundingClientRect());
      return [...el.querySelectorAll('p')].flatMap((p) => {
        const range = document.createRange();
        range.selectNodeContents(p);
        const text = range.getBoundingClientRect();
        const covered = chips.some(
          (c) => c.left < text.right && c.right > text.left && c.top < text.bottom && c.bottom > text.top,
        );
        return covered || p.scrollWidth > p.clientWidth ? [p.textContent] : [];
      });
    });
    expect(problems, `a ${width}px`).toEqual([]);
  }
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

test('AC-REP-13: crear el enlace, abrirlo sin sesión y revocarlo', async ({ page, browser, baseURL }) => {
  test.slow(); // Dos navegadores, un enlace y una recarga.
  await registerUser(page.request, 'Valentina Ríos');
  const company = await createCompany(page.request, { name: 'Nube Logística', rate: '80000' });
  const task = await createTask(page.request, company.id, 'Tablero de envíos');
  const description = 'Mapa de rutas con el estado de cada entrega.';
  expect((await page.request.patch(`/api/v1/tasks/${task.id}`, { data: { description } })).ok()).toBeTruthy();
  await createEntry(page.request, task.id, bogota('2026-11-10', '09:00'), bogota('2026-11-10', '11:00'));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`);

  await page.getByRole('button', { name: 'Enviar a aprobación' }).click();
  const dialog = page.getByRole('dialog', { name: 'Enviar a aprobación' });
  await dialog.getByRole('group', { name: 'Cómo lo envías' }).getByRole('button', { name: 'Enlace temporal' }).click();
  const expiry = dialog.getByRole('group', { name: 'Vence en' });
  await expect(expiry.getByRole('button')).toHaveCount(4);
  for (const name of ['30 minutos', '1 hora', '12 horas', '24 horas']) {
    await expect(expiry.getByRole('button', { name, exact: true })).toHaveAttribute(
      'aria-pressed',
      String(name === '24 horas'),
    );
  }
  await expect(dialog).toContainText('Cualquiera que tenga el enlace podrá verlo');
  await expect(dialog).toContainText('No hay enlaces vigentes. Cuando crees uno, podrás revocarlo desde aquí.');

  const creating = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/v1/reports/shares',
  );
  await dialog.getByRole('button', { name: 'Crear enlace' }).click();
  expect((await creating).postDataJSON()).toEqual({
    company_id: company.id,
    from: '2026-11-01',
    to: '2026-11-30',
    expires_in_minutes: 1440,
  });
  await expect(dialog).toContainText('Enlace creado');
  const url = await dialog.getByRole('textbox', { name: 'Enlace', exact: true }).inputValue();
  expect(url).toMatch(/\/reporte#[\w-]{43}$/);
  const token = url.split('#')[1]!;
  const copy = dialog.getByRole('button', { name: 'Copiar enlace' });
  await expect(copy).toBeFocused();
  await copy.click();
  await expect(dialog).toContainText('Enlace copiado');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);

  // Quien recibe el enlace: otro navegador, sin sesión. La URL trae el origen de FRONTEND_URL; se usa el del E2E.
  const visitor = await browser.newContext({ baseURL, locale: 'es-CO' });
  const shared = await visitor.newPage();
  const requested: string[] = [];
  shared.on('request', (r) => requested.push(r.url()));
  const opening = shared.waitForRequest((r) => new URL(r.url()).pathname === '/api/v1/shared-reports/open');
  await shared.goto(`/reporte#${token}`);
  const open = await opening;
  expect(open.method()).toBe('POST');
  expect(open.postDataJSON()).toEqual({ token });

  await expect(shared.getByRole('heading', { level: 1, name: 'Reporte de horas' })).toBeVisible();
  const body = shared.locator('body');
  await expect(body).toContainText(
    'Valentina Ríos te comparte las horas que trabajó para Nube Logística del 01/11/2026 al 30/11/2026.',
  );
  for (const text of ['Por actividad', 'Detalle de registros', 'Copia del', 'hora estándar de Colombia']) {
    await expect(body).toContainText(text);
  }
  await expect(body).toContainText('Tablero de envíos');
  await expect(body).toContainText(description);
  await expect(body).toContainText(/\$\s160\.000/);
  await expect(shared.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(shared).not.toHaveTitle(/Nube|Valentina/);
  // El token va tras «#»: ninguna petición lo lleva en la ruta ni en la consulta.
  expect(requested.length).toBeGreaterThan(1);
  expect(requested.filter((r) => r.split('#')[0]!.includes(token))).toEqual([]);
  const sitemap = await (await shared.request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('/privacidad');
  expect(sitemap).not.toContain('/reporte');

  await dialog.getByRole('button', { name: /^Revocar/ }).click();
  await expect(page.getByText('Enlace revocado. Ya no abre.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Revocar/ })).toHaveCount(0);

  await shared.reload();
  await expect(shared.getByRole('heading', { level: 1, name: 'Este enlace no está disponible' })).toBeVisible();
  await visitor.close();
});
