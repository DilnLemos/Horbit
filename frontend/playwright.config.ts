import { defineConfig, devices } from '@playwright/test';

/**
 * E2E contra la app real: el frontend compilado (astro preview, con proxy de /api) y un backend
 * FastAPI propio en otro puerto, que solo acepta el origen de la vista previa (protección CSRF por
 * origen). Necesita PostgreSQL en marcha (docker compose up -d db) con las migraciones aplicadas.
 */
const PORT = Number(process.env.E2E_PORT ?? 4322);
const API_PORT = Number(process.env.E2E_API_PORT ?? 8001);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const API = `http://127.0.0.1:${API_PORT}`;

export default defineConfig({
  testDir: './e2e',
  // Vacía el limitador de intentos en PostgreSQL antes de cada ejecución (ver e2e/global-setup.ts).
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: ORIGIN,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: 'iphone.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // Los controles de selección se comprueban en los tres motores (AC-CTRL-01).
    {
      name: 'firefox',
      testMatch: 'controls.spec.ts',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit',
      testMatch: 'controls.spec.ts',
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
    // Motor de Safari. No pinta los campos nativos de iOS ni su zoom: eso se mira en un iPhone real.
    { name: 'iphone', testMatch: 'iphone.spec.ts', use: devices['iPhone 16 Pro'] },
  ],
  webServer: [
    {
      command: `uv run --directory ../backend uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT}`,
      url: `${API}/api/health`,
      // SMTP_HOST vacío gana a backend/.env: los E2E nunca envían correo (el backend solo lo anota).
      env: { ALLOWED_ORIGINS: ORIGIN, SMTP_HOST: '' },
      // Uno ya abierto podría tener SMTP real.
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // --ignore-lock: en primer plano aunque Astro detecte un agente (si no, se va a segundo plano y
      // Playwright lo da por terminado).
      command: `npm run build && npx astro preview --ignore-lock --host 127.0.0.1 --port ${PORT}`,
      url: `${ORIGIN}/login`,
      env: { API_PROXY_TARGET: API },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
