// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE CÁLCULOS
// Sinergia (con amplificador), PEQ, exportación, curvas y registro de plataformas. Correr con: npm test
// =========================================================================

// Tests de los cálculos del frontend (sinergia, PEQ y curvas). Correr con: npm test
import { describe, it, expect } from 'vitest';
import type { CatalogItem } from '../../../services/catalogService';
import { calcularSinergia, estimarHiss, mensajeDacIntegrado, resumirSinergia, sensibilidadDbV } from './sinergia';
import { gananciaTotal, calcularPreamp, exportarEqualizerAPO, exportarGraphicEq, importarTextoEq } from './peq';
import { GRILLA, suavizar, ajustarTarget, desvioRms, SIN_AJUSTES } from './curvas';
import { funcionDisponible } from '../../../plataforma/funciones';

const auricular = (datos: Partial<CatalogItem> = {}): CatalogItem => ({
  id: 'hp', name: 'Auricular de prueba', brand: 'Marca', model: 'Modelo', type: 'headphone',
  impedance: 32, sensitivity: 100, ...datos
});
const fuente = (datos: Partial<CatalogItem> = {}): CatalogItem => ({
  id: 'src', name: 'Fuente de prueba', brand: 'Marca', model: 'Fuente', type: 'source',
  powerOutput: { '32': 100, '300': 10 }, outputImpedance: 1, ...datos
});

