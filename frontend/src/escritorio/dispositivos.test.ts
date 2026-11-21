// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - TESTS DE LO QUE MUESTRA DISPOSITIVOS
// Orden de las salidas, perfil de cada una, cuándo no se puede cambiar la salida predeterminada o
// el formato (y por qué), claves de los formatos y la cuenta regresiva. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { type EstadoAppEscritorio, type EstadoAudio, type SalidaAudio } from '../plataforma/plataforma';
import {
  claveFormato, formatoDeClave, incluyeActual, motivoSinFormato, motivoSinPredeterminar, ordenarSalidas, perfilDeLaSalida, segundosRestantes
} from './dispositivos';

const DAC: SalidaAudio = { id: '{dac}', nombre: 'DAC USB', tipo: 'auriculares', apo: true, formato: { hz: 48000, bits: 24, canales: 2, flotante: false }, volumen: 40, silencio: false };
const TELE: SalidaAudio = { id: '{tele}', nombre: 'Tele (HDMI)', tipo: 'hdmi', apo: false, formato: { hz: 48000, bits: 32, canales: 2, flotante: true }, volumen: 50, silencio: false };
const ALTAVOCES: SalidaAudio = { id: '{alt}', nombre: 'Altavoces', tipo: 'parlantes', apo: false, formato: null, volumen: null, silencio: null };
const AUDIO: EstadoAudio = { control: true, cambios: true, motivoCambios: null, formatoPendiente: null, ultimoError: null };

// Estado con tres salidas y el DAC como predeterminada; cada test cambia lo que le interesa
function estado(cambios: Partial<EstadoAppEscritorio> = {}, audio: Partial<EstadoAudio> = {}): EstadoAppEscritorio {
  return {
    apo: { disponible: true, incluido: true, activo: true },
    perfiles: [{ id: 'a', nombre: 'HD 600 · Harman', actualizado: '' }],
    perfilActivo: 'a', encendido: true, preampDb: -6, eqAutomatico: true,
    asignaciones: [{ salidaId: DAC.id, nombre: DAC.nombre, perfilId: 'a' }, { salidaId: TELE.id, nombre: TELE.nombre, perfilId: 'borrado' }],
    salidaActual: DAC, salidas: [TELE, ALTAVOCES, DAC], deteccion: 'windows', atajo: null, atajoRegistrado: false, atajosFallidos: [],
    arranqueDisponible: true, arrancarConSistema: false, bandeja: true, miniAbierta: false, primerArranquePendiente: false, ultimoError: null,
    audio: { ...AUDIO, ...audio },
    actualizaciones: null,
    ...cambios
  };
}

describe('ordenarSalidas y perfilDeLaSalida', () => {
  it('la predeterminada va primero y el resto por nombre', () => {
    expect(ordenarSalidas(estado().salidas, DAC.id).map(s => s.nombre)).toEqual(['DAC USB', 'Altavoces', 'Tele (HDMI)']);
    expect(ordenarSalidas(estado().salidas, null).map(s => s.nombre)).toEqual(['Altavoces', 'DAC USB', 'Tele (HDMI)']);
  });

  it('el perfil asociado a cada salida, si sigue guardado', () => {
    expect(perfilDeLaSalida(estado(), DAC)).toBe('HD 600 · Harman');
    expect(perfilDeLaSalida(estado(), TELE)).toBeNull();
    expect(perfilDeLaSalida(estado(), ALTAVOCES)).toBeNull();
  });
});

describe('qué se puede cambiar', () => {
  it('con todo disponible, la salida predeterminada y el formato del DAC', () => {
    expect(motivoSinPredeterminar(estado())).toBeNull();
    expect(motivoSinFormato(estado(), DAC)).toBeNull();
  });

  it('sin el ayudante o sin la función de Windows, explica por qué', () => {
    expect(motivoSinPredeterminar(estado({}, { control: false }))).toMatch(/ayudante de audio/);
    expect(motivoSinPredeterminar(estado({}, { cambios: false, motivoCambios: 'Esta versión de Windows no la tiene' }))).toBe('Esta versión de Windows no la tiene');
    expect(motivoSinPredeterminar(estado({}, { cambios: false }))).toMatch(/no deja cambiar/);
    expect(motivoSinPredeterminar(estado({}, { cambios: null }))).toMatch(/comprobando/);
    expect(motivoSinFormato(estado({}, { cambios: false, motivoCambios: 'No' }), DAC)).toBe('No');
  });

  it('el formato: no con otro cambio pendiente, sin dato o en coma flotante', () => {
    const pendiente = { salidaId: DAC.id, nombre: DAC.nombre, anterior: { hz: 48000, bits: 24 }, nuevo: { hz: 44100, bits: 16 }, vence: 0 };
    expect(motivoSinFormato(estado({}, { formatoPendiente: pendiente }), DAC)).toMatch(/Primero confirmá/);
    expect(motivoSinFormato(estado(), ALTAVOCES)).toMatch(/no informa el formato/);
    expect(motivoSinFormato(estado(), TELE)).toMatch(/coma flotante/);
  });
});

describe('formatos', () => {
  it('la clave va y vuelve; una clave rara no sirve', () => {
    expect(claveFormato({ hz: 44100, bits: 16 })).toBe('44100:16');
    expect(formatoDeClave('96000:24')).toEqual({ hz: 96000, bits: 24 });
    expect(formatoDeClave('')).toBeNull();
    expect(formatoDeClave('96000:24:1')).toBeNull();
  });

  it('sabe si la lista trae el formato actual', () => {
    expect(incluyeActual([{ hz: 48000, bits: 24 }], DAC)).toBe(true);
    expect(incluyeActual([{ hz: 48000, bits: 16 }], DAC)).toBe(false);
    expect(incluyeActual([{ hz: 48000, bits: 16 }], ALTAVOCES)).toBe(false);
  });

  it('la cuenta regresiva redondea para arriba y no baja de cero', () => {
    expect(segundosRestantes(11000, 1000)).toBe(10);
    expect(segundosRestantes(11000, 1500)).toBe(10);
    expect(segundosRestantes(11000, 10999)).toBe(1);
    expect(segundosRestantes(11000, 20000)).toBe(0);
  });
});
