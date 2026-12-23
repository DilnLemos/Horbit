import { expect, test, type Page } from '@playwright/test';
import { createCompany, createTask, registerUser, startTimerSince } from './support';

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

/** Cuenta los `AudioContext` de la pestaña: uno por toque de campana. */
function countChimes() {
  const w = window as unknown as { chimes: number; AudioContext: typeof AudioContext };
  w.chimes = 0;
  w.AudioContext = class extends w.AudioContext {
    constructor() {
      super();
      w.chimes++;
    }
  };
}

const chimes = (page: Page) => page.evaluate(() => (window as unknown as { chimes: number }).chimes);
const notice = (page: Page) => page.getByRole('region', { name: 'Aviso del cronómetro' });
/** Gesto previo de la persona: sin él, el navegador no deja sonar. */
const touch = (page: Page) => page.getByRole('heading', { level: 1 }).click();

async function almostDueTimer(page: Page) {
  await registerUser(page.request);
  const company = await createCompany(page.request);
  const task = await createTask(page.request, company.id, 'Soporte mensual');
  await startTimerSince(page.request, task.id, 2 * 3600 - 15);
  return task;
}

test('AC-TIME-15: al llegar al umbral suena una sola pestaña y responder quita el aviso de las dos', async ({
  page,
  context,
}) => {
  test.slow(); // El umbral se cumple 15 s después de preparar el cronómetro.
  await context.addInitScript(countChimes);
  await almostDueTimer(page);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto('/app/dashboard');
    await touch(tab);
    await expect(notice(tab)).toBeHidden();
  }

  for (const tab of [page, other]) await expect(notice(tab)).toBeVisible({ timeout: 30_000 });
  await expect(notice(page).getByRole('button', { name: 'Detener' })).toBeVisible();
  await expect.poll(async () => (await chimes(page)) + (await chimes(other))).toBe(1);

  await notice(other).getByRole('button', { name: 'Sigo trabajando' }).focus();
  await other.keyboard.press('Enter');
  for (const tab of [other, page]) await expect(notice(tab)).toBeHidden({ timeout: 10_000 });
  expect((await chimes(page)) + (await chimes(other))).toBe(1);
});

for (const reason of ['campana silenciada', 'sonido bloqueado por el navegador'] as const) {
  test(`AC-TIME-15: con ${reason} el aviso aparece igual, sin sonido`, async ({ page }) => {
    test.slow();
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(countChimes);
    if (reason === 'sonido bloqueado por el navegador') {
      // Playwright marca sus propias evaluaciones como gesto: la falta de gesto se simula.
      await page.addInitScript(() =>
        Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } }),
      );
    }
    const task = await almostDueTimer(page);
    if (reason === 'campana silenciada') {
      const saved = await page.request.patch('/api/v1/me', { data: { preferences: { timer_chime_enabled: false } } });
      expect(saved.ok(), await saved.text()).toBeTruthy();
    }
    await page.goto('/app/dashboard');
    await touch(page);

    await expect(notice(page)).toBeVisible({ timeout: 30_000 });
    expect(await chimes(page)).toBe(0);
    await notice(page).getByRole('button', { name: 'Detener' }).focus();
    await page.keyboard.press('Enter');
    await expect(notice(page)).toBeHidden();
    const entries = await page.request.get(`/api/v1/time-entries?task_id=${task.id}`);
    const body = (await entries.json()) as { items: { ended_at: string | null }[] };
    expect(body.items[0].ended_at).not.toBeNull();
    expect(errors).toEqual([]);
  });
}
