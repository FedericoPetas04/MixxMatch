// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: PRIMEROS PASOS
// Abre la app con una carpeta de datos vacía y recorre los tres pasos de la primera vez: Equalizer
// APO listo, elegir el auricular y aplicar el perfil propuesto (el oficial, y en otro auricular un
// AutoEQ calculado con su medición). El auricular elegido queda en Mi cadena, sin cuenta, y la cadena
// se recuerda al volver a abrir. También el caso sin Equalizer APO instalado.
// Los auriculares de prueba se eligen del catálogo real a través de la API.
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, api, entornoConLibrerias, fijarTamano, rutaDeElectron } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = rutaDeElectron();
const SALIDA = { id: '{0.0.0.00000000}.{auriculares-prueba}', nombre: 'Auriculares de prueba (USB)', factorForma: 3, apo: true };

let carpeta: string;

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-primer-arranque-e2e-'));
  fs.mkdirSync(path.join(carpeta, 'apo'));
  fs.writeFileSync(path.join(carpeta, 'apo', 'config.txt'), '');
  fs.writeFileSync(path.join(carpeta, 'salida.txt'), `${JSON.stringify({ tipo: 'estado', predeterminada: SALIDA.id, salidas: [SALIDA] })}\n`);
});

test.afterAll(() => {
  if (carpeta) fs.rmSync(carpeta, { recursive: true, force: true });
});

// Abre la app con la carpeta de datos indicada y Equalizer APO en la carpeta indicada
async function abrir(datos: string, apo: string): Promise<{ app: ElectronApplication; ventana: Page }> {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...entornoConLibrerias(), MIXXMATCH_APO_CONFIG: apo, MIXXMATCH_DATOS_APP: datos, MIXXMATCH_SALIDA_PRUEBA: path.join(carpeta, 'salida.txt') }
  });
  const ventana = await app.firstWindow();
  return { app, ventana };
}
const eqSonando = () => fs.readFileSync(path.join(carpeta, 'apo', 'MixxMatch.txt'), 'utf8');

// Busca un auricular en el paso 2 y lo elige
async function elegirAuricular(ventana: Page, nombre: string) {
  const paso = ventana.getByTestId('paso-auricular');
  await paso.getByLabel('Buscar tu auricular').fill(nombre);
  await paso.getByRole('button', { name: new RegExp(nombre) }).first().click();
}

