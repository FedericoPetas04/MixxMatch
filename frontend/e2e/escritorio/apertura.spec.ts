// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: ENLACES, ARCHIVOS, AVISOS Y DIAGNÓSTICO
// Lo que llega por el sistema: un enlace mixxmatch:// al abrir la app y con la app abierta (una
// segunda instancia, como hace Windows), un archivo de EQ abierto con la app y uno arrastrado a la
// ventana, siempre con vista previa. También los avisos (se anotan en un archivo en lugar de
// mostrarse), "Copiar diagnóstico" y la aceleración por hardware, que se aplica al reiniciar.
// Necesita `npm run build:escritorio`, `npm install` en escritorio/ y el backend (lo levanta Playwright).
// =========================================================================

import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, entornoConLibrerias, leerUsuario } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = path.join(CARPETA_APP, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const SIN_SANDBOX = process.platform === 'linux' ? ['--no-sandbox'] : [];

const AURICULARES = { id: '{0.0.0.00000000}.{auriculares-prueba}', nombre: 'Auriculares de prueba (USB)', factorForma: 3, apo: true };
const PARLANTES = { id: '{0.0.0.00000000}.{parlantes-prueba}', nombre: 'Parlantes de prueba', factorForma: 1, apo: false };
const MIXXEQ = {
  formato: 'mixxeq', version: 1, app: 'MixxMatch', nombre: 'HD 600 Harman', auricular: { id: null, nombre: 'Sennheiser HD 600' }, preampDb: -5.5,
  bandas: [
    { tipo: 'LowShelf', frecuencia: 105, ganancia: 5.5, q: 0.71 },
    { tipo: 'Peak', frecuencia: 2800, ganancia: -3, q: 1.4 },
    { tipo: 'HighShelf', frecuencia: 10000, ganancia: 2, q: 0.7 }
  ]
};
const AUTOEQ = 'Preamp: -4.1 dB\r\nFilter 1: ON PK Fc 60 Hz Gain 4.0 dB Q 0.80\r\nFilter 2: ON PK Fc 3000 Hz Gain -2.5 dB Q 2.00\r\n';

test.describe.configure({ mode: 'serial' });

let app: ElectronApplication;
let ventana: Page;
let carpeta: string;
let entorno: NodeJS.ProcessEnv;

const archivo = (nombre: string) => path.join(carpeta, nombre);
const eqSonando = () => fs.readFileSync(archivo(path.join('apo', 'MixxMatch.txt')), 'utf8');
const registro = () => (fs.existsSync(archivo('datos/registros/mixxmatch.log')) ? fs.readFileSync(archivo('datos/registros/mixxmatch.log'), 'utf8') : '');
const avisos = () => (fs.existsSync(archivo('avisos.txt')) ? fs.readFileSync(archivo('avisos.txt'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
// Simula que Windows cambió la salida de audio predeterminada
const cambiarSalida = (actual: typeof AURICULARES) =>
  fs.writeFileSync(archivo('salida.txt'), `${JSON.stringify({ tipo: 'estado', predeterminada: actual.id, salidas: [AURICULARES, PARLANTES] })}\n`);

// Abre la app otra vez, como Windows con un enlace o un archivo: esa segunda instancia le pasa los
// argumentos a la que ya está abierta y se cierra sola
function abrirOtraVez(...argumentos: string[]): Promise<number | null> {
  return new Promise((resolver, rechazar) => {
    const proceso = spawn(ELECTRON, [CARPETA_APP, ...SIN_SANDBOX, ...argumentos], { env: entorno, stdio: 'ignore' });
    const limite = setTimeout(() => { proceso.kill(); rechazar(new Error('La segunda instancia no se cerró')); }, 20_000);
    proceso.on('exit', codigo => { clearTimeout(limite); resolver(codigo); });
    proceso.on('error', error => { clearTimeout(limite); rechazar(error); });
  });
}

// Abre la app con la carpeta de prueba (y, si se pasan, argumentos como los de Windows)
async function abrirApp(...argumentos: string[]) {
  app = await _electron.launch({ executablePath: ELECTRON, args: [CARPETA_APP, ...SIN_SANDBOX, ...argumentos], env: entorno });
  ventana = await app.firstWindow();
  await ventana.waitForLoadState('domcontentloaded');
}

test.beforeAll(async () => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-apertura-e2e-'));
  fs.mkdirSync(archivo('apo'));
  fs.writeFileSync(archivo('apo/config.txt'), '');
  // Los primeros pasos ya se hicieron: la app abre directo
  fs.mkdirSync(archivo('datos'));
  fs.writeFileSync(archivo('datos/ajustes-escritorio.json'), JSON.stringify({ version: 2, interno: { primerArranqueHecho: true } }));
  cambiarSalida(AURICULARES);
  fs.writeFileSync(archivo('HD 600.mixxeq'), JSON.stringify(MIXXEQ));
  fs.writeFileSync(archivo('dañado.mixxeq'), '{"formato":"mixxeq"');
  fs.writeFileSync(archivo('AutoEQ ParametricEQ.txt'), AUTOEQ);

  entorno = {
    ...entornoConLibrerias(),
    MIXXMATCH_APO_CONFIG: archivo('apo'),
    MIXXMATCH_DATOS_APP: archivo('datos'),
    MIXXMATCH_SALIDA_PRUEBA: archivo('salida.txt'),
    MIXXMATCH_AVISOS_PRUEBA: archivo('avisos.txt')
  };
  await abrirApp('mixxmatch://abrir/seccion/sistema');
});

test.afterAll(async () => {
  await app?.close().catch(() => {});
  if (carpeta) fs.rmSync(carpeta, { recursive: true, force: true });
});

test('un enlace con el que se abre la app lleva a su sección', async () => {
  await expect(ventana).toHaveURL(/tab=ajustar&vista=sistema/);
  await expect(ventana.getByTestId('shell-escritorio')).toBeVisible();
});

test('con la app abierta, un enlace lleva a la sección y uno que no sirve no hace nada', async () => {
  expect(await abrirOtraVez('mixxmatch://abrir/seccion/desktop')).toBe(0);
  await expect(ventana).toHaveURL(/tab=desktop/);

  expect(await abrirOtraVez('mixxmatch://abrir/seccion/admin')).toBe(0);
  await expect.poll(registro).toContain('Se descartó un enlace');
  await expect(ventana).toHaveURL(/tab=desktop/);
});

test('un enlace a un auricular abre su ficha y uno a un perfil lo abre en Ecualizar', async () => {
  const usuario = leerUsuario();
  await ventana.evaluate(({ token, usuario }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
  }, { token: usuario.token, usuario: { id: usuario.id, username: usuario.username, email: usuario.email, role: 'user' } });
  await ventana.reload();

  await abrirOtraVez(`mixxmatch://abrir/auricular/${usuario.headphoneId}`);
  await expect(ventana).toHaveURL(/tab=catalog&equipo=/);
  const ficha = ventana.getByRole('dialog', { name: /^Ficha de / });
  await expect(ficha).toBeVisible();
  await ventana.keyboard.press('Escape');
  await expect(ficha).toHaveCount(0);

  await abrirOtraVez(`mixxmatch://abrir/perfil/${usuario.perfilId}`);
  await expect(ventana).toHaveURL(/tab=ajustar&vista=ecualizar&perfil=/);
  await expect(ventana.getByText(`Escuchá «${usuario.perfilNombre}»`)).toBeVisible();
});

test('un .mixxeq abierto con la app muestra la vista previa y se aplica recién al confirmar', async () => {
  const sonando = () => (fs.existsSync(archivo('apo/MixxMatch.txt')) ? eqSonando() : '');
  const antes = sonando();
  await abrirOtraVez(archivo('HD 600.mixxeq'));
  const vista = ventana.getByTestId('vista-previa-eq');
  await expect(vista).toBeVisible();
  await expect(vista).toContainText('Archivo «HD 600.mixxeq»');
  await expect(vista.getByRole('heading', { name: 'HD 600 Harman' })).toBeVisible();
  await expect(vista.getByTestId('vista-previa-bandas')).toHaveText('3 bandas');
  await expect(vista).toContainText('Para Sennheiser HD 600');
  // Todavía no se aplicó nada
  expect(sonando()).toBe(antes);

  await vista.getByRole('button', { name: 'Aplicar al sistema' }).click();
  await expect(vista).toHaveCount(0);
  await expect.poll(eqSonando).toMatch(/Filter 1: ON LSC Fc 105 Hz Gain 5\.5 dB Q 0\.71/);
  expect(await ventana.evaluate(() => window.mixxmatchEscritorio!.estadoApp().then(e => e.perfiles.map(p => p.nombre)))).toContain('HD 600 Harman');
});

test('un archivo que no se puede leer explica por qué, sin vista previa', async () => {
  await abrirOtraVez(archivo('dañado.mixxeq'));
  await expect(ventana.getByText('El archivo .mixxeq está dañado: no se puede leer.')).toBeVisible();
  await expect(ventana.getByTestId('vista-previa-eq')).toHaveCount(0);
});

test('un .txt arrastrado a la ventana se puede guardar en la cuenta y se abre en Ecualizar', async () => {
  await ventana.evaluate(texto => {
    const datos = new DataTransfer();
    datos.items.add(new File([texto], 'AutoEQ ParametricEQ.txt', { type: 'text/plain' }));
    window.dispatchEvent(new DragEvent('dragover', { dataTransfer: datos, bubbles: true, cancelable: true }));
  }, AUTOEQ);
  await expect(ventana.getByTestId('soltar-archivo')).toBeVisible();
  await ventana.evaluate(texto => {
    const datos = new DataTransfer();
    datos.items.add(new File([texto], 'AutoEQ ParametricEQ.txt', { type: 'text/plain' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: datos, bubbles: true, cancelable: true }));
  }, AUTOEQ);
  await expect(ventana.getByTestId('soltar-archivo')).toHaveCount(0);

  const vista = ventana.getByTestId('vista-previa-eq');
  await expect(vista.getByRole('heading', { name: 'AutoEQ' })).toBeVisible();
  await expect(vista.getByTestId('vista-previa-bandas')).toHaveText('2 bandas');
  const nombre = `Archivo E2E ${Date.now().toString(36)}`;
  await vista.getByLabel('Nombre').fill(nombre);
  await vista.getByRole('button', { name: 'Guardar en mi cuenta' }).click();
  await expect(vista).toHaveCount(0);
  await expect(ventana).toHaveURL(/vista=ecualizar&perfil=/);
  await expect(ventana.getByText(`Escuchá «${nombre}»`)).toBeVisible();
});

test('la paleta de comandos abre un archivo de EQ elegido en el diálogo', async () => {
  // Se empieza a esperar el diálogo antes de abrir la paleta: Playwright tarda un momento en poder atajarlo
  const eleccion = ventana.waitForEvent('filechooser');
  const paleta = ventana.getByTestId('paleta');
  await ventana.keyboard.press('Control+KeyK');
  await paleta.getByPlaceholder('Buscá una sección, un ajuste, un equipo o una acción').fill('archivo de EQ');
  await expect(paleta.getByRole('option')).toHaveText(['Abrir un archivo de EQ…']);
  await ventana.keyboard.press('Enter');
  await (await eleccion).setFiles(archivo('HD 600.mixxeq'));
  const vista = ventana.getByTestId('vista-previa-eq');
  await expect(vista.getByRole('heading', { name: 'HD 600 Harman' })).toBeVisible();
  await vista.getByRole('button', { name: 'Cancelar' }).click();
  await expect(vista).toHaveCount(0);
});

test('con la ventana oculta, avisa cuando el EQ automático cambia el perfil y, si se pide, cada cambio de salida', async () => {
  // Los parlantes tienen su perfil; los auriculares, el que se aplicó desde el archivo
  const estado = await ventana.evaluate(() => window.mixxmatchEscritorio!.estadoApp());
  const perfil = estado.perfiles.find(p => p.nombre === 'HD 600 Harman')!;
  await ventana.evaluate(texto => window.mixxmatchEscritorio!.aplicarEqSistema(texto, 'Parlantes del living'), 'Preamp: -2 dB\r\nFilter 1: ON PK Fc 100 Hz Gain 2 dB Q 1');
  const parlantes = (await ventana.evaluate(() => window.mixxmatchEscritorio!.estadoApp())).perfiles.find(p => p.nombre === 'Parlantes del living')!;
  await ventana.evaluate(([salida, id]) => window.mixxmatchEscritorio!.asignarPerfilASalida(salida, id), [PARLANTES.id, parlantes.id]);
  await ventana.evaluate(id => window.mixxmatchEscritorio!.usarPerfilGuardado(id), perfil.id);

  // Con la ventana al frente no avisa: lo ve en la app
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(v => v.hide()));
  cambiarSalida(PARLANTES);
  await expect.poll(avisos).toEqual([{ clave: 'perfilAutomatico', titulo: 'Ahora suena por Parlantes de prueba', texto: 'El EQ automático puso «Parlantes del living».', conSonido: false }]);

  // Un cambio de salida sin cambio de perfil solo avisa si se pidió
  await ventana.evaluate(() => window.mixxmatchEscritorio!.asignarPerfilASalida('{0.0.0.00000000}.{auriculares-prueba}', null));
  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.cambiar('audio.salidaSinPerfil', 'mantener'));
  cambiarSalida(AURICULARES);
  await expect.poll(async () => (await ventana.evaluate(() => window.mixxmatchEscritorio!.estadoApp())).salidaActual?.id).toBe(AURICULARES.id);
  expect(avisos()).toHaveLength(1);

  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.cambiar('notificaciones.cambioSalida', true));
  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.cambiar('notificaciones.sonido', true));
  cambiarSalida(PARLANTES);
  await expect.poll(() => avisos().length).toBe(2);
  expect(avisos()[1]).toMatchObject({ titulo: 'Ahora suena por Parlantes de prueba', conSonido: true });

  await ventana.evaluate(() => window.mixxmatchEscritorio!.ventana.mostrarPrincipal());
});

