// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - TESTS DE LO QUE MUESTRA EL INICIO
// Chequeos de Equalizer APO, pasos pendientes, últimos perfiles y texto del preamp según el
// estado que manda la app. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { type EstadoAppEscritorio, type SalidaAudio } from '../plataforma/plataforma';
import { chequeosApo, pasosPendientes, textoPreamp, ultimosPerfiles } from './inicio';

const SIN_DATOS = { formato: null, volumen: null, silencio: null };
const AURICULARES: SalidaAudio = { id: '{a}', nombre: 'Auriculares (USB DAC)', tipo: 'auriculares', apo: true, ...SIN_DATOS };
const PARLANTES: SalidaAudio = { id: '{p}', nombre: 'Parlantes (Realtek)', tipo: 'parlantes', apo: false, ...SIN_DATOS };

// Estado de la app con todo en orden; cada test cambia lo que le interesa
function estado(cambios: Partial<EstadoAppEscritorio> = {}): EstadoAppEscritorio {
  return {
    apo: { disponible: true, ruta: 'C:\\apo', incluido: true, activo: true },
    perfiles: [{ id: 'a', nombre: 'HD 600 · Harman', actualizado: '2026-11-10T10:00:00.000Z' }],
    perfilActivo: 'a',
    encendido: true,
    preampDb: -6.2,
    eqAutomatico: true,
    asignaciones: [],
    salidaActual: AURICULARES,
    salidas: [AURICULARES, PARLANTES],
    deteccion: 'windows',
    atajo: 'Ctrl+Alt+F9',
    atajoRegistrado: true,
    atajosFallidos: [],
    arranqueDisponible: true,
    arrancarConSistema: false,
    bandeja: true,
    miniAbierta: false,
    primerArranquePendiente: false,
    ultimoError: null,
    audio: { control: true, cambios: true, motivoCambios: null, formatoPendiente: null, ultimoError: null },
    actualizaciones: null,
    ...cambios
  };
}

describe('chequeosApo', () => {
  const resumen = (e: EstadoAppEscritorio) => Object.fromEntries(chequeosApo(e).map(c => [c.id, c.ok]));

  it('con todo en orden los cuatro están bien', () => {
    expect(resumen(estado())).toEqual({ instalado: true, salida: true, incluido: true, solo: true });
  });

  it('sin Equalizer APO faltan los tres primeros y no se revisa su configuración', () => {
    expect(resumen(estado({ apo: { disponible: false, motivo: 'No encontramos Equalizer APO.' } }))).toEqual({ instalado: false, salida: false, incluido: false });
  });

  it('avisa cuando no está puesto en la salida actual y nombra la salida', () => {
    const chequeos = chequeosApo(estado({ salidaActual: PARLANTES }));
    expect(chequeos.find(c => c.id === 'salida')).toMatchObject({ ok: false });
    expect(chequeos.find(c => c.id === 'salida')!.texto).toContain('Parlantes (Realtek)');
  });

  it('lo que no se puede saber queda pendiente, no como falla', () => {
    expect(resumen(estado({ salidaActual: null }))).toMatchObject({ salida: null });
    expect(resumen(estado({ salidaActual: { ...AURICULARES, apo: null } }))).toMatchObject({ salida: null });
    expect(resumen(estado({ apo: { disponible: true, incluido: false } }))).toMatchObject({ incluido: null });
  });

  it('el ejemplo de fábrica queda pendiente hasta el primer EQ y después se da por resuelto', () => {
    const solo = (apo: EstadoAppEscritorio['apo']) => chequeosApo(estado({ apo })).find(c => c.id === 'solo')!;
    expect(solo({ disponible: true, incluido: false, ejemploDeFabrica: true, otrasLineas: [] })).toMatchObject({ ok: null });
    expect(solo({ disponible: true, incluido: false, ejemploDeFabrica: true, otrasLineas: [] }).texto).toContain('lo desactiva al aplicar el primer EQ');
    expect(solo({ disponible: true, incluido: true, ejemploDesactivado: true, otrasLineas: [] })).toMatchObject({ ok: true });
    expect(solo({ disponible: true, incluido: true, ejemploDesactivado: true, otrasLineas: [] }).texto).toContain('quedó desactivado');
  });

  it('avisa cuando otras instrucciones de Equalizer APO se suman al perfil', () => {
    const solo = (otrasLineas: string[]) => chequeosApo(estado({ apo: { disponible: true, incluido: true, otrasLineas } })).find(c => c.id === 'solo')!;
    expect(solo(['Preamp: -3 dB'])).toMatchObject({ ok: false });
    expect(solo(['Preamp: -3 dB']).texto).toContain('otra instrucción activa');
    expect(solo(['Preamp: -3 dB', 'Include: mio.txt']).texto).toContain('2 instrucciones activas más');
  });
});

