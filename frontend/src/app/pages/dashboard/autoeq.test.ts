// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE AUTOEQ
// Correr con: npm test
// =========================================================================

// Tests del AutoEQ propio, la exportación por destino y los coeficientes para la escucha. Correr con: npm test
import { describe, it, expect } from 'vitest';
import type { PEQBand } from '../../../services/peqService';
import { calcularAutoEq, curvaConEq, OPCIONES_AUTOEQ } from './autoeq';
import { coeficientesBiquad, gananciaBanda, gananciaTotal, respuestaBanda, textoExportacion, DESTINOS_EXPORTACION } from './peq';
import { GRILLA, desvioRms } from './curvas';

const plana = GRILLA.map(() => 0);
// Un auricular "de prueba": graves de menos, un pico en 3 kHz y un pico angosto en 7 kHz
const defectos: PEQBand[] = [
  { band: 1, type: 'LowShelf', frequency: 120, gain: -6, q_factor: 0.71 },
  { band: 2, type: 'Peak', frequency: 3000, gain: 5, q_factor: 2 },
  { band: 3, type: 'Peak', frequency: 7000, gain: -4, q_factor: 4 }
];
const medicion = GRILLA.map(f => gananciaTotal(defectos, f) - gananciaTotal(defectos, 1000));

describe('AutoEQ', () => {
  it('acerca la medición al target', () => {
    const bandas = calcularAutoEq(medicion, plana, { bandas: 6 });
    const antes = desvioRms(medicion, plana);
    const despues = desvioRms(curvaConEq(medicion, bandas), plana);
    expect(antes).toBeGreaterThan(2);
    expect(despues).toBeLessThan(0.6);
  });

  it('respeta los límites pedidos', () => {
    const op = { bandas: 4, gananciaMax: 3, qMin: 0.7, qMax: 2, fMin: 50, fMax: 12000 };
    const bandas = calcularAutoEq(medicion, plana, op);
    expect(bandas.length).toBeGreaterThan(0);
    expect(bandas.length).toBeLessThanOrEqual(4);
    for (const b of bandas) {
      expect(Math.abs(b.gain)).toBeLessThanOrEqual(3);
      expect(b.frequency).toBeGreaterThanOrEqual(50);
      expect(b.frequency).toBeLessThanOrEqual(12000);
      if (b.type === 'Peak') {
        expect(b.q_factor).toBeGreaterThanOrEqual(0.7);
        expect(b.q_factor).toBeLessThanOrEqual(2);
      }
    }
    // Numeradas de 1 en adelante y ordenadas por frecuencia
    expect(bandas.map(b => b.band)).toEqual(bandas.map((_, i) => i + 1));
    expect([...bandas].sort((a, b) => a.frequency - b.frequency)).toEqual(bandas);
  });

  it('no inventa filtros si la medición ya coincide con el target', () => {
    expect(calcularAutoEq(plana, plana)).toEqual([]);
  });

  it('puede usar otro auricular como target ("Probá antes de comprar")', () => {
    const otro = GRILLA.map(f => 4 * Math.exp(-((Math.log2(f / 60)) ** 2)));
    const bandas = calcularAutoEq(medicion, otro, { ...OPCIONES_AUTOEQ, bandas: 8 });
    expect(desvioRms(curvaConEq(medicion, bandas), otro)).toBeLessThan(desvioRms(medicion, otro) / 3);
  });
});

describe('PEQ: coeficientes y exportación', () => {
  it('los coeficientes normalizados reproducen la misma ganancia', () => {
    const b: PEQBand = { band: 1, type: 'Peak', frequency: 1000, gain: 6, q_factor: 1 };
    const c = coeficientesBiquad(b, 48000);
    expect(c.a[0]).toBe(1);
    expect(gananciaBanda(b, 1000)).toBeCloseTo(6, 3);
    expect(respuestaBanda(b, [1000, 100])[0]).toBeCloseTo(6, 3);
    expect(respuestaBanda(b, [100])[0]).toBeCloseTo(gananciaBanda(b, 100), 10);
  });

  it('cada destino exporta el formato que importa esa app', () => {
    expect(textoExportacion(defectos, 'poweramp')).toMatch(/^Preamp: -?\d+\.\d dB\nFilter 1: ON LSC Fc 120 Hz/);
    expect(textoExportacion(defectos, 'easyeffects')).toBe(textoExportacion(defectos, 'apo'));
    expect(textoExportacion(defectos, 'wavelet')).toMatch(/^GraphicEQ: 20 /);
    expect(Object.keys(DESTINOS_EXPORTACION)).toEqual(['apo', 'easyeffects', 'poweramp', 'wavelet']);
  });
});
