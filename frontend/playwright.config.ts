// =========================================================================
// MIXXMATCH E2E - CONFIGURACIÓN DE PLAYWRIGHT
// Tres proyectos: web (sin sesión), web-sesion (con la sesión guardada) y escritorio (Electron).
// Levanta el backend y Vite si no están corriendo. Correr con: npm run e2e
// =========================================================================

import { defineConfig } from '@playwright/test';
import { API, ARCHIVO_SESION_WEB, WEB, entornoConLibrerias } from './e2e/apoyo';

// Puerto de una URL (las que no lo escriben usan el de siempre)
const puerto = (url: string, porDefecto: string) => new URL(url).port || porDefecto;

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
  // Una carpeta por proyecto. Con testMatch no alcanza: compara la ruta completa, y si el repositorio
  // está dentro de una carpeta que termina en "web", todos los tests serían de ese proyecto
  projects: [
    { name: 'web', testDir: './e2e/web', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'web-sesion', testDir: './e2e/sesion', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 }, storageState: ARCHIVO_SESION_WEB } },
    { name: 'escritorio', testDir: './e2e/escritorio' }
  ],
  // Los servidores que levanta usan los puertos de E2E_API_URL y E2E_WEB_URL y se conocen entre sí,
  // sin importar lo que digan los .env
  webServer: [
    {
      command: 'npm --prefix ../backend start',
      env: { PORT: puerto(API, '3000'), FRONTEND_URL: WEB },
      url: `${API}/health`,
      reuseExistingServer: true,
      timeout: 30_000
    },
    {
      command: `npm run dev -- --port ${puerto(WEB, '5173')} --strictPort`,
      env: { VITE_API_URL: API },
      url: WEB,
      reuseExistingServer: true,
      timeout: 60_000
    }
  ]
});
