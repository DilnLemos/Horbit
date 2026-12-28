import { expect, test, type Page } from '@playwright/test';
import { bogota, createCompany, createEntry, createTask, pickActivity, pickDate, registerUser } from './support';

/** Notificación de error en móvil (notifications.spec.md) contra la API real. */

const NETWORK_MESSAGE = 'No pudimos conectar con el servidor. Revisa tu conexión.';
const PHONE = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } };

/** La notificación va en un popover (capa superior), aparte del panel del formulario. */
const notice = (page: Page) => page.locator('[popover]').filter({ has: page.getByRole('button') });
const closeNotice = (page: Page) => page.getByRole('button', { name: 'Cerrar aviso' });

/** Guarda 09:30–11:00 sobre un registro de 09:00–10:00: 409 `time_overlap`. */
async function submitOverlap(page: Page) {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id);
  await createEntry(page.request, task.id, bogota('2026-11-18', '09:00'), bogota('2026-11-18', '10:00'));
  await page.goto('/app/activities?log=1');
  const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
  await pickActivity(dialog, company.name, task.title);
  await pickDate(dialog.getByRole('combobox', { name: 'Fecha' }), '2026-11-18');
  await dialog.getByRole('textbox', { name: 'Inicio', exact: true }).fill('09:30');
  await dialog.getByRole('textbox', { name: 'Fin', exact: true }).fill('11:00');
  await dialog.getByLabel('Nota (opcional)').fill('Reunión de avance');
  const submit = dialog.getByRole('button', { name: 'Registrar', exact: true });
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/time-entries') && r.request().method() === 'POST',
  );
  await submit.click();
  const response = await saved;
  expect(response.status()).toBe(409);
  const { error } = (await response.json()) as { error: { code: string; message: string } };
  expect(error.code).toBe('time_overlap');
  const panel = dialog.getByRole('alert').filter({ hasText: error.message });
  await expect(panel).toBeVisible();
  return { dialog, submit, panel, message: error.message };
}

