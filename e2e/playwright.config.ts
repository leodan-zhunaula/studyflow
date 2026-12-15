// =============================================================================
// e2e/playwright.config.ts — Pruebas end-to-end de StudyFlow
// =============================================================================
// Levanta una pila AISLADA (no usa tu Docker ni `studyflow_dev`):
//   Moodle falso :3212  →  backend :3211 (PostgreSQL `studyflow_test_e2e`)  →  frontend :5273
// El frontend corre en modo REAL (VITE_USE_MOCKS=false) y Vite reenvía /api al backend de prueba.
// Requisitos: PostgreSQL local con DB_USER/DB_PASSWORD en el `.env` de la raíz, y las
// dependencias instaladas en backend/ y frontend/ (npm ci).
// -----------------------------------------------------------------------------
import { defineConfig, devices } from '@playwright/test'

const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT || '5273'
const BACKEND_PORT = process.env.E2E_BACKEND_PORT || '3211'
const MOODLE_PORT = process.env.FAKE_MOODLE_PORT || '3212'

export default defineConfig({
  testDir: './tests',
  // Las pruebas comparten UNA base de datos: se ejecutan una detrás de otra.
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalTeardown: './support/global-teardown.ts',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node support/fake-moodle.cjs',
      url: `http://localhost:${MOODLE_PORT}/feed.ics`,
      reuseExistingServer: false,
      env: { FAKE_MOODLE_PORT: MOODLE_PORT },
    },
    {
      command: 'node support/start-backend.cjs',
      url: `http://localhost:${BACKEND_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 90_000,
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort`,
      cwd: '../frontend',
      url: `http://localhost:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 90_000,
      env: { VITE_USE_MOCKS: 'false', API_PROXY: `http://localhost:${BACKEND_PORT}` },
    },
  ],
})
