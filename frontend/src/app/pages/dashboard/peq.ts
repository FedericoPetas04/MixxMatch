// =========================================================================
// MIXXMATCH FRONTEND - CÁLCULOS DEL EQ PARAMÉTRICO
// Biquads (cookbook de RBJ) para la respuesta de cada banda, preamp, conversión de faders a
// frecuencia, importación de texto de Equalizer APO y exportación por app (paramétrico o GraphicEQ).
// =========================================================================

import type { PEQBand } from '../../../services/peqService';

// Frecuencia de muestreo de referencia para los cálculos
const FS = 48000;
export const FREQ_MIN = 20;
export const FREQ_MAX = 20000;

// Coeficientes b (numerador) y a (denominador) de un biquad
export interface CoeficientesBiquad {
  // Numerador [b0, b1, b2] y denominador [a0, a1, a2], normalizados para que a0 = 1
  b: [number, number, number];
  a: [number, number, number];
}

/**
 * Coeficientes de un filtro biquad según el "Audio EQ Cookbook" de R. Bristow-Johnson.
 * Es la misma familia de filtros que usan Equalizer APO y la mayoría de los DSP.
 * La escucha en el navegador los usa tal cual (IIRFilterNode), así suena igual que en el gráfico.
 */
export function coeficientesBiquad(band: PEQBand, fs: number = FS): CoeficientesBiquad {
  const A = Math.pow(10, band.gain / 40);
  const w0 = (2 * Math.PI * band.frequency) / fs;
  const cosw0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * (band.q_factor || 0.71));

  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;

  if (band.type === 'LowShelf' || band.type === 'HighShelf') {
    const s = band.type === 'LowShelf' ? 1 : -1;
    const sqA = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) - s * (A - 1) * cosw0 + sqA);
    b1 = s * 2 * A * ((A - 1) - s * (A + 1) * cosw0);
    b2 = A * ((A + 1) - s * (A - 1) * cosw0 - sqA);
    a0 = (A + 1) + s * (A - 1) * cosw0 + sqA;
    a1 = -s * 2 * ((A - 1) + s * (A + 1) * cosw0);
    a2 = (A + 1) + s * (A - 1) * cosw0 - sqA;
  } else {
    b0 = 1 + alpha * A;
    b1 = -2 * cosw0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw0;
    a2 = 1 - alpha / A;
  }

  return { b: [b0 / a0, b1 / a0, b2 / a0], a: [1, a1 / a0, a2 / a0] };
}

// |H(e^jw)| en dB de un biquad, evaluado en la frecuencia pedida
function magnitudDb({ b: [b0, b1, b2], a: [a0, a1, a2] }: CoeficientesBiquad, freq: number): number {
  const w = (2 * Math.PI * freq) / FS;
  const cos1 = Math.cos(w), cos2 = Math.cos(2 * w), sin1 = Math.sin(w), sin2 = Math.sin(2 * w);
  const numRe = b0 + b1 * cos1 + b2 * cos2, numIm = -(b1 * sin1 + b2 * sin2);
  const denRe = a0 + a1 * cos1 + a2 * cos2, denIm = -(a1 * sin1 + a2 * sin2);
  return 10 * Math.log10((numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm));
}

// Ganancia (dB) de un filtro biquad en una frecuencia
export function gananciaBanda(band: PEQBand, freq: number): number {
  return magnitudDb(coeficientesBiquad(band), freq);
}

// Respuesta (dB) de una banda en muchas frecuencias: los coeficientes se calculan una sola vez
export function respuestaBanda(band: PEQBand, freqs: number[]): number[] {
  const c = coeficientesBiquad(band);
  return freqs.map(f => magnitudDb(c, f));
}

// Ganancia de todas las bandas juntas en una frecuencia (dB)
export function gananciaTotal(bandas: PEQBand[], freq: number): number {
  return bandas.reduce((acc, b) => acc + gananciaBanda(b, freq), 0);
}

// Frecuencias en escala logarítmica de 20 Hz a 20 kHz (incluye ambos extremos)
export function frecuenciasLog(puntos: number): number[] {
  return Array.from({ length: puntos }, (_, i) => FREQ_MIN * Math.pow(FREQ_MAX / FREQ_MIN, i / (puntos - 1)));
}

