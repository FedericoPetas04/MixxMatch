// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - TESTS DE LOS PRIMEROS PASOS Y DE SUBIR UN PERFIL A LA CUENTA
// Cuándo Equalizer APO está listo, qué auriculares se muestran, qué perfil se propone y cómo se pasa
// un perfil guardado en la app a la cuenta. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { type CatalogItem } from '../services/catalogService';
import { type DSPProfileDB } from '../services/peqService';
import { type EstadoAppEscritorio } from '../plataforma/plataforma';
import { apoListo, buscarAuriculares, nombreDelPerfil, perfilOficialPreferido, propuestaPara } from './primerArranque';
import { auricularesParaElegir, bandasParaCuenta } from '../app/pages/dashboard/SubirPerfilACuenta';

const auricular = (id: string, name: string, extra: Partial<CatalogItem> = {}) => ({ id, name, brand: '', model: '', type: 'headphone', ...extra }) as CatalogItem;
const CATALOGO: CatalogItem[] = [
  auricular('1', 'Sennheiser HD 600', { officialProfiles: 2, hasMeasurement: true }),
  auricular('2', 'Sennheiser HD 25'),
  auricular('3', 'Sennheiser HD 560S', { hasMeasurement: true }),
  auricular('4', 'Sony WH-1000XM4', { officialProfiles: 1 }),
  { id: 'f1', name: 'Sennheiser HDV 820', brand: '', model: '', type: 'source' }
];

describe('primeros pasos', () => {
  it('Equalizer APO está listo si está instalado y no falta en la salida actual', () => {
    const base = { apo: { disponible: true }, salidaActual: { id: 'x', nombre: 'X', tipo: null, apo: null } } as unknown as EstadoAppEscritorio;
    expect(apoListo(base)).toBe(true);
    expect(apoListo({ ...base, salidaActual: { ...base.salidaActual!, apo: false } })).toBe(false);
    expect(apoListo({ ...base, apo: { disponible: false } })).toBe(false);
    expect(apoListo({ ...base, salidaActual: null })).toBe(true);
  });

  it('busca solo auriculares, sin tildes, con los que tienen datos de EQ primero', () => {
    expect(buscarAuriculares(CATALOGO, '')).toEqual([]);
    expect(buscarAuriculares(CATALOGO, 'sennheiser hd').map(h => h.id)).toEqual(['1', '3', '2']);
    expect(buscarAuriculares(CATALOGO, 'SONY 1000').map(h => h.id)).toEqual(['4']);
    expect(buscarAuriculares(CATALOGO, 'hdv')).toEqual([]);
  });

  it('propone el perfil oficial, si no un AutoEQ con la medición, y si no nada', () => {
    expect(CATALOGO.slice(0, 4).map(propuestaPara)).toEqual(['oficial', 'ninguna', 'autoeq', 'oficial']);
    const perfil = (id: string, author: string | null) => ({ id, author }) as DSPProfileDB;
    expect(perfilOficialPreferido([perfil('a', 'Rtings'), perfil('b', 'AutoEQ'), perfil('c', 'oratory1990')])?.id).toBe('c');
    expect(perfilOficialPreferido([perfil('a', null), perfil('b', 'autoeq')])?.id).toBe('b');
    expect(perfilOficialPreferido([])).toBeNull();
    expect(nombreDelPerfil(CATALOGO[0], { autor: 'oratory1990' })).toBe('Sennheiser HD 600 · oratory1990');
    expect(nombreDelPerfil(CATALOGO[2], { target: 'Harman over-ear 2018' })).toBe('Sennheiser HD 560S · AutoEQ hacia Harman over-ear 2018');
    expect(nombreDelPerfil(CATALOGO[0], {})).toBe('Sennheiser HD 600 · perfil oficial');
  });
});

describe('subir un perfil de la app a la cuenta', () => {
  it('lee las bandas del texto del perfil', () => {
    const bandas = bandasParaCuenta('# MixxMatch: X\r\nPreamp: -4 dB\r\nFilter 1: ON PK Fc 3000 Hz Gain -2.5 dB Q 1.4\r\nFilter 2: ON LSC Fc 105 Hz Gain 3 dB Q 0.71');
    expect(bandas).toEqual([
      { band: 1, type: 'Peak', frequency: 3000, gain: -2.5, q_factor: 1.4 },
      { band: 2, type: 'LowShelf', frequency: 105, gain: 3, q_factor: 0.71 }
    ]);
  });

  it('un GraphicEQ o un perfil sin filtros no se puede subir y se explica', () => {
    expect(() => bandasParaCuenta('GraphicEQ: 20 -1; 1000 0')).toThrow('es un GraphicEQ');
    expect(() => bandasParaCuenta('Preamp: -3 dB')).toThrow('no tiene bandas');
  });

  it('ofrece los auriculares del inventario y el de la cadena; si no hay, todos', () => {
    // Ordenados por nombre
    expect(auricularesParaElegir(CATALOGO, ['3'], '1').map(h => h.id)).toEqual(['3', '1']);
    expect(auricularesParaElegir(CATALOGO, ['f1'], '').map(h => h.id)).toEqual(['2', '3', '1', '4']);
  });
});
