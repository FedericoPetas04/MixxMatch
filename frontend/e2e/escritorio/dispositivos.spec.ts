// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: DISPOSITIVOS
// La sección Dispositivos con el ayudante de audio simulado (escritorio/nativo/ayudanteSimulado.js,
// el mismo protocolo que el ayudante de Windows), así se prueba todo el camino (ventana → puente →
// proceso principal → ayudante) sin tocar el audio de la PC: volumen y silencio, salida
// predeterminada, formato con confirmación y vuelta atrás, modo exclusivo, Windows sin la función
// de cambios, volver de la suspensión y cerrar con un formato sin confirmar.
// El estado de "Windows" es un archivo JSON (cambiarlo es como un aviso de Windows) y cada pedido
// que recibe el ayudante queda anotado en otro archivo.
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, entornoConLibrerias } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = path.join(CARPETA_APP, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const SIMULADO = path.join(CARPETA_APP, 'nativo', 'ayudanteSimulado.js');

const AURICULARES = {
  id: '{0.0.0.00000000}.{auriculares-prueba}', nombre: 'Auriculares de prueba (USB)', factorForma: 3, apo: true,
  formato: { hz: 48000, bits: 24, canales: 2, flotante: false }, volumen: 40, silencio: false,
  formatos: [{ hz: 44100, bits: 16 }, { hz: 44100, bits: 24 }, { hz: 48000, bits: 16 }, { hz: 48000, bits: 24 }, { hz: 96000, bits: 24 }]
};
const PARLANTES = {
  id: '{0.0.0.00000000}.{parlantes-prueba}', nombre: 'Parlantes de prueba', factorForma: 1, apo: false,
  formato: { hz: 48000, bits: 16, canales: 2, flotante: false }, volumen: 80, silencio: false
};
const EQ = 'Preamp: -3 dB\r\nFilter 1: ON PK Fc 1000 Hz Gain -3 dB Q 1';

test.describe.configure({ mode: 'serial' });

let app: ElectronApplication;
let ventana: Page;
let carpeta: string;

const archivo = (nombre: string) => path.join(carpeta, nombre);
// Pedidos que recibió el ayudante, sin el número
const pedidos = () => (fs.existsSync(archivo('pedidos.txt')) ? fs.readFileSync(archivo('pedidos.txt'), 'utf8').trim().split('\n').map(l => l.replace(/^\d+ /, '')) : []);
// "Windows" avisa un cambio: el estado simulado pasa a ser este
const windows = (estado: object) => fs.writeFileSync(archivo('windows.json'), JSON.stringify({ predeterminada: AURICULARES.id, cambios: true, salidas: [AURICULARES, PARLANTES], ...estado }));
const eqSonando = () => fs.readFileSync(path.join(carpeta, 'apo', 'MixxMatch.txt'), 'utf8');
// Una salida de la lista de Dispositivos
const salida = (nombre: string) => ventana.getByTestId('lista-salidas').getByRole('listitem', { name: nombre });

test.beforeAll(async () => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-dispositivos-e2e-'));
  fs.mkdirSync(archivo('apo'));
  fs.writeFileSync(path.join(archivo('apo'), 'config.txt'), '');
  windows({});

  app = await _electron.launch({
    executablePath: ELECTRON,
    args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...entornoConLibrerias(),
      MIXXMATCH_APO_CONFIG: archivo('apo'),
      MIXXMATCH_DATOS_APP: archivo('datos'),
      MIXXMATCH_AYUDANTE_PRUEBA: SIMULADO,
      MIXXMATCH_SIMULADO_ARCHIVO: archivo('windows.json'),
      MIXXMATCH_SIMULADO_REGISTRO: archivo('pedidos.txt')
    }
  });
  ventana = await app.firstWindow();
  await expect(ventana).toHaveURL('app://mixxmatch/bienvenida');
  await ventana.getByRole('button', { name: 'Omitir por ahora' }).click();
  await expect(ventana.getByTestId('shell-escritorio')).toBeVisible();
});

test.afterAll(async () => {
  await app?.close().catch(() => {});
  if (carpeta) fs.rmSync(carpeta, { recursive: true, force: true });
});

