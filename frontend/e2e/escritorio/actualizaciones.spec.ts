// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: ACTUALIZACIONES
// Configuración › Actualizaciones con el actualizador simulado (escritorio/pruebas/
// actualizadorSimulado.js, que se porta como electron-updater) y manifiestos firmados con una clave
// Ed25519 creada para el test: canal estable y beta, una versión con la firma tocada que no se
// descarga, la descarga automática con su aviso y "Reiniciar y actualizar".
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, entornoConLibrerias } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = path.join(CARPETA_APP, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const requerir = createRequire(import.meta.url);
const firma = requerir(path.join(CARPETA_APP, 'firmaActualizaciones.js')) as { CAMPO_FIRMA: string; firmar(info: object, clavePrivada: string): string };
const claves = crypto.generateKeyPairSync('ed25519');
const PRIVADA = claves.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

test.describe.configure({ mode: 'serial' });

let app: ElectronApplication;
let ventana: Page;
let carpeta: string;

const archivo = (nombre: string) => path.join(carpeta, nombre);
const avisos = () => (fs.existsSync(archivo('avisos.txt')) ? fs.readFileSync(archivo('avisos.txt'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
const estadoDeActualizaciones = () => ventana.getByTestId('actualizaciones-estado');

// Publica una versión en el servidor simulado: el instalador y su manifiesto firmado (o con la firma
// de otro contenido, si "tocada")
function publicar(manifiesto: 'latest' | 'beta', version: string, { notas = `Novedades de la ${version}.`, tocada = false } = {}) {
  const nombre = `MixxMatch-Setup-${version}.exe`;
  const bytes = crypto.randomBytes(2048);
  fs.writeFileSync(path.join(archivo('servidor'), nombre), bytes);
  const info = { version, files: [{ url: nombre, sha512: crypto.createHash('sha512').update(bytes).digest('base64'), size: bytes.length }], releaseNotes: notas };
  const firmado = firma.firmar(tocada ? { ...info, version: '1.0.0' } : info, PRIVADA);
  fs.writeFileSync(path.join(archivo('servidor'), `${manifiesto}.yml`), [
    `version: ${version}`,
    'files:',
    `  - url: ${nombre}`,
    `    sha512: ${info.files[0].sha512}`,
    `    size: ${bytes.length}`,
    `path: ${nombre}`,
    `sha512: ${info.files[0].sha512}`,
    "releaseDate: '2026-11-18T12:00:00.000Z'",
    `releaseNotes: ${notas}`,
    `${firma.CAMPO_FIRMA}: ${firmado}`,
    ''
  ].join('\n'));
}

test.beforeAll(async () => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-actualizaciones-e2e-'));
  for (const sub of ['apo', 'datos', 'servidor']) fs.mkdirSync(archivo(sub));
  fs.writeFileSync(archivo('apo/config.txt'), '');
  fs.writeFileSync(archivo('clave.pub.pem'), claves.publicKey.export({ type: 'spki', format: 'pem' }));
  // Primeros pasos hechos y actualizaciones a mano, para que nada busque solo antes de tiempo
  fs.writeFileSync(archivo('datos/ajustes-escritorio.json'), JSON.stringify({ version: 2, interno: { primerArranqueHecho: true }, preferencias: { actualizaciones: { automaticas: false } } }));
  publicar('latest', '1.0.0');
  publicar('beta', '1.1.0-beta.1', { notas: 'Prueba de la mini ventana nueva.' });

  app = await _electron.launch({
    executablePath: ELECTRON,
    args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...entornoConLibrerias(),
      MIXXMATCH_APO_CONFIG: archivo('apo'),
      MIXXMATCH_DATOS_APP: archivo('datos'),
      MIXXMATCH_AVISOS_PRUEBA: archivo('avisos.txt'),
      MIXXMATCH_ACTUALIZACIONES_PRUEBA: archivo('servidor'),
      MIXXMATCH_ACTUALIZACIONES_CLAVE: archivo('clave.pub.pem')
    }
  });
  ventana = await app.firstWindow();
  await ventana.waitForLoadState('domcontentloaded');
  await ventana.goto('app://mixxmatch/configuracion?seccion=actualizaciones');
});

test.afterAll(async () => {
  await app?.close().catch(() => {});
  if (carpeta) fs.rmSync(carpeta, { recursive: true, force: true });
});

test('estable al día; en el canal beta aparece la versión de prueba con sus notas', async () => {
  await expect(ventana.getByRole('navigation', { name: 'Secciones de Configuración' }).getByRole('button', { name: 'Actualizaciones' })).toBeVisible();
  await expect(estadoDeActualizaciones()).toContainText('MixxMatch 1.0.0');
  await expect(estadoDeActualizaciones()).toContainText('Todavía no se buscaron versiones nuevas.');
  await estadoDeActualizaciones().getByRole('button', { name: 'Buscar ahora' }).click();
  await expect(estadoDeActualizaciones()).toContainText('Tenés la última versión. Última búsqueda:');

  await ventana.getByTestId('ajuste-actualizaciones.canal').getByRole('combobox').selectOption('beta');
  await expect(estadoDeActualizaciones()).toContainText('Hay una versión nueva: 1.1.0-beta.1.');
  await expect(ventana.getByTestId('actualizaciones-notas')).toContainText('Prueba de la mini ventana nueva.');
  await expect(estadoDeActualizaciones().getByRole('button', { name: 'Descargar la 1.1.0-beta.1' })).toBeVisible();

  await ventana.getByTestId('ajuste-actualizaciones.canal').getByRole('combobox').selectOption('estable');
  await expect(estadoDeActualizaciones()).toContainText('Tenés la última versión.');
  await expect(ventana.getByTestId('actualizaciones-notas')).toHaveCount(0);
});

test('una versión con la firma tocada no se descarga y queda anotada', async () => {
  publicar('latest', '1.0.1', { tocada: true });
  await estadoDeActualizaciones().getByRole('button', { name: 'Buscar ahora' }).click();
  await expect(estadoDeActualizaciones()).toContainText('La firma de la actualización no es de MixxMatch. No se descargó.');
  await expect(estadoDeActualizaciones().getByRole('button', { name: 'Buscar ahora' })).toBeEnabled();
  await expect.poll(() => fs.readFileSync(archivo('datos/registros/mixxmatch.log'), 'utf8')).toContain('Se rechazó la versión 1.0.1');
});

test('con "Actualizar sola", la versión bien firmada se descarga y avisa que está lista', async () => {
  publicar('latest', '1.0.1', { notas: 'La mini ventana abre más rápido.' });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(v => v.hide()));
  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.cambiar('actualizaciones.automaticas', true));
  await expect.poll(avisos).toEqual([{
    clave: 'actualizacion', titulo: 'MixxMatch 1.0.1 está lista', texto: 'Se instala al salir de la app, o ya mismo desde Configuración › Actualizaciones.', conSonido: false
  }]);
  await ventana.evaluate(() => window.mixxmatchEscritorio!.ventana.mostrarPrincipal());
  await expect(estadoDeActualizaciones()).toContainText('La 1.0.1 está lista. Se instala al reiniciar, o sola al salir de la app.');
  await expect(ventana.getByTestId('actualizaciones-notas')).toContainText('La mini ventana abre más rápido.');
});

test('"Reiniciar y actualizar" cierra la app para instalar la versión nueva', async () => {
  const cierre = app.waitForEvent('close');
  await estadoDeActualizaciones().getByRole('button', { name: 'Reiniciar y actualizar' }).click();
  await cierre;
  expect(fs.readFileSync(archivo('servidor/instalada.txt'), 'utf8')).toBe('1.0.1');
});
