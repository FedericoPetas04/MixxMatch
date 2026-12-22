// =========================================================================
// MIXXMATCH FRONTEND - TESTS: CADENA SIN CUENTA
// La cadena elegida sin sesión se guarda y se lee de este equipo, se puede guardar de a partes (los
// primeros pasos solo saben el auricular) y un guardado roto o sin permiso no rompe la app.
// =========================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardarCadenaLocal, leerCadenaLocal } from './cadenaLocal';

let datos: Map<string, string>;

beforeEach(() => {
  datos = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => { datos.set(clave, valor); }
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('cadena sin cuenta', () => {
  it('se guarda de a partes y lo que no se indica queda como estaba', () => {
    expect(leerCadenaLocal().hpId).toBeUndefined();
    guardarCadenaLocal({ hpId: 'hd600' });
    guardarCadenaLocal({ srcId: 'k7', ampId: 'atom', conFuente: true });
    expect(leerCadenaLocal()).toEqual({ hpId: 'hd600', srcId: 'k7', ampId: 'atom', conFuente: true });
    // Volver a elegir el auricular no toca el resto; sin amplificador queda sin elegir
    guardarCadenaLocal({ hpId: 'sundara', ampId: '' });
    expect(leerCadenaLocal()).toEqual({ hpId: 'sundara', srcId: 'k7', ampId: undefined, conFuente: true });
  });

  it('ignora un guardado roto o de otro tipo', () => {
    for (const roto of ['{', 'null', '"texto"', '{"hpId":7,"srcId":null,"conFuente":"si"}']) {
      datos.set('mixxmatch_cadena', roto);
      expect(leerCadenaLocal().hpId).toBeUndefined();
      expect(leerCadenaLocal().srcId).toBeUndefined();
      expect(leerCadenaLocal().conFuente ?? false).toBe(false);
    }
  });

  it('sin almacenamiento no falla', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('bloqueado'); }
    });
    expect(() => guardarCadenaLocal({ hpId: 'hd600' })).not.toThrow();
    expect(leerCadenaLocal()).toEqual({});
  });
});