describe('sinergia', () => {
  it('calcula la potencia necesaria para 110 dB SPL', () => {
    // 100 dB/mW → 10 mW para 110 dB SPL; la fuente da 100 mW → 1000 %, tope 200 %
    const r = calcularSinergia(auricular(), fuente());
    expect(r.reqMw).toBeCloseTo(10);
    expect(r.pct).toBe(200);
    expect(r.nivel).toBe('sobrada');
    expect(r.margenDb).toBeCloseTo(10);
  });

  it('el preamp negativo del EQ pide más potencia', () => {
    const sinEq = calcularSinergia(auricular(), fuente());
    const conEq = calcularSinergia(auricular(), fuente(), { preampDb: -6 });
    expect(conEq.reqMw / sinEq.reqMw).toBeCloseTo(Math.pow(10, 0.6));
  });

  it('el volumen objetivo cambia el resultado', () => {
    const r = calcularSinergia(auricular({ sensitivity: 90 }), fuente({ powerOutput: { '32': 50 } }), { splObjetivo: 110 });
    expect(r.nivel).toBe('insuficiente');
    const tranquilo = calcularSinergia(auricular({ sensitivity: 90 }), fuente({ powerOutput: { '32': 50 } }), { splObjetivo: 100 });
    expect(tranquilo.nivel).not.toBe('insuficiente');
  });

  it('avisa la impedancia de salida alta (regla 8:1)', () => {
    const r = calcularSinergia(auricular({ impedance: 16 }), fuente({ outputImpedance: 10, powerOutput: { '16': 100 } }));
    expect(r.impedanciaSalidaAlta).toBe(true);
    expect(r.relacionImpedancia).toBeCloseTo(1.6);
  });

  it('limita la potencia por la tensión máxima', () => {
    const src = fuente({ powerOutput: { '32': 1000, '300': 1000 }, rawSource: { max_output_vrms: 2 } as CatalogItem['rawSource'] });
    const r = calcularSinergia(auricular({ impedance: 300 }), src);
    // 2 Vrms sobre 300 Ω = 13,3 mW
    expect(r.limitadoPorTension).toBe(true);
    expect(r.maxMw).toBeCloseTo(13.33, 1);
  });

  it('estima el ruido de fondo (hiss)', () => {
    // IEM de 120 dB/V con 5 µV de ruido → ~14 dB SPL, audible
    const iem = auricular({ impedance: 16, rawHeadphone: { sensitivity_db_v: 120 } as CatalogItem['rawHeadphone'] });
    const { hissDb, nivelHiss } = estimarHiss(iem, fuente({ rawSource: { output_noise_uv: 5 } as CatalogItem['rawSource'] }));
    expect(hissDb).toBeCloseTo(14, 0);
    expect(nivelHiss).toBe('audible');
    expect(sensibilidadDbV(auricular({ impedance: 1000, sensitivity: 100 }))).toBeCloseTo(100);
  });

  it('no calcula con electrostáticos ni sin sensibilidad', () => {
    expect(calcularSinergia(auricular({ needsEnergizer: true }), fuente()).motivo).toBe('energizador');
    expect(calcularSinergia(auricular({ sensitivity: null }), fuente()).motivo).toBe('sin_sensibilidad');
    expect(resumirSinergia(calcularSinergia(auricular({ needsEnergizer: true }), fuente())).nivel).toBe('ok');
  });

  it('el resumen de la cadena cuenta el EQ activo y lo dice', () => {
    // 91,8 dB/mW a 300 Ω con 140 mW: alcanza para 110 dB, y deja de alcanzar con un EQ que baja 9 dB
    const hp = auricular({ impedance: 300, sensitivity: 91.8 });
    const dac = fuente({ powerOutput: { '32': 1220, '300': 140 } });
    const sinEq = resumirSinergia(calcularSinergia(hp, dac));
    expect(sinEq.nivel).toBe('good');
    expect(sinEq.mensaje).not.toMatch(/EQ activo/);
    const suave = resumirSinergia(calcularSinergia(hp, dac, { preampDb: -3 }));
    expect(suave.nivel).toBe('good');
    expect(suave.mensaje).toMatch(/Potencia suficiente.*preamp de tu EQ activo \(-3\.0 dB\)/);
    const fuerte = resumirSinergia(calcularSinergia(hp, dac, { preampDb: -9 }));
    expect(fuerte.nivel).toBe('warning');
    expect(fuerte.mensaje).toMatch(/Cuello de botella.*preamp de tu EQ activo \(-9\.0 dB\)/);
  });

  it('un auricular con DAC integrado no necesita fuente: no se calcula potencia y el resumen lo explica', () => {
    const usb = auricular({ dacIntegrado: true });
    const sinFuente = calcularSinergia(usb, null);
    expect(sinFuente.motivo).toBe('dac_integrado');
    expect(sinFuente.pct).toBe(0);
    // Con una fuente elegida en la cadena tampoco se calcula, y se avisa que no se usa
    const conFuente = resumirSinergia(calcularSinergia(usb, fuente()));
    expect(conFuente.nivel).toBe('good');
    expect(conFuente.mensaje).toBe(mensajeDacIntegrado(true));
    expect(conFuente.mensaje).toMatch(/la fuente de la cadena no se usa/);
    expect(mensajeDacIntegrado(false)).toMatch(/sin fuente aparte/);
    // Un auricular común sin fuente no tiene con qué calcular
    expect(calcularSinergia(auricular(), null).motivo).toBe('sin_potencia');
  });

  it('un auricular con DAC integrado usado por cable con una fuente se calcula como uno común', () => {
    const conCable = calcularSinergia(auricular({ dacIntegrado: true }), fuente(), { porCable: true });
    const comun = calcularSinergia(auricular(), fuente());
    expect(conCable.motivo).toBeUndefined();
    expect(conCable.pct).toBe(comun.pct);
    expect(conCable.nivel).toBe(comun.nivel);
  });
});

