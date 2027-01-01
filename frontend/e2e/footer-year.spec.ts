import { expect, test } from '@playwright/test';

// El HTML se compila una vez: el pie debe mostrar el año en que se visita, no el de la compilación.
for (const path of ['/', '/privacidad', '/terminos']) {
  test(`el pie de ${path} muestra el año actual`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2031-06-15T12:00:00Z'));
    await page.goto(path);
    await expect(page.getByRole('contentinfo')).toContainText('© 2031 Horbit');
  });
}