test('"Copiar diagnóstico" deja en el portapapeles un resumen sin datos personales', async () => {
  await ventana.goto('app://mixxmatch/configuracion?seccion=avanzado');
  await ventana.getByTestId('copiar-diagnostico').getByRole('button', { name: 'Copiar' }).click();
  const texto = ventana.getByTestId('diagnostico-texto');
  await expect(texto).toContainText('Diagnóstico de MixxMatch');
  await expect(texto).toContainText('Perfiles guardados en la app: 2');
  await expect(texto).toContainText('Parlantes de prueba [predeterminada]');
  const copiado = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copiado).toBe(await texto.textContent());
  for (const privado of ['HD 600 Harman', 'Parlantes del living', leerUsuario().email, os.homedir()]) expect(copiado).not.toContain(privado);
});

test('la aceleración por hardware se aplica al reiniciar', async () => {
  const fila = ventana.getByTestId('ajuste-avanzado.aceleracion');
  await fila.getByRole('switch').click();
  await expect(ventana.getByTestId('reinicio-pendiente')).toContainText('Reiniciá para aplicar la aceleración por hardware');
  expect(await ventana.evaluate(() => window.mixxmatchEscritorio!.sistema.info().then(i => i.aceleracion))).toBe(true);

  await app.close();
  await abrirApp();
  expect(await ventana.evaluate(() => window.mixxmatchEscritorio!.sistema.info().then(i => i.aceleracion))).toBe(false);
  expect(await app.evaluate(({ app }) => app.getGPUFeatureStatus().gpu_compositing)).toMatch(/disabled|unavailable/);
});
