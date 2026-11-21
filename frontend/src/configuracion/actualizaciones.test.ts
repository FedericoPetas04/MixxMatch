// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LOS TEXTOS DE LAS ACTUALIZACIONES
// Qué dice Configuración › Actualizaciones en cada paso, qué botón ofrece, cuándo muestra las notas,
// y que la paleta solo lleva a Actualizaciones si esta copia de la app las busca. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { type EstadoActualizaciones, type EstadoAppEscritorio } from '../plataforma/plataforma';
import { armarComandos } from '../comandos/comandos';
import { accionActualizacion, conNotas, textoActualizacion } from './actualizaciones';

const BASE: EstadoActualizaciones = {
  disponible: true, motivo: null, versionActual: '1.0.0', canal: 'estable', automaticas: true,
  fase: 'inactiva', version: null, notas: null, progreso: null, error: null, ultimaBusqueda: null
};
const con = (cambios: Partial<EstadoActualizaciones>) => ({ ...BASE, ...cambios });

describe('textos de las actualizaciones', () => {
  it('dicen en qué paso está y ofrecen el botón que corresponde', () => {
    expect(textoActualizacion(BASE)).toBe('Busca versiones nuevas sola, al rato de abrir y cada 6 horas.');
    expect(textoActualizacion(con({ automaticas: false }))).toBe('Todavía no se buscaron versiones nuevas.');
    expect(textoActualizacion(con({ fase: 'buscando' }))).toBe('Buscando una versión nueva…');
    expect(textoActualizacion(con({ fase: 'al-dia', canal: 'beta' }))).toBe('Tenés la última versión del canal beta.');
    expect(textoActualizacion(con({ fase: 'al-dia', ultimaBusqueda: Date.UTC(2026, 10, 18, 21, 40) }))).toMatch(/^Tenés la última versión\. Última búsqueda: \d{2}\/11\/2026, \d{2}:\d{2}\.$/);
    expect(textoActualizacion(con({ fase: 'disponible', version: '1.0.1' }))).toBe('Hay una versión nueva: 1.0.1.');
    expect(textoActualizacion(con({ fase: 'descargando', version: '1.0.1', progreso: 42 }))).toBe('Descargando la 1.0.1: 42 %.');
    expect(textoActualizacion(con({ fase: 'lista', version: '1.0.1' }))).toBe('La 1.0.1 está lista. Se instala al reiniciar, o sola al salir de la app.');
    expect(textoActualizacion(con({ fase: 'error', error: 'La firma de la actualización no es de MixxMatch. No se descargó.' }))).toMatch(/^La firma/);

    expect(accionActualizacion(con({ fase: 'lista' }))).toBe('instalar');
    expect(accionActualizacion(con({ fase: 'disponible' }))).toBe('descargar');
    for (const fase of ['inactiva', 'buscando', 'al-dia', 'descargando', 'error'] as const) expect(accionActualizacion(con({ fase }))).toBe('buscar');
  });

  it('las notas se muestran solo mientras hay una versión nueva en camino', () => {
    expect(conNotas(con({ fase: 'disponible', notas: 'Arreglos' }))).toBe(true);
    expect(conNotas(con({ fase: 'lista', notas: 'Arreglos' }))).toBe(true);
    expect(conNotas(con({ fase: 'error', notas: 'Arreglos' }))).toBe(false);
    expect(conNotas(con({ fase: 'disponible', notas: null }))).toBe(false);
  });

  it('la paleta lleva a Actualizaciones solo si esta copia las busca', () => {
    const estado = (actualizaciones: EstadoActualizaciones | null) => ({
      apo: { disponible: true }, perfiles: [], perfilActivo: null, encendido: true, preampDb: null, eqAutomatico: true, asignaciones: [],
      salidaActual: null, salidas: [], deteccion: 'prueba', atajo: null, atajoRegistrado: false, atajosFallidos: [],
      arranqueDisponible: false, arrancarConSistema: false, bandeja: false, miniAbierta: false, primerArranquePendiente: false, ultimoError: null,
      audio: { control: false, cambios: false, motivoCambios: null, formatoPendiente: null, ultimoError: null },
      actualizaciones
    }) as EstadoAppEscritorio;
    const ids = (e: EstadoAppEscritorio) => armarComandos({ plataforma: 'escritorio', estado: e, enDashboard: false }).map(c => c.id);
    expect(ids(estado(BASE))).toEqual(expect.arrayContaining(['config:actualizaciones', 'ajuste:actualizaciones.canal']));
    for (const sin of [null, con({ disponible: false, motivo: 'Copia portable' })]) {
      expect(ids(estado(sin)).filter(id => id.includes('actualizaciones'))).toEqual([]);
    }
    expect(armarComandos({ plataforma: 'web', estado: null, enDashboard: false }).some(c => c.id.includes('actualizaciones'))).toBe(false);
  });
});