describe('PEQ', () => {
  const bandas = [
    { band: 1, type: 'Peak' as const, frequency: 1000, gain: 6, q_factor: 1 },
    { band: 2, type: 'LowShelf' as const, frequency: 105, gain: -3, q_factor: 0.71 }
  ];

  it('la ganancia de un peak es la suya en su frecuencia central', () => {
    expect(gananciaTotal([bandas[0]], 1000)).toBeCloseTo(6, 1);
    expect(gananciaTotal([bandas[0]], 20)).toBeCloseTo(0, 1);
  });

  it('el preamp evita que el pico pase de 0 dB', () => {
    expect(calcularPreamp(bandas)).toBeLessThanOrEqual(-5.9);
    expect(calcularPreamp([{ ...bandas[0], gain: -4 }])).toBe(0);
  });

  it('exporta e importa el formato de Equalizer APO sin perder bandas', () => {
    const texto = exportarEqualizerAPO(bandas);
    expect(texto).toMatch(/^Preamp: -\d+\.\d dB/);
    const { bandas: leidas, descartadas, preampDb } = importarTextoEq(texto);
    expect(descartadas).toBe(0);
    expect(preampDb).not.toBeNull();
    expect(leidas).toEqual(bandas);
  });

  it('importa variantes de AutoEQ/squig.link y descarta lo no soportado', () => {
    const texto = [
      'Preamp: -6.4 dB',
      'Filter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70',
      'Filter 2: ON PK Fc 2000 Hz Gain -2.1 dB Q 1.41',
      'Filter 3: ON HSC 12 dB Fc 10000 Hz Gain -3 dB',
      'Filter 4: ON LP Fc 18000 Hz',
      'Filter 5: OFF PK Fc 500 Hz Gain 1 dB Q 1'
    ].join('\n');
    const r = importarTextoEq(texto);
    expect(r.bandas.map(b => b.type)).toEqual(['LowShelf', 'Peak', 'HighShelf']);
    expect(r.bandas[2].q_factor).toBe(0.71);
    expect(r.descartadas).toBe(1);
    expect(r.preampDb).toBe(-6.4);
  });

  it('el GraphicEQ no supera 0 dB', () => {
    const texto = exportarGraphicEq(bandas);
    expect(texto.startsWith('GraphicEQ: 20 ')).toBe(true);
    const ganancias = texto.replace('GraphicEQ: ', '').split('; ').map(p => Number(p.split(' ')[1]));
    expect(Math.max(...ganancias)).toBeLessThanOrEqual(0);
    expect(ganancias.length).toBeGreaterThan(100);
  });
});

describe('curvas', () => {
  const plana = GRILLA.map(() => 0);

  it('el suavizado de una curva plana la deja plana', () => {
    expect(suavizar(plana, 3)).toEqual(plana);
    expect(suavizar([0, 10, 0, 10, 0], 0)).toEqual([0, 10, 0, 10, 0]);
  });

  it('la inclinación es de N dB por octava alrededor de 1 kHz', () => {
    const inclinada = ajustarTarget(plana, { ...SIN_AJUSTES, inclinacion: -1 });
    const i2k = GRILLA.findIndex(f => f >= 2000);
    expect(inclinada[i2k]).toBeCloseTo(-Math.log2(GRILLA[i2k] / 1000), 5);
    expect(ajustarTarget(plana, SIN_AJUSTES)).toBe(plana);
  });

  it('el desvío RMS ignora un corrimiento constante', () => {
    expect(desvioRms(GRILLA.map(() => 5), plana)).toBeCloseTo(0);
    expect(desvioRms(GRILLA.map((_, i) => (i % 2 ? 1 : -1)), plana)).toBeGreaterThan(0.9);
  });
});

describe('plataforma', () => {
  it('hoy todas las funciones de la web siguen disponibles en la web', () => {
    expect(funcionDisponible('panelDac', 'web')).toBe(true);
    expect(funcionDisponible('catalogo', 'escritorio')).toBe(true);
    expect(funcionDisponible('aplicarEqSistema', 'web')).toBe(false);
    expect(funcionDisponible('aplicarEqSistema', 'escritorio')).toBe(true);
  });

  it('el EQ automático, la bandeja y el atajo son solo de la app de escritorio', () => {
    for (const id of ['eqAutomatico', 'bandeja', 'atajoComparar'] as const) {
      expect(funcionDisponible(id, 'web')).toBe(false);
      expect(funcionDisponible(id, 'escritorio')).toBe(true);
    }
  });
});

describe('sinergia con amplificador separado', () => {
  it('la potencia, la impedancia y el ruido salen del amplificador, no del DAC', () => {
    const hp = auricular({ impedance: 300, sensitivity: 95 });
    const dacDebil = fuente({ powerOutput: { '32': 30, '300': 3 }, outputImpedance: 10 });
    const amp = fuente({ id: 'amp', powerOutput: { '32': 1000, '300': 200 }, outputImpedance: 0.5 });
    const soloDac = calcularSinergia(hp, dacDebil);
    const conAmp = calcularSinergia(hp, dacDebil, { amplificador: amp });
    expect(soloDac.etapa).toBe('fuente');
    expect(soloDac.nivel).toBe('insuficiente');
    expect(conAmp.etapa).toBe('amplificador');
    expect(conAmp.maxMw).toBeCloseTo(200);
    expect(conAmp.relacionImpedancia).toBeCloseTo(600);
    expect(resumirSinergia(calcularSinergia(hp, amp, { amplificador: dacDebil })).mensaje).toMatch(/el amplificador no llega/);
  });
});