// Preamp negativo necesario para que el pico de la curva no supere 0 dB (evita clipping)
export function calcularPreamp(bandas: PEQBand[]): number {
  const pico = Math.max(0, ...frecuenciasLog(200).map(f => gananciaTotal(bandas, f)));
  return 0 - Math.ceil(pico * 10) / 10;
}

const TIPO_APO: Record<PEQBand['type'], string> = { Peak: 'PK', LowShelf: 'LSC', HighShelf: 'HSC' };

// Formato de texto de Equalizer APO / Peace
export function exportarEqualizerAPO(bandas: PEQBand[]): string {
  const preamp = calcularPreamp(bandas);
  return [
    `Preamp: ${preamp.toFixed(1)} dB`,
    ...bandas.map(b => `Filter ${b.band}: ON ${TIPO_APO[b.type]} Fc ${b.frequency} Hz Gain ${b.gain} dB Q ${b.q_factor}`)
  ].join('\n');
}

// Conversión entre la posición lineal de un slider (0-1000) y una frecuencia logarítmica
export const SLIDER_MAX = 1000;
// Posición del fader (0 a SLIDER_MAX) → frecuencia en escala logarítmica
export const sliderAFrecuencia = (pos: number) =>
  Math.round(FREQ_MIN * Math.pow(FREQ_MAX / FREQ_MIN, pos / SLIDER_MAX));
// Frecuencia → posición del fader
export const frecuenciaASlider = (freq: number) =>
  Math.round((Math.log(freq / FREQ_MIN) / Math.log(FREQ_MAX / FREQ_MIN)) * SLIDER_MAX);

// -------------------------------------------------------------------------
// Importación y exportación en otros formatos
// -------------------------------------------------------------------------

const TIPO_DESDE_APO: Record<string, PEQBand['type']> = {
  PK: 'Peak', PEQ: 'Peak', LS: 'LowShelf', LSC: 'LowShelf', LSQ: 'LowShelf', HS: 'HighShelf', HSC: 'HighShelf', HSQ: 'HighShelf'
};
// Mismos límites que valida el backend (backend/utils/validaciones.js)
export const MAX_BANDAS = 20;

// ¿La banda está dentro de lo que acepta MixxMatch? (frecuencia audible, ±24 dB y Q entre 0 y 20)
export function bandaValida(banda: Pick<PEQBand, 'frequency' | 'gain' | 'q_factor'>): boolean {
  return Number.isFinite(banda.frequency) && banda.frequency >= FREQ_MIN && banda.frequency <= FREQ_MAX
    && Number.isFinite(banda.gain) && Math.abs(banda.gain) <= 24
    && Number.isFinite(banda.q_factor) && banda.q_factor > 0 && banda.q_factor <= 20;
}

// Bandas leídas de un texto importado, con preamp y avisos
export interface ResultadoImportacion {
  bandas: PEQBand[];
  preampDb: number | null;
  descartadas: number;
}

/**
 * Lee el texto de Equalizer APO / Peace, que es también el que exportan AutoEQ, autoeq.app y squig.link:
 *   Preamp: -6.2 dB
 *   Filter 1: ON PK Fc 105 Hz Gain 5.5 dB Q 0.70
 *   Filter 2: ON LSC Fc 105 Hz Gain 3.0 dB Q 0.71
 * Los filtros que MixxMatch no soporta (pasa altos, pasa bajos…) o fuera de rango se descartan y se cuentan.
 */