test('Dispositivos lista las salidas con su formato, volumen y Equalizer APO', async () => {
  await ventana.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Dispositivos' }).click();
  await expect(ventana).toHaveURL(/tab=desktop/);
  await expect(ventana.getByRole('heading', { level: 1, name: 'Dispositivos' })).toBeVisible();
  await expect(ventana).toHaveTitle('Dispositivos · MixxMatch');
  await expect(ventana.getByTestId('dispositivos-sin-control')).toHaveCount(0);

  // La predeterminada va primero
  await expect(ventana.getByTestId('lista-salidas').getByRole('listitem')).toHaveCount(2);
  await expect(ventana.getByTestId('lista-salidas').getByRole('listitem').first()).toHaveAccessibleName(AURICULARES.nombre);
  const auris = salida(AURICULARES.nombre);
  await expect(auris.getByTestId('salida-predeterminada')).toBeVisible();
  await expect(auris.getByTestId('salida-apo')).toHaveText('Con Equalizer APO');
  await expect(auris.getByTestId('formato-actual')).toHaveText('24 bits · 48 kHz');
  await expect(auris.getByRole('slider', { name: `Volumen de ${AURICULARES.nombre}` })).toHaveValue('40');
  // Los formatos que acepta, para elegir
  await expect(auris.getByLabel(`Formato de ${AURICULARES.nombre}`).locator('option')).toHaveText(['16 bits · 44,1 kHz', '24 bits · 44,1 kHz', '16 bits · 48 kHz', '24 bits · 48 kHz', '24 bits · 96 kHz']);

  const parlantes = salida(PARLANTES.nombre);
  await expect(parlantes.getByTestId('salida-apo')).toHaveText('Sin Equalizer APO');
  await expect(parlantes.getByRole('button', { name: 'Usar como predeterminada' })).toBeEnabled();
  await expect(ventana.getByTestId('apo-salidas')).toContainText(`«${AURICULARES.nombre}»`);
});

test('el volumen y el silencio se cambian desde la app y vuelven si los cambia Windows', async () => {
  const auris = salida(AURICULARES.nombre);
  await auris.getByRole('slider', { name: `Volumen de ${AURICULARES.nombre}` }).fill('65');
  await expect.poll(pedidos).toContain(`volumen ${AURICULARES.id} 65`);
  await expect(auris.getByTestId('volumen-valor')).toHaveText('65 %');

  await auris.getByRole('button', { name: `Silenciar ${AURICULARES.nombre}` }).click();
  await expect.poll(pedidos).toContain(`silenciar ${AURICULARES.id} 1`);
  await expect(auris.getByTestId('volumen-valor')).toHaveText('Mudo');
  await auris.getByRole('button', { name: `Activar el sonido de ${AURICULARES.nombre}` }).click();
  await expect(auris.getByTestId('volumen-valor')).toHaveText('65 %');

  // El Inicio muestra el mismo control para la salida que suena
  await ventana.keyboard.press('Control+Digit1');
  await expect(ventana.getByTestId('inicio-volumen').getByRole('slider')).toHaveValue('65');
  // Un cambio de volumen hecho en Windows (las teclas del teclado, por ejemplo) se ve solo
  windows({ salidas: [{ ...AURICULARES, volumen: 22 }, PARLANTES] });
  await expect(ventana.getByTestId('inicio-volumen').getByRole('slider')).toHaveValue('22');
  await ventana.getByTestId('inicio-ahora').getByRole('button', { name: 'Salidas y formato' }).click();
  await expect(ventana).toHaveURL(/tab=desktop/);
});