test('con Equalizer APO listo, aplica el perfil oficial del auricular y no vuelve a aparecer', async () => {
  const { headphones } = (await api<{ headphones: { brand: string; model: string; perfiles_oficiales: number; tiene_medicion: boolean }[] }>('/headphones')).data;
  const conOficial = headphones.find(h => h.perfiles_oficiales > 0)!;
  const conMedicion = headphones.find(h => h.tiene_medicion && !h.perfiles_oficiales)!;
  const { sources } = (await api<{ sources: { id: string; brand: string; model: string }[] }>('/sources')).data;
  const fuente = sources.find(s => `${s.brand} ${s.model}` === 'FiiO K7')!;
  const datos = path.join(carpeta, 'datos');
  // Equalizer APO recién instalado: config.txt con el ejemplo que trae (baja 6 dB y realza los graves)
  const configDeFabrica = 'Preamp: -6 dB\r\nInclude: example.txt\r\nGraphicEQ: 25 0; 40 0; 63 0; 100 0; 160 0; 250 0; 400 0; 630 0; 1000 0; 1600 0; 2500 0; 4000 0; 6300 0; 10000 0; 16000 0\r\n';
  fs.writeFileSync(path.join(carpeta, 'apo', 'config.txt'), configDeFabrica);

  let { app, ventana } = await abrir(datos, path.join(carpeta, 'apo'));
  try {
    await expect(ventana).toHaveURL('app://mixxmatch/bienvenida');
    const pasos = ventana.getByRole('list', { name: 'Pasos' });
    await expect(pasos.locator('[aria-current="step"]')).toContainText('Equalizer APO');

    // Paso 1: Equalizer APO está y en la salida actual
    const apo = ventana.getByTestId('paso-apo');
    await expect(apo.locator('[data-chequeo="instalado"]')).toHaveAttribute('data-ok', 'true');
    await expect(apo.locator('[data-chequeo="salida"]')).toHaveAttribute('data-ok', 'true');
    await expect(apo.getByTestId('pasos-instalar-apo')).toHaveCount(0);
    await expect(apo.locator('[data-chequeo="solo"]')).toHaveAttribute('data-ok', 'null');
    await expect(apo.locator('[data-chequeo="solo"]')).toContainText('lo desactiva al aplicar el primer EQ');
    await apo.getByRole('button', { name: 'Seguir' }).click();

    // Paso 2: el auricular, con los que tienen perfil marcados
    await expect(pasos.locator('[aria-current="step"]')).toContainText('Tu auricular');
    const nombre = `${conOficial.brand} ${conOficial.model}`;
    await ventana.getByTestId('paso-auricular').getByLabel('Buscar tu auricular').fill(nombre);
    await expect(ventana.getByTestId('paso-auricular').getByRole('button', { name: new RegExp(nombre) }).first()).toContainText('Perfil oficial');
    await elegirAuricular(ventana, nombre);

    // Paso 3: el perfil oficial, con su curva, se aplica a todo el sistema
    const perfil = ventana.getByTestId('paso-perfil');
    await expect(perfil.getByTestId('perfil-propuesto')).toContainText(nombre);
    await expect(perfil).toContainText('Perfil oficial');
    await expect(perfil.locator('.recharts-surface').first()).toBeVisible();
    await perfil.getByRole('button', { name: 'Aplicar al sistema' }).click();
    await expect(ventana).toHaveURL(/dashboard\?tab=inicio/);
    await expect(ventana.getByTestId('inicio-perfil')).toContainText(nombre);
    expect(eqSonando()).toContain(`# MixxMatch: ${nombre}`);
    expect(eqSonando()).toMatch(/^Filter 1:/m);
    // Mi cadena arranca con el auricular que se acaba de elegir
    await fijarTamano(app);
    await expect(ventana.getByTestId('panel-cadena')).toContainText(nombre);

    // El ejemplo de fábrica quedó comentado (con una copia de antes) y no se suma al perfil
    const config = fs.readFileSync(path.join(carpeta, 'apo', 'config.txt'), 'utf8');
    expect(config).not.toMatch(/^(Preamp|Include: example|GraphicEQ)/m);
    expect(config).toMatch(/^# Desactivado por MixxMatch \(ejemplo de Equalizer APO\): Preamp: -6 dB$/m);
    expect(config).toMatch(/^Include: MixxMatch\.txt$/m);
    expect(fs.readFileSync(path.join(carpeta, 'apo', 'config.antes-de-MixxMatch.txt'), 'utf8')).toBe(configDeFabrica);
    const chequeoSolo = ventana.getByTestId('inicio-apo').locator('[data-chequeo="solo"]');
    await expect(chequeoSolo).toHaveAttribute('data-ok', 'true');
    await expect(chequeoSolo).toContainText('quedó desactivado');

    // Desde Configuración se pueden volver a ver: esta vez, un auricular con medición y sin perfil
    await ventana.goto('app://mixxmatch/configuracion?seccion=general');
    await ventana.getByTestId('primeros-pasos').getByRole('button', { name: 'Volver a verlos' }).click();
    await expect(ventana).toHaveURL('app://mixxmatch/bienvenida');
    await ventana.getByTestId('paso-apo').getByRole('button', { name: 'Seguir' }).click();
    const otro = `${conMedicion.brand} ${conMedicion.model}`;
    await elegirAuricular(ventana, otro);
    await expect(ventana.getByTestId('perfil-propuesto')).toContainText(`${otro} · AutoEQ hacia`);
    await expect(ventana.getByTestId('paso-perfil')).toContainText('AutoEQ con la medición de');
    await ventana.getByTestId('paso-perfil').getByRole('button', { name: 'Aplicar al sistema' }).click();
    await expect(ventana.getByTestId('inicio-perfil')).toContainText(`${otro} · AutoEQ hacia`);
    expect(eqSonando()).toMatch(/^Filter 1:/m);
    await expect(ventana.getByTestId('panel-cadena')).toContainText(otro);

    // La fuente se elige en Sinergia y, sin cuenta, la cadena queda guardada en esta PC
    await ventana.goto('app://mixxmatch/dashboard?tab=synergy');
    await ventana.locator('#sinergia-src').selectOption({ value: fuente.id });
    await expect(ventana.getByTestId('panel-cadena')).toContainText(`${fuente.brand} ${fuente.model}`);
  } finally {
    await app.close();
  }

  // Al volver a abrir, va directo a la app
  ({ app, ventana } = await abrir(datos, path.join(carpeta, 'apo')));
  try {
    await expect(ventana.getByTestId('shell-escritorio')).toBeVisible();
    await expect(ventana.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
    expect(ventana.url()).not.toContain('bienvenida');
    await fijarTamano(app);
    await expect(ventana.getByTestId('panel-cadena')).toContainText(`${conMedicion.brand} ${conMedicion.model}`);
    await expect(ventana.getByTestId('panel-cadena')).toContainText(`${fuente.brand} ${fuente.model}`);
  } finally {
    await app.close();
  }
});

test('sin Equalizer APO explica cómo instalarlo y deja seguir sin aplicar', async () => {
  const { app, ventana } = await abrir(path.join(carpeta, 'datos-sin-apo'), path.join(carpeta, 'apo-que-no-existe'));
  try {
    await expect(ventana).toHaveURL('app://mixxmatch/bienvenida');
    const apo = ventana.getByTestId('paso-apo');
    await expect(apo.locator('[data-chequeo="instalado"]')).toHaveAttribute('data-ok', 'false');
    await expect(apo.getByTestId('pasos-instalar-apo')).toBeVisible();
    await expect(apo.getByRole('link', { name: 'Ir a la descarga' })).toHaveAttribute('href', 'https://equalizerapo.com/');
    await apo.getByRole('button', { name: 'Volver a comprobar' }).click();
    await expect(ventana.getByText('Todavía no está listo.')).toBeVisible();
    await apo.getByRole('button', { name: 'Seguir sin Equalizer APO' }).click();

    await elegirAuricular(ventana, (await api<{ headphones: { brand: string; model: string; perfiles_oficiales: number }[] }>('/headphones')).data.headphones.filter(h => h.perfiles_oficiales > 0).map(h => `${h.brand} ${h.model}`)[0]);
    const perfil = ventana.getByTestId('paso-perfil');
    await expect(perfil.getByTestId('perfil-propuesto')).toBeVisible();
    await expect(perfil).toContainText('Falta Equalizer APO');
    await expect(perfil.getByRole('button', { name: 'Aplicar al sistema' })).toBeDisabled();
    // Omitir lleva a la app
    await ventana.getByRole('button', { name: 'Omitir por ahora' }).click();
    await expect(ventana.getByTestId('shell-escritorio')).toBeVisible();
  } finally {
    await app.close();
  }
});