export function importarTextoEq(texto: string): ResultadoImportacion {
  const bandas: PEQBand[] = [];
  let descartadas = 0;
  let preampDb: number | null = null;

  for (const linea of texto.split(/\r?\n/)) {
    const pre = linea.match(/^\s*Preamp\s*:\s*(-?[\d.]+)\s*dB/i);
    if (pre) { preampDb = Number(pre[1]); continue; }

    if (!/^\s*Filter/i.test(linea)) continue;
    if (/:\s*OFF\b/i.test(linea)) continue;
    const m = linea.match(/:\s*ON\s+([A-Z]+)\b(?:\s+\d+(?:\.\d+)?\s*dB)?\s+Fc\s+([\d.]+)\s*Hz(?:\s+Gain\s+(-?[\d.]+)\s*dB)?(?:\s+Q\s+([\d.]+))?/i);
    const tipo = m ? TIPO_DESDE_APO[m[1].toUpperCase()] : undefined;
    if (!m || !tipo || m[3] === undefined) { descartadas++; continue; }

    const banda: PEQBand = {
      band: bandas.length + 1,
      type: tipo,
      frequency: Math.round(Number(m[2]) * 10) / 10,
      gain: Math.round(Number(m[3]) * 100) / 100,
      q_factor: m[4] ? Number(m[4]) : 0.71
    };
    if (!bandaValida(banda) || bandas.length >= MAX_BANDAS) { descartadas++; continue; }
    bandas.push(banda);
  }

  return { bandas, preampDb, descartadas };
}

// -------------------------------------------------------------------------
// Destinos de exportación
// Poweramp y EasyEffects importan el mismo texto paramétrico que publica AutoEQ (formato de Equalizer APO);
// Wavelet importa el GraphicEQ. Cada destino dice qué archivo genera y cómo cargarlo.
// -------------------------------------------------------------------------
export type DestinoExportacion = 'apo' | 'easyeffects' | 'poweramp' | 'wavelet';

export const DESTINOS_EXPORTACION: Record<DestinoExportacion, {
  label: string;
  formato: 'parametrico' | 'graphiceq';
  sufijo: string;
  instrucciones: string;
}> = {
  apo: {
    label: 'Equalizer APO / Peace',
    formato: 'parametrico',
    sufijo: ' ParametricEQ',
    instrucciones: 'Paramétrico con preamp para evitar clipping. En Equalizer APO, agregalo con "Include" en config.txt o pegalo en Peace. También lo leen squig.link y la mayoría de los ecualizadores.'
  },
  easyeffects: {
    label: 'EasyEffects (Linux)',
    formato: 'parametrico',
    sufijo: ' ParametricEQ',
    instrucciones: 'En el Ecualizador de EasyEffects, usá la opción de importar un preset APO y elegí el archivo descargado. El preamp va como ganancia de entrada.'
  },
  poweramp: {
    label: 'Poweramp (Android)',
    formato: 'parametrico',
    sufijo: ' ParametricEQ',
    instrucciones: 'Poweramp y Poweramp Equalizer importan el texto paramétrico de AutoEQ: abrí el archivo .txt con Poweramp desde el administrador de archivos, con el ecualizador en modo paramétrico.'
  },
  wavelet: {
    label: 'Wavelet / GraphicEQ',
    formato: 'graphiceq',
    sufijo: ' GraphicEQ',
    instrucciones: 'Curva de 127 puntos que ya incluye el preamp. Importala en Wavelet (Android) o en el GraphicEQ de Equalizer APO.'
  }
};

// Texto del EQ en el formato de la app de destino
export function textoExportacion(bandas: PEQBand[], destino: DestinoExportacion): string {
  return DESTINOS_EXPORTACION[destino].formato === 'graphiceq' ? exportarGraphicEq(bandas) : exportarEqualizerAPO(bandas);
}

/**
 * Formato GraphicEQ de Equalizer APO, que importan Wavelet (Android) y otras apps:
 *   GraphicEQ: 20 -6.1; 21 -6.0; ...
 * La curva incluye el preamp, así ningún punto supera 0 dB.
 */
export function exportarGraphicEq(bandas: PEQBand[], puntos = 127): string {
  const freqs = [...new Set(frecuenciasLog(puntos).map(f => Math.round(f)))];
  const ganancias = freqs.map(f => gananciaTotal(bandas, f));
  const pico = Math.max(0, ...ganancias);
  // Redondeo a una décima sin "-0.0"
  const valor = (g: number) => { const v = Math.round((g - pico) * 10) / 10; return (v === 0 ? 0 : v).toFixed(1); };
  return 'GraphicEQ: ' + freqs.map((f, i) => `${f} ${valor(ganancias[i])}`).join('; ');
}
