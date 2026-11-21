// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: LA VENTANA RECUERDA CÓMO QUEDÓ
// Abre la app, la cambia de tamaño, de lugar y de tema, la cierra y la vuelve a abrir: tiene que
// volver igual. Y si lo guardado apunta a una pantalla que ya no está, abre en la principal.
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, entornoConLibrerias, fijarTamano } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = path.join(CARPETA_APP, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
// El gestor de ventanas puede correr la ventana unos píxeles (bordes, barra del sistema)
const MARGEN = 60;

let carpeta: string;
let carpetaDatos: string;
let archivoAjustes: string;

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-ventana-e2e-'));
  carpetaDatos = path.join(carpeta, 'datos');
  archivoAjustes = path.join(carpetaDatos, 'ajustes-escritorio.json');
  fs.mkdirSync(path.join(carpeta, 'apo'));
  fs.writeFileSync(path.join(carpeta, 'apo', 'config.txt'), '');
});

test.afterAll(() => {
  if (carpeta) fs.rmSync(carpeta, { recursive: true, force: true });
});

// Abre la app con la carpeta de datos de la prueba
const abrir = () => _electron.launch({
  executablePath: ELECTRON,
  args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
  env: { ...entornoConLibrerias(), MIXXMATCH_APO_CONFIG: path.join(carpeta, 'apo'), MIXXMATCH_DATOS_APP: carpetaDatos }
});
const leerInterno = () => JSON.parse(fs.readFileSync(archivoAjustes, 'utf8')).interno;
// Datos de la ventana y de la pantalla principal, desde el proceso principal
const medir = (app: ElectronApplication) => app.evaluate(({ BrowserWindow, screen }) => {
  const ventana = BrowserWindow.getAllWindows()[0];
  return {
    limites: ventana.getNormalBounds(),
    fondo: ventana.getBackgroundColor().toLowerCase(),
    visible: ventana.isVisible(),
    pantalla: screen.getPrimaryDisplay().workArea
  };
});

test('vuelve a abrir con el mismo tamaño, lugar y tema', async () => {
  let app = await abrir();
  let destino: { x: number; y: number; width: number; height: number };
  try {
    const ventana = await app.firstWindow();
    await expect(ventana.getByTestId('barra-titulo')).toBeVisible();
    // La ventana se muestra sola cuando ya pintó con el tema
    await expect.poll(async () => (await medir(app)).visible).toBe(true);

    // Un lugar y un tamaño que entren en la pantalla de la prueba
    const { pantalla } = await medir(app);
    destino = {
      x: pantalla.x + 90,
      y: pantalla.y + 70,
      width: Math.max(1024, Math.min(1180, pantalla.width - 120)),
      height: Math.max(680, Math.min(740, pantalla.height - 100))
    };
    // Si la pantalla es chica la app abrió maximizada: fijarTamano la saca de maximizada primero
    await fijarTamano(app, destino.width, destino.height, destino.x, destino.y);
    await expect.poll(() => leerInterno().ventana?.ancho).toBe(destino.width);
    expect(leerInterno().ventana).toMatchObject({ alto: destino.height, maximizada: false });

    await ventana.getByRole('button', { name: 'Tema de la app' }).click();
    await ventana.getByRole('menuitemradio', { name: 'Magenta' }).click();
    await expect.poll(() => leerInterno().tema).toEqual({ fondo: '#4c0519', texto: '#ffe4e6' });
  } finally {
    await app.close();
  }
  const guardada = leerInterno().ventana;

  app = await abrir();
  try {
    const ventana = await app.firstWindow();
    // Abre ya con el color del tema guardado (sin destello) y con el tamaño de antes
    const { limites, fondo } = await medir(app);
    expect(fondo).toBe('#4c0519');
    expect(limites.width).toBe(destino!.width);
    expect(limites.height).toBe(destino!.height);
    expect(Math.abs(limites.x - guardada.x)).toBeLessThanOrEqual(MARGEN);
    expect(Math.abs(limites.y - guardada.y)).toBeLessThanOrEqual(MARGEN);
    // La página usa el mismo tema que la ventana
    await expect(ventana.getByTestId('barra-titulo')).toHaveCSS('background-color', 'rgb(76, 5, 25)');
  } finally {
    await app.close();
  }
});

test('si lo guardado quedó fuera de las pantallas, abre en la principal', async () => {
  const documento = JSON.parse(fs.readFileSync(archivoAjustes, 'utf8'));
  documento.interno.ventana = { x: 90000, y: 90000, ancho: 1100, alto: 700, maximizada: false };
  fs.writeFileSync(archivoAjustes, JSON.stringify(documento));

  const app = await abrir();
  try {
    await app.firstWindow();
    const { limites, pantalla } = await medir(app);
    expect(limites.x).toBeGreaterThanOrEqual(pantalla.x - MARGEN);
    expect(limites.x + limites.width).toBeLessThanOrEqual(pantalla.x + pantalla.width + MARGEN);
    expect(limites.y).toBeGreaterThanOrEqual(pantalla.y - MARGEN);
    expect(limites.y + limites.height).toBeLessThanOrEqual(pantalla.y + pantalla.height + MARGEN);
    expect(limites.width).toBe(Math.min(1100, pantalla.width));
  } finally {
    await app.close();
  }
});
