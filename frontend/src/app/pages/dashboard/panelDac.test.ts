// =========================================================================
// MIXXMATCH FRONTEND - TESTS DEL PANEL DAC (WEB)
// Lo que el Panel DAC lee del navegador, con un navegador de mentira: frecuencia, latencia,
// canales y salidas (sin las entradas virtuales de Chromium ni nombres vacíos), y qué pasa cuando
// el navegador no da algo. También los textos de frecuencias y formatos. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { latenciaDe, leerAudioDelNavegador, nombresDeSalidas, textoLatencia, type EntornoDeAudio } from './panelDac';
import { textoFormato, textoFrecuencia } from '../../../plataforma/salidas';

// Navegador de mentira; anota si el contexto de audio se cerró
function entorno({ contexto = true, dispositivos = [] as { kind: string; deviceId: string; label: string }[], falla = false } = {}) {
  const registro = { cerrado: false };
  const e: EntornoDeAudio = {
    crearContexto: () => contexto
      ? { sampleRate: 44100, baseLatency: 0.01, outputLatency: 0.0007, destination: { maxChannelCount: 2 }, close: async () => { registro.cerrado = true; } }
      : null,
    listar: () => (falla ? Promise.reject(new Error('sin permiso')) : Promise.resolve(dispositivos))
  };
  return { e, registro };
}

describe('leerAudioDelNavegador', () => {
  it('lee frecuencia, latencia y canales, y cierra el contexto de audio', async () => {
    const { e, registro } = entorno({
      dispositivos: [
        { kind: 'audiooutput', deviceId: 'default', label: 'Predeterminado - Auriculares (USB)' },
        { kind: 'audiooutput', deviceId: 'communications', label: 'Comunicaciones - Altavoces' },
        { kind: 'audiooutput', deviceId: 'a', label: 'Auriculares (USB)' },
        { kind: 'audiooutput', deviceId: 'b', label: ' Altavoces ' },
        { kind: 'audioinput', deviceId: 'c', label: 'Micrófono' }
      ]
    });
    expect(await leerAudioDelNavegador(e)).toEqual({ frecuenciaHz: 44100, latenciaMs: 10.7, canales: 2, salidas: ['Auriculares (USB)', 'Altavoces'] });
    expect(registro.cerrado).toBe(true);
  });

  it('sin nombres (falta el permiso) o sin Web Audio, lo dice en null', async () => {
    const sinNombres = entorno({ dispositivos: [{ kind: 'audiooutput', deviceId: '', label: '' }] });
    expect((await leerAudioDelNavegador(sinNombres.e)).salidas).toBeNull();
    expect(await leerAudioDelNavegador(entorno({ contexto: false, falla: true }).e)).toEqual({ frecuenciaHz: null, latenciaMs: null, canales: null, salidas: null });
  });
});

describe('textos', () => {
  it('latencia en milisegundos con un decimal', () => {
    expect(latenciaDe(0.01, 0.0007)).toBe(10.7);
    expect(latenciaDe(undefined, undefined)).toBeNull();
    expect(latenciaDe(0, NaN)).toBeNull();
    expect(textoLatencia(10.7)).toBe('10,7 ms');
  });

  it('frecuencias y formatos como los lee un músico', () => {
    expect(textoFrecuencia(44100)).toBe('44,1 kHz');
    expect(textoFrecuencia(48000)).toBe('48 kHz');
    expect(textoFrecuencia(352800)).toBe('352,8 kHz');
    expect(textoFormato({ hz: 96000, bits: 24 })).toBe('24 bits · 96 kHz');
    expect(textoFormato({ hz: 48000, bits: 32, canales: 2, flotante: true })).toBe('32 bits (coma flotante) · 48 kHz');
  });

  it('las salidas sin repetir y sin las virtuales', () => {
    expect(nombresDeSalidas([
      { kind: 'audiooutput', deviceId: 'a', label: 'DAC' },
      { kind: 'audiooutput', deviceId: 'b', label: 'DAC' }
    ])).toEqual(['DAC']);
    expect(nombresDeSalidas([])).toBeNull();
  });
});