describe('pasosPendientes', () => {
  const ids = (e: EstadoAppEscritorio, conSesion = true, conexion: 'conectado' | 'sin-conexion' | 'comprobando' = 'conectado') =>
    pasosPendientes(e, conSesion, conexion).map(p => p.id);

  it('con todo listo y sesión iniciada no queda nada', () => {
    expect(ids(estado())).toEqual([]);
  });

  it('una instalación nueva pide Equalizer APO, el primer EQ y, de forma opcional, la cuenta', () => {
    const nuevo = estado({ apo: { disponible: false, motivo: 'x' }, perfiles: [], perfilActivo: null, preampDb: null });
    expect(ids(nuevo, false)).toEqual(['instalar-apo', 'primer-perfil', 'cuenta']);
    expect(pasosPendientes(nuevo, false, 'conectado')[0].accion).toEqual({ texto: 'Ir a la descarga', destino: 'descargar-apo' });
  });

  it('con Equalizer APO instalado pero no en la salida actual, pide agregarla', () => {
    const pasos = pasosPendientes(estado({ salidaActual: PARLANTES }), true, 'conectado');
    expect(pasos.map(p => p.id)).toEqual(['apo-en-salida']);
    expect(pasos[0].detalle).toContain('Parlantes (Realtek)');
    // Si no se sabe (detección básica), no se pide nada
    expect(ids(estado({ salidaActual: { ...PARLANTES, apo: null } }))).toEqual([]);
  });

  it('sin conexión no propone iniciar sesión', () => {
    expect(ids(estado(), false, 'sin-conexion')).toEqual([]);
    expect(ids(estado(), false, 'comprobando')).toEqual(['cuenta']);
  });
});

describe('ultimosPerfiles', () => {
  const perfiles = [
    { id: 'a', nombre: 'A', actualizado: '2026-11-01T10:00:00.000Z' },
    { id: 'b', nombre: 'B', actualizado: '2026-11-05T10:00:00.000Z' },
    { id: 'c', nombre: 'C', actualizado: '2026-11-03T10:00:00.000Z' },
    { id: 'd', nombre: 'D', actualizado: 'fecha rota' }
  ];

  it('van del más reciente al más viejo, con el que suena primero', () => {
    expect(ultimosPerfiles(estado({ perfiles, perfilActivo: null })).map(p => p.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(ultimosPerfiles(estado({ perfiles, perfilActivo: 'a' })).map(p => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('respeta la cantidad pedida y no cambia la lista original', () => {
    const e = estado({ perfiles, perfilActivo: 'a' });
    expect(ultimosPerfiles(e, 2).map(p => p.id)).toEqual(['a', 'b']);
    expect(ultimosPerfiles(e, 0)).toEqual([]);
    expect(e.perfiles.map(p => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('textoPreamp', () => {
  it('muestra el signo, coma decimal y un decimal como mucho', () => {
    expect(textoPreamp(-6.2)).toBe('-6,2 dB');
    expect(textoPreamp(-6.27)).toBe('-6,3 dB');
    expect(textoPreamp(0)).toBe('0 dB');
    expect(textoPreamp(-0.04)).toBe('0 dB');
    expect(textoPreamp(1.5)).toBe('+1,5 dB');
    expect(textoPreamp(-12)).toBe('-12 dB');
  });
});