test.describe('en el teléfono', () => {
  test.use(PHONE);

  // AC-NOTI-01, AC-NOTI-03
  test('el 409 aparece arriba, sobre el diálogo, y cerrar el formulario lo quita', async ({ page }) => {
    const { dialog, panel, message } = await submitOverlap(page);
    const card = notice(page);
    await expect(card).toContainText(message);
    await expect(card).toBeInViewport({ ratio: 1 });
    // Arriba de la pantalla y nada la tapa: ni el diálogo modal.
    await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(80);
    expect(
      await card.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }),
    ).toBe(true);
    await expect(panel).toBeVisible();
    await expect(dialog.getByLabel('Nota (opcional)')).toHaveValue('Reunión de avance');

    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(closeNotice(page)).toHaveCount(0);
  });

  // AC-NOTI-02
  test('dos toques seguidos en «Cerrar aviso» no cierran el diálogo ni borran lo escrito', async ({ page }) => {
    const { dialog, panel } = await submitOverlap(page);
    await expect(closeNotice(page)).toBeInViewport({ ratio: 1 });
    await notice(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = (await closeNotice(page).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(closeNotice(page)).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-closing');
    await expect(dialog.getByLabel('Nota (opcional)')).toHaveValue('Reunión de avance');
    await expect(panel).toBeVisible();
  });

  // AC-NOTI-05
  test('«Cerrar aviso» se alcanza con Tab dentro del diálogo y devuelve el foco', async ({ page }) => {
    const { submit } = await submitOverlap(page);
    await expect(closeNotice(page)).toBeVisible();
    await submit.focus();
    await page.keyboard.press('Tab');
    await expect(closeNotice(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(closeNotice(page)).toHaveCount(0);
    await expect(submit).toBeFocused();
  });

  // AC-NOTI-06
  test('con movimiento reducido aparece y desaparece solo con fundido', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { noticeTransitions: seen });
      document.addEventListener(
        'transitionrun',
        (e) => (e.target as Element).closest('[popover]') && seen.push(e.propertyName),
        true,
      );
    });
    const transitions = () =>
      page.evaluate(() => (window as unknown as { noticeTransitions: string[] }).noticeTransitions);
    await submitOverlap(page);
    await expect.poll(transitions).toContain('opacity');
    const entered = (await transitions()).length;
    await closeNotice(page).tap();
    await expect(closeNotice(page)).toHaveCount(0);
    const all = await transitions();
    expect(all.slice(entered)).toContain('opacity');
    expect(all).not.toContain('transform');
    expect(all).not.toContain('translate');
  });

  // AC-NOTI-01 (sin diálogo, sin respuesta HTTP)
  for (const [name, disconnect] of [
    ['la petición falla', (page: Page) => page.route('**/api/v1/me', (route) => route.abort())],
    ['no hay conexión', (page: Page) => page.context().setOffline(true)],
  ] as const) {
    test(`Configuración: si ${name}, avisa al instante con notificación y panel`, async ({ page }) => {
      await registerUser(page.request);
      await page.goto('/app/settings');
      await page.getByLabel('Nombre completo').fill('Ana Sin Red');
      await disconnect(page);
      await page.locator('#tiempo').getByRole('button', { name: 'Guardar cambios' }).click();
      await expect(page.getByRole('alert').filter({ hasText: NETWORK_MESSAGE })).toBeVisible();
      await expect(notice(page)).toContainText(NETWORK_MESSAGE);
      await expect(notice(page)).toBeInViewport({ ratio: 1 });
    });
  }

  // AC-NOTI-04
  test('un error de campo marca el campo y no genera notificación', async ({ page }) => {
    await page.route('**/api/v1/time-entries', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 422,
            json: {
              error: {
                code: 'validation_error',
                message: 'Revisa los datos.',
                details: [{ field: 'started_at', message: 'Hora de inicio no válida.' }],
              },
            },
          })
        : route.continue(),
    );
    await registerUser(page.request);
    const company = await createCompany(page.request);
    const task = await createTask(page.request, company.id);
    await page.goto('/app/activities?log=1');
    const dialog = page.getByRole('dialog', { name: 'Registrar horas' });
    await pickActivity(dialog, company.name, task.title);
    await dialog.getByRole('textbox', { name: 'Inicio', exact: true }).fill('09:00');
    await dialog.getByRole('textbox', { name: 'Fin', exact: true }).fill('10:00');
    await dialog.getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(dialog.getByRole('textbox', { name: 'Inicio', exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(closeNotice(page)).toHaveCount(0);
    await expect(dialog.getByText('Revisa los datos.')).toHaveCount(0);
  });

  // AC-NOTI-05: tocar el texto (no solo la X) tampoco mueve el foco ni cierra el teclado.
  test('tocar el texto de la notificación no le quita el foco al campo', async ({ page }) => {
    const { dialog, message } = await submitOverlap(page);
    const text = notice(page).getByText(message);
    await expect(text).toBeInViewport({ ratio: 1 });
    await notice(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const note = dialog.getByLabel('Nota (opcional)');
    await note.focus();
    await text.tap();
    await expect(note).toBeFocused();
  });

  // Revisión F1-16, hallazgo 1: sin red la sesión sigue viva; la app no puede aparentar que se cerró.
  test('sin conexión, «Cerrar sesión» no sale de la app, avisa y funciona al volver la red', async ({ page }) => {
    await registerUser(page.request);
    await page.goto('/app/settings');
    const more = page.getByRole('dialog', { name: 'Más' });
    const openMore = () => page.getByRole('button', { name: 'Más', exact: true }).tap();
    await openMore();
    await page.context().setOffline(true);
    await more.getByRole('button', { name: 'Cerrar sesión' }).tap();

    // Visible de verdad: la hoja modal deja debajo (e inerte) lo que no esté en la capa superior.
    const warning = page.getByText('No pudimos cerrar tu sesión');
    await expect
      .poll(() =>
        warning
          .evaluateAll((els) =>
            els.some((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
            }),
          )
          // Si la app navega a /login, que falle por «no hay aviso» y no por el contexto destruido.
          .catch(() => false),
      )
      .toBe(true);
    await expect(page).toHaveURL(/\/app\/settings/);

    await page.context().setOffline(false);
    if (!(await more.isVisible())) await openMore();
    await more.getByRole('button', { name: 'Cerrar sesión' }).tap();
    await expect(page).toHaveURL(/\/login/);
    expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);
  });
});

// AC-NOTI-04: el corte está en 640 px.
for (const width of [639, 640, 1280]) {
  const phone = width < 640;
  test(`a ${width} px el error ${phone ? 'también' : 'no'} sale como notificación`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const { panel } = await submitOverlap(page);
    await expect(panel).toBeVisible();
    if (phone) await expect(closeNotice(page)).toBeVisible();
    else await expect(closeNotice(page)).toBeHidden();
  });
}
