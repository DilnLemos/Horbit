import { expect, test, type Page } from '@playwright/test';
import { createCompany, registerUser } from './support';

/**
 * «Reportar o sugerir» (feedback.spec.md: AC-FEED-01, 03, 05 y 06). El backend de Playwright arranca
 * con SMTP_HOST vacío: ningún envío sale de la máquina.
 */
const API = '**/api/v1/feedback';
const OFFLINE = 'No pudimos conectar con el servidor. Revisa tu conexión.';

const entry = (page: Page) => page.getByRole('button', { name: 'Reportar o sugerir' });
const more = (page: Page) => page.getByRole('button', { name: 'Más', exact: true });
const form = (page: Page) => page.getByRole('dialog', { name: 'Reportar o sugerir' });

/** En móvil la entrada vive en «Más». */
async function openForm(page: Page) {
  if (page.viewportSize()!.width < 768) await more(page).click();
  await entry(page).click();
  await expect(form(page)).toBeVisible();
  return form(page);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const [width, section] of [
  [375, 'calendar'],
  [768, 'companies'],
  [1280, 'reports'],
] as const) {
  test(`a ${width} px envía desde ${section} y sigue en la misma pantalla`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const path = {
      calendar: '/app/calendar?view=week&date=2026-11-18',
      companies: '/app/companies?status=archived',
      reports: `/app/reports?company=${company.id}&from=2026-11-01&to=2026-11-30`,
    }[section];
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const url = page.url();

    const dialog = await openForm(page);
    for (const data of [/nombre/i, /correo/i, /sección/i, /navegador/i, /fecha y hora/i]) {
      await expect(dialog).toContainText(data);
    }
    await expect(dialog).toContainText(/datos de clientes, importes ni contraseñas/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await dialog.getByRole('button', { name: 'Una sugerencia' }).click();
    await dialog.getByRole('textbox', { name: 'Cuéntanos tu idea' }).fill('Exportar a Excel');
    const answer = page.waitForResponse(API);
    await dialog.getByRole('button', { name: 'Enviar', exact: true }).click();
    const response = await answer;
    expect(response.status()).toBe(204);
    expect(response.request().postDataJSON()).toEqual({ kind: 'suggestion', message: 'Exportar a Excel', section });

    await expect(page.getByText('Sugerencia enviada. Gracias.')).toBeVisible();
    await expect(form(page)).toBeHidden();
    expect(page.url()).toBe(url);
  });
}

test('solo con teclado: abre, completa, envía, cierra y el foco vuelve a la entrada', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await registerUser(page.request);
  await page.goto('/app/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  for (let i = 0; i < 40 && !(await entry(page).evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(entry(page)).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = form(page);
  await expect(dialog.getByRole('textbox', { name: 'Cuéntanos qué pasó' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(entry(page)).toBeFocused();

  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Una sugerencia' })).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('textbox', { name: 'Cuéntanos tu idea' })).toBeFocused();
  await page.keyboard.type('Exportar a Excel');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Tab');
  const submit = dialog.getByRole('button', { name: 'Enviar', exact: true });
  await expect(submit).toBeFocused();

  // Un fallo general no mueve el foco: se reintenta con otro Enter.
  await page.route(API, (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'feedback_not_sent', message: 'No pudimos enviarlo.' } } }),
  );
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('No pudimos enviarlo.');
  await expect(submit).toBeFocused();
  await page.unroute(API);
  await page.keyboard.press('Enter');

  await expect(page.getByText('Sugerencia enviada. Gracias.')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(entry(page)).toBeFocused();
});

test.describe('en el móvil (390 px)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('sin conexión conserva el texto, reintenta y al cerrar el foco vuelve a «Más»', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/dashboard');
    const dialog = await openForm(page);
    await expect(page.getByRole('dialog', { name: 'Más' })).toBeHidden();
    const message = dialog.getByRole('textbox', { name: 'Cuéntanos qué pasó' });
    await message.fill('El bloque no se mueve');

    await page.route(API, (route) => route.abort());
    await dialog.getByRole('button', { name: 'Enviar', exact: true }).click();
    // El panel del formulario y la notificación (F1-16).
    await expect(dialog.getByRole('alert')).toContainText(OFFLINE);
    await expect(page.getByRole('button', { name: 'Cerrar aviso' })).toBeVisible();
    await expect(message).toHaveValue('El bloque no se mueve');

    await page.unroute(API);
    await dialog.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(page.getByText('Reporte enviado. Gracias.')).toBeVisible();
    await expect(form(page)).toBeHidden();
    await expect(more(page)).toBeFocused();

    await openForm(page);
    await page.keyboard.press('Escape');
    await expect(form(page)).toBeHidden();
    await expect(more(page)).toBeFocused();
  });
});