test('la salida predeterminada se cambia desde Dispositivos y desde Configuración', async () => {
  // Con el EQ automático, lo que se aplica queda asociado a la salida que suena
  await ventana.evaluate(texto => window.mixxmatchEscritorio!.aplicarEqSistema(texto, 'Perfil de los auriculares'), EQ);
  await expect(salida(AURICULARES.nombre)).toContainText('Perfil: Perfil de los auriculares');

  await salida(PARLANTES.nombre).getByRole('button', { name: 'Usar como predeterminada' }).click();
  await expect.poll(pedidos).toContain(`predeterminar ${PARLANTES.id}`);
  await expect(salida(PARLANTES.nombre).getByTestId('salida-predeterminada')).toBeVisible();
  await expect(ventana.getByTestId('lista-salidas').getByRole('listitem').first()).toHaveAccessibleName(PARLANTES.nombre);
  // Los parlantes no tienen perfil: el sistema queda sin EQ
  await expect.poll(eqSonando).not.toMatch(/^Filter/m);

  // Desde Configuración › Dispositivos se vuelve a los auriculares, y vuelve su perfil
  await ventana.goto('app://mixxmatch/configuracion?seccion=dispositivos');
  const config = ventana.getByTestId('configuracion');
  await expect(config.getByLabel('Salida predeterminada')).toHaveValue(PARLANTES.id);
  await expect(config.getByTestId('ajuste-apo')).toContainText(`Está puesto en «${AURICULARES.nombre}»`);
  await config.getByLabel('Salida predeterminada').selectOption({ label: AURICULARES.nombre });
  await expect.poll(pedidos).toContain(`predeterminar ${AURICULARES.id}`);
  await expect(config.getByLabel('Salida predeterminada')).toHaveValue(AURICULARES.id);
  await expect.poll(eqSonando).toMatch(/^Filter 1:/m);
  await config.getByRole('button', { name: 'Volver a escanear' }).click();
  await expect.poll(pedidos).toContain('estado');
  await config.getByRole('button', { name: 'Ir a Dispositivos' }).click();
  await expect(ventana).toHaveURL(/tab=desktop/);
});

test('un formato nuevo pide confirmación: queda si se confirma y vuelve solo si no', async () => {
  const auris = salida(AURICULARES.nombre);
  const formato = auris.getByLabel(`Formato de ${AURICULARES.nombre}`);
  const aviso = ventana.getByTestId('formato-pendiente');

  await formato.selectOption({ label: '16 bits · 44,1 kHz' });
  await expect(aviso).toContainText(`¿Se escucha bien «${AURICULARES.nombre}» en 16 bits · 44,1 kHz?`);
  await expect(aviso).toContainText('vuelve a 24 bits · 48 kHz en');
  await expect(aviso.getByRole('button', { name: 'Volver al anterior' })).toBeFocused();
  await expect(auris.getByTestId('formato-actual')).toHaveText('16 bits · 44,1 kHz');
  // Mientras espera no se puede elegir otro, y el aviso sigue en cualquier sección
  await expect(formato).toBeDisabled();
  await ventana.keyboard.press('Control+Digit2');
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Sí, dejarlo' }).click();
  await expect(aviso).toHaveCount(0);
  expect(pedidos().filter(p => p.startsWith('formato '))).toEqual([`formato ${AURICULARES.id} 44100 16`]);

  // "Volver al anterior" vuelve enseguida
  await ventana.goto('app://mixxmatch/dashboard?tab=desktop');
  await formato.selectOption({ label: '24 bits · 96 kHz' });
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Volver al anterior' }).click();
  await expect(aviso).toHaveCount(0);
  await expect(auris.getByTestId('formato-actual')).toHaveText('16 bits · 44,1 kHz');

  // Sin respuesta, a los 10 segundos vuelve solo
  await formato.selectOption({ label: '24 bits · 48 kHz' });
  await expect(auris.getByTestId('formato-actual')).toHaveText('24 bits · 48 kHz');
  await expect(aviso).toHaveCount(0, { timeout: 15_000 });
  await expect(auris.getByTestId('formato-actual')).toHaveText('16 bits · 44,1 kHz');
  expect(pedidos().filter(p => p.startsWith('formato ')).at(-1)).toBe(`formato ${AURICULARES.id} 44100 16`);
});

