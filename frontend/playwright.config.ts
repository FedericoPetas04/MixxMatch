// =========================================================================
// MIXXMATCH E2E - CONFIGURACIÓN DE PLAYWRIGHT
// Tres proyectos: web (sin sesión), web-sesion (con la sesión guardada) y escritorio (Electron).
// Levanta el backend y Vite si no están corriendo. Correr con: npm run e2e
// =========================================================================

import { defineConfig } from '@playwright/test';
import { ARCHIVO_SESION_WEB, WEB, entornoConLibrerias } from './e2e/apoyo';

export default defineConfig({
  testDir: './e2e',
  // Un solo worker: comparten la base de desarrollo y los límites de intentos del backend
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: './e2e/.resultados',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: WEB,
    locale: 'es-AR',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { env: entornoConLibrerias() }
  },
  projects: [
    { name: 'web', testMatch: /web\/.*\.spec\.ts/, use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'web-sesion', testMatch: /sesion\/.*\.spec\.ts/, use: { browserName: 'chromium', viewport: { width: 1440, height: 900 }, storageState: ARCHIVO_SESION_WEB } },
    { name: 'escritorio', testMatch: /escritorio\/.*\.spec\.ts/ }
  ],
  webServer: [
    {
      command: 'npm --prefix ../backend start',
      url: 'http://localhost:3000/health',
      reuseExistingServer: true,
      timeout: 30_000
    },
    {
      command: 'npm run dev -- --port 5173 --strictPort',
      url: WEB,
      reuseExistingServer: true,
      timeout: 60_000
    }
  ]
});
