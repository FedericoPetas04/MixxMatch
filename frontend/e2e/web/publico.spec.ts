// =========================================================================
// MIXXMATCH E2E - WEB SIN SESIÓN
// Landing (degradados, versión y ballena del desarrollador), menú de temas con teclado, menú del
// celular, login, etiquetas del acceso, contraseña equivocada, recuperación de contraseña completa,
// ícono, descripción, robots.txt y títulos de la pestaña.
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

test('la landing muestra la versión y la ballena del desarrollador', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('MixxMatch 1.0', { exact: true })).toBeVisible();
  const ballena = page.getByRole('img', { name: /Ballena en pixel art/ });
  await ballena.scrollIntoViewIfNeeded();
  await expect(ballena).toBeVisible();
  // El dibujo se ve entero, con sus 11 colores y en proporción (31 × 15 píxeles)
  const dibujo = ballena.locator('svg');
  await expect(dibujo.locator('path')).toHaveCount(11);
  const caja = await dibujo.boundingBox();
  expect(caja && Math.round((caja.width / caja.height) * 15)).toBe(31);
});

test('la landing compara web y app con lo que existe y lleva a la descarga', async ({ page }) => {
  await page.goto('/');
  // Nada de funciones que la app no tiene
  await expect(page.getByText(/Bit-Perfect|Control nativo de DAC|Windows\/Mac/)).toHaveCount(0);
  await expect(page.getByText('EQ en todo Windows con Equalizer APO')).toHaveCount(2);
  // "App de escritorio" lleva a la tarjeta de la app; sin dirección de descarga configurada, avisa que llega pronto
  await page.getByRole('button', { name: 'App de escritorio' }).click();
  await expect(page.getByTestId('descarga-pronto')).toBeInViewport();
  await expect(page.getByTestId('descarga-pronto')).toHaveText('Muy pronto para Windows 10 y 11');
  // Un link a /#descargar (el de "Abrir en la app") llega a la misma tarjeta
  await page.goto('/#descargar');
  await expect(page.getByTestId('descarga-pronto')).toBeInViewport();
});

test('iniciar sesión desde el formulario lleva al dashboard', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/auth');
  await page.getByPlaceholder('usuario@ejemplo.com').fill(usuario.email);
  await page.locator('input[type="password"]').fill(usuario.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('tablist', { name: 'Secciones del dashboard' })).toBeVisible();
});

test('una contraseña equivocada no entra', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/auth');
  await page.getByPlaceholder('usuario@ejemplo.com').fill(usuario.email);
  await page.locator('input[type="password"]').fill('no-es-la-clave');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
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

test('el acceso nombra cada campo por su etiqueta y no deja texto de relleno', async ({ page }) => {
  await page.goto('/auth');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('type', 'email');
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('type', 'password');
  await expect(page.getByText('Texto que todavía no voy a usar')).toHaveCount(0);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByLabel('Nombre de usuario')).toHaveAttribute('autocomplete', 'username');
});

test('el menú de temas de la landing se maneja con teclado', async ({ page }) => {
  await page.goto('/');
  const boton = page.getByRole('button', { name: 'Cambiar el tema' });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await boton.focus();
  await page.keyboard.press('Enter');
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  const menu = page.getByRole('menu', { name: 'Temas', exact: true });
  const temas = menu.getByRole('menuitemradio');
  // El foco arranca en el tema puesto; las flechas dan la vuelta y Fin va al último
  await expect(menu.getByRole('menuitemradio', { checked: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(temas.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(temas.first()).toBeFocused();
  // Escape cierra y devuelve el foco al botón
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(boton).toBeFocused();
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
});

test('en el celular la landing tiene su menú: se abre, Escape lo cierra y cada sección lo cierra al ir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  // Nada se sale a lo ancho
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByRole('link', { name: 'Entrar', exact: true })).toBeVisible();
  const boton = page.getByRole('button', { name: 'Abrir el menú' });
  await boton.click();
  const menu = page.locator('#menu-movil');
  await expect(menu).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cerrar el menú' })).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(boton).toBeFocused();
  await boton.click();
  await menu.getByRole('button', { name: 'El programa' }).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
});

test('la web tiene ícono, descripción, robots.txt y el título de cada pantalla', async ({ page, request }) => {
  await page.goto('/auth');
  await expect(page).toHaveTitle('Acceso · MixxMatch');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /auriculares/);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.png');
  const icono = await request.get('/favicon.png');
  expect(icono.status()).toBe(200);
  expect(icono.headers()['content-type']).toContain('image/png');
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /dashboard');
  await page.goto('/');
  await expect(page).toHaveTitle('MixxMatch');
});