test('el puente rechaza pedidos de salidas que no están o con valores fuera de rango', async () => {
  const rechazos = await ventana.evaluate(async ({ auris }) => {
    const audio = window.mixxmatchEscritorio!.audio as any;
    const intentar = (accion: () => Promise<unknown>) => accion().then(() => 'aceptado', (e: Error) => e.message);
    return [
      await intentar(() => audio.volumen('{0.0.0.00000000}.{inventada}', 10)),
      await intentar(() => audio.volumen(auris, 150)),
      await intentar(() => audio.volumen(auris, 'fuerte')),
      await intentar(() => audio.cambiarFormato(auris, 22050, 16)),
      await intentar(() => audio.cambiarFormato(auris, 48000, 20)),
      await intentar(() => audio.cambiarFormato(auris, 96000, 16))
    ];
  }, { auris: AURICULARES.id });
  expect(rechazos).toEqual([
    'Esa salida de audio ya no está conectada.',
    'El volumen tiene que estar entre 0 y 100.',
    'El volumen tiene que ser un número.',
    'La frecuencia no está entre las opciones disponibles.',
    'La cantidad de bits no está entre las opciones disponibles.',
    'Esa salida no acepta ese formato.'
  ]);
});

test('si un programa usa la salida en modo exclusivo, o Windows no deja cambiarla, se explica', async () => {
  windows({ cambios: false, motivoCambios: 'Esta versión de Windows no tiene la función', salidas: [{ ...AURICULARES, exclusivo: true }, PARLANTES] });
  await ventana.goto('app://mixxmatch/dashboard?tab=desktop');
  await expect(ventana.getByTestId('aviso-exclusivo')).toContainText(`Un programa está usando «${AURICULARES.nombre}» en modo exclusivo`);
  await expect(ventana.getByTestId('dispositivos-sin-cambios')).toContainText('Esta versión de Windows no tiene la función');
  await expect(salida(PARLANTES.nombre).getByRole('button', { name: 'Usar como predeterminada' })).toBeDisabled();
  await expect(salida(AURICULARES.nombre).getByLabel(`Formato de ${AURICULARES.nombre}`)).toBeDisabled();
  // El volumen no depende de esa función
  await expect(salida(AURICULARES.nombre).getByRole('slider')).toBeEnabled();
  // El Inicio también avisa por qué el EQ no suena
  await ventana.keyboard.press('Control+Digit1');
  await expect(ventana.getByTestId('inicio')).toBeVisible();
  await expect(ventana.getByTestId('inicio').getByTestId('aviso-exclusivo')).toBeVisible();
  // Cuando el programa suelta la salida, el aviso se va solo (se vuelve a preguntar cada 5 s)
  windows({});
  await expect(ventana.getByTestId('inicio').getByTestId('aviso-exclusivo')).toHaveCount(0, { timeout: 8_000 });
});

test('al volver de la suspensión se vuelven a leer las salidas y, si se perdió, se reescribe el EQ', async () => {
  expect(eqSonando()).toMatch(/^Filter 1:/m);
  const antes = pedidos().length;
  // Mientras la PC dormía, algo vació el archivo del EQ
  fs.writeFileSync(path.join(carpeta, 'apo', 'MixxMatch.txt'), '');
  await app.evaluate(({ powerMonitor }) => { powerMonitor.emit('resume'); });
  await expect.poll(eqSonando).toMatch(/^Filter 1:/m);
  await expect.poll(() => pedidos().slice(antes)).toContain('estado');
  const registro = fs.readFileSync(path.join(carpeta, 'datos', 'registros', 'mixxmatch.log'), 'utf8');
  expect(registro).toContain('Al volver de la suspensión se volvió a escribir el EQ');
});

test('al cerrar la app con un formato sin confirmar, vuelve al anterior', async () => {
  await ventana.goto('app://mixxmatch/dashboard?tab=desktop');
  await salida(AURICULARES.nombre).getByLabel(`Formato de ${AURICULARES.nombre}`).selectOption({ label: '24 bits · 96 kHz' });
  await expect(ventana.getByTestId('formato-pendiente')).toBeVisible();
  await app.close();
  // El ayudante atiende la vuelta atrás antes de terminar
  await expect.poll(() => pedidos().filter(p => p.startsWith('formato ')).slice(-2)).toEqual([`formato ${AURICULARES.id} 96000 24`, `formato ${AURICULARES.id} 48000 24`]);
});
