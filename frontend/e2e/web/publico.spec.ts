// =========================================================================
// MIXXMATCH E2E - WEB SIN SESIÓN
// Landing y degradados, login, contraseña equivocada y recuperación de contraseña completa.
// =========================================================================

import { test, expect } from '@playwright/test';
import { PASSWORD_PRUEBA, api, cerrarBase, crearLinkRecuperacion, crearUsuarioPrueba, leerUsuario } from '../apoyo';

test.afterAll(async () => { await cerrarBase(); });

test('la landing carga y los degradados se pintan', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/MixxMatch/);
  const degradados = page.locator('[class*="bg-linear-to"]');
  await expect(degradados.first()).toBeVisible();
  const fondos = await degradados.evaluateAll(els => els.map(e => getComputedStyle(e).backgroundImage));
  expect(fondos.length).toBeGreaterThan(0);
  expect(fondos.every(f => f.includes('linear-gradient'))).toBe(true);
});

test('iniciar sesión desde el formulario lleva al dashboard', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/auth');
  await page.getByPlaceholder('usuario@ejemplo.com').fill(usuario.email);
  await page.locator('input[type="password"]').fill(usuario.password);
  await page.getByRole('button', { name: 'Entrar al Dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('tablist', { name: 'Secciones del dashboard' })).toBeVisible();
});

test('una contraseña equivocada no entra', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/auth');
  await page.getByPlaceholder('usuario@ejemplo.com').fill(usuario.email);
  await page.locator('input[type="password"]').fill('no-es-la-clave');
  await page.getByRole('button', { name: 'Entrar al Dashboard' }).click();
  await expect(page.getByText(/incorrect|inválid/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/auth/);
});

test('recuperar la contraseña: pedir el link, crear una nueva y entrar con ella', async ({ page }) => {
  // Usuario aparte: cambiarle la contraseña cierra sus sesiones
  const otro = await crearUsuarioPrueba('r');
  const nueva = 'Clave-Recuperada-E2E-9';

  await page.goto('/auth');
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperá tu acceso' })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await page.getByPlaceholder('usuario@ejemplo.com').fill(otro.email);
  await page.getByRole('button', { name: 'Enviarme el link' }).click();
  await expect(page.getByRole('status')).toContainText('te enviamos un link');

  // El email no se puede leer desde el test: se crea un link válido como lo hace el backend
  const token = await crearLinkRecuperacion(otro.id);
  await page.goto(`/restablecer#token=${token}`);
  await expect(page.getByRole('heading', { name: 'Contraseña nueva' })).toBeVisible();
  // El token se saca de la barra de direcciones
  await expect(page).toHaveURL(/\/restablecer$/);

  await page.getByLabel('Contraseña nueva').fill(nueva);
  await page.getByLabel('Repetila').fill('otra-distinta-123');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Las dos contraseñas no coinciden')).toBeVisible();

  await page.getByLabel('Repetila').fill(nueva);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText(/ya podés iniciar sesión/)).toBeVisible();
  await expect(page).toHaveURL(/\/auth$/, { timeout: 5000 });

  expect((await api('/usuarios/login', { method: 'POST', body: { email: otro.email, password: PASSWORD_PRUEBA } })).status).toBe(401);
  expect((await api('/usuarios/login', { method: 'POST', body: { email: otro.email, password: nueva } })).status).toBe(200);

  // El mismo link no sirve dos veces
  await page.goto(`/restablecer#token=${token}`);
  await page.getByLabel('Contraseña nueva').fill('Otra-Clave-E2E-123');
  await page.getByLabel('Repetila').fill('Otra-Clave-E2E-123');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText(/venció o ya se usó/)).toBeVisible();
});

test('el link de recuperación sin código avisa y ofrece volver', async ({ page }) => {
  await page.goto('/restablecer');
  await expect(page.getByText(/no tiene un código válido/)).toBeVisible();
  await page.getByRole('link', { name: 'Ir a iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/auth$/);
});
