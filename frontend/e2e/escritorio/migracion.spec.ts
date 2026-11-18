// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO: AJUSTES DE LA VERSIÓN ANTERIOR
// Abre la app con un ajustes-escritorio.json como lo escribía la versión anterior (sin "version",
// todo en un solo nivel) y comprueba que no se pierde nada: los perfiles, lo que suena, las
// preferencias, la copia del archivo viejo y el archivo nuevo ya convertido.
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, entornoConLibrerias } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = path.join(CARPETA_APP, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const SALIDA = { id: '{0.0.0.00000000}.{auriculares-prueba}', nombre: 'Auriculares de prueba (USB)', factorForma: 3, apo: true };
const EQ = 'Preamp: -4 dB\r\nFilter 1: ON PK Fc 3000 Hz Gain -2.5 dB Q 1.4';

// Ajustes como los guardaba la versión anterior
const AJUSTES_V1 = {
  perfiles: [
    { id: 'perfil-viejo', nombre: 'HD 600 · Harman', textoApo: EQ, actualizado: '2026-11-10T12:00:00.000Z' },
    { id: 'otro-perfil', nombre: 'IEM de viaje', textoApo: EQ, actualizado: '2026-11-11T12:00:00.000Z' }
  ],
  perfilActivo: 'perfil-viejo',
  encendido: false,
  eqAutomatico: false,
  asignaciones: [{ salidaId: SALIDA.id, nombre: SALIDA.nombre, perfilId: 'perfil-viejo' }],
  atajo: 'Ctrl+Shift+F9',
  avisoBandeja: true
};

test('convierte los ajustes de la versión anterior sin perder nada y deja una copia', async () => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');

  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-migracion-e2e-'));
  const carpetaApo = path.join(carpeta, 'apo');
  const carpetaDatos = path.join(carpeta, 'datos');
  const archivoSalida = path.join(carpeta, 'salida.txt');
  const archivoAjustes = path.join(carpetaDatos, 'ajustes-escritorio.json');
  fs.mkdirSync(carpetaApo);
  fs.mkdirSync(carpetaDatos);
  fs.writeFileSync(path.join(carpetaApo, 'config.txt'), '');
  fs.writeFileSync(archivoSalida, `${JSON.stringify({ tipo: 'estado', predeterminada: SALIDA.id, salidas: [SALIDA] })}\n`);
  const original = JSON.stringify(AJUSTES_V1, null, 2);
  fs.writeFileSync(archivoAjustes, original);

  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...entornoConLibrerias(), MIXXMATCH_APO_CONFIG: carpetaApo, MIXXMATCH_DATOS_APP: carpetaDatos, MIXXMATCH_SALIDA_PRUEBA: archivoSalida }
  });
  try {
    const ventana = await app.firstWindow();
    await ventana.waitForLoadState('domcontentloaded');

    // El estado es el mismo que tenía la versión anterior
    const estado = await ventana.evaluate(() => window.mixxmatchEscritorio!.estadoApp());
    expect(estado.perfiles.map(p => p.nombre)).toEqual(['HD 600 · Harman', 'IEM de viaje']);
    expect(estado.perfilActivo).toBe('perfil-viejo');
    expect(estado.encendido).toBe(false);
    expect(estado.eqAutomatico).toBe(false);
    expect(estado.atajo).toBe('Ctrl+Shift+F9');
    expect(estado.asignaciones).toEqual([{ salidaId: SALIDA.id, nombre: SALIDA.nombre, perfilId: 'perfil-viejo' }]);
    expect(await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.leer()))
      .toMatchObject({ audio: { eqAutomatico: false }, atajos: { alternarEq: 'Ctrl+Shift+F9' } });

    // El archivo quedó en la forma nueva y el viejo, copiado al lado tal como estaba
    await expect.poll(() => JSON.parse(fs.readFileSync(archivoAjustes, 'utf8')).version).toBe(2);
    const nuevo = JSON.parse(fs.readFileSync(archivoAjustes, 'utf8'));
    expect(nuevo.eq.perfiles).toHaveLength(2);
    expect(nuevo.eq.perfiles[0].textoApo).toBe(EQ);
    expect(nuevo.interno).toMatchObject({ avisoBandeja: true });
    expect(fs.readFileSync(path.join(carpetaDatos, 'ajustes-escritorio.v1.json'), 'utf8')).toBe(original);

    // La conversión quedó anotada en el registro local
    const registro = fs.readFileSync(path.join(carpetaDatos, 'registros', 'mixxmatch.log'), 'utf8');
    expect(registro).toContain('Se convirtieron los ajustes de la versión anterior');
  } finally {
    await app.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
});
