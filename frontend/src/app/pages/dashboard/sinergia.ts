// =========================================================================
// MIXXMATCH FRONTEND - CÁLCULO DE SINERGIA
// Funciones puras que evalúan una cadena fuente (+ amplificador) → auricular: volumen máximo
// alcanzable, margen, relación de impedancias, ruido audible y un resumen en una frase.
// Un auricular con DAC integrado (USB o inalámbrico) trae su propio amplificador: no hay cadena
// que evaluar y suena sin fuente aparte, salvo que se use por cable con una fuente (porCable).
// =========================================================================

import { potenciaEnCarga, SENSIBILIDAD_DUDOSA, type CatalogItem } from '../../../services/catalogService';

export const SPL_OBJETIVO_DB = 110;
export const SPL_OBJETIVOS = [85, 100, 110, 115] as const;

// Regla práctica: la impedancia del auricular debería ser al menos 8 veces la impedancia de salida de la fuente.
// Por debajo, la respuesta en frecuencia cambia (sobre todo en IEMs multi-driver) y el control de graves empeora.
export const RELACION_IMPEDANCIA_MINIMA = 8;

// Ruido de fondo (hiss) en dB SPL: por debajo de 0 es inaudible; desde ~10 se suele oír en una pieza silenciosa
export const HISS_LEVE_DB = 0;
export const HISS_AUDIBLE_DB = 10;

// Con más de 25 dB de margen (más de 300 veces la potencia necesaria), el volumen útil queda en el primer tramo
// de la perilla, donde los potenciómetros analógicos desbalancean los canales
export const MARGEN_VOLUMEN_INCOMODO_DB = 25;

// Opciones del cálculo (SPL objetivo, amplificador, carga…)
export interface OpcionesSinergia {
  // Volumen máximo que se quiere alcanzar (por defecto 110 dB SPL)
  splObjetivo?: number;
  // Preamp del EQ activo (negativo). Un preamp de -6 dB pide 4 veces más potencia para el mismo volumen
  preampDb?: number;
  // Amplificador separado entre el DAC y el auricular: la potencia, la impedancia de salida
  // y el ruido salen del último eslabón (el amplificador), no del DAC
  amplificador?: CatalogItem | null;
  // Un auricular con DAC integrado usado por cable con una fuente aparte: se calcula como uno común
  porCable?: boolean;
}

// Todo lo que devuelve el cálculo
export interface ResultadoSinergia {
  pct: number;
  reqMw: number;
  maxMw: number | null;
  nivel: 'sin_datos' | 'insuficiente' | 'aceptable' | 'ideal' | 'sobrada';
  // Por qué no se pudo calcular (solo cuando nivel === 'sin_datos')
  motivo?: 'energizador' | 'sin_sensibilidad' | 'sin_potencia' | 'dac_integrado';
  // La sensibilidad del fabricante es ambigua (sin unidad declarada o sin documento): el resultado puede variar ±10-15 dB
  sensibilidadDudosa?: boolean;
  // Z del auricular / Z de salida de la fuente (null si la fuente no publica su impedancia de salida)
  relacionImpedancia?: number | null;
  impedanciaSalidaAlta?: boolean;
  // Margen real en dB entre la potencia disponible y la necesaria (sin el tope del 200 %)
  margenDb?: number | null;
  volumenIncomodo?: boolean;
  // La potencia se recortó por la tensión máxima de la fuente (P = V² / Z)
  limitadoPorTension?: boolean;
  // Ruido de fondo estimado en dB SPL (null si la fuente no publica su ruido)
  hissDb?: number | null;
  nivelHiss?: 'inaudible' | 'leve' | 'audible' | null;
  hissAudible?: boolean;
  splObjetivo: number;
  preampDb: number;
  // Qué equipo alimenta al auricular
  etapa: 'fuente' | 'amplificador';
}

const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Diagnóstico de un auricular con DAC y amplificador propios (con o sin una fuente elegida en la cadena)
export function mensajeDacIntegrado(conFuente: boolean): string {
  return conFuente
    ? 'Tiene su propio DAC y amplificador: suena conectado directo a la PC o al teléfono, así que la fuente de la cadena no se usa con este auricular.'
    : 'Tiene su propio DAC y amplificador: suena conectado directo a la PC o al teléfono, sin fuente aparte.';
}

// Relación entre la impedancia del auricular y la de salida de la fuente
function evaluarImpedancia(hp: CatalogItem, src: CatalogItem) {
  const zOut = src.outputImpedance;
  if (zOut === null || zOut === undefined || !hp.impedance) return { relacionImpedancia: null, impedanciaSalidaAlta: false };
  if (zOut === 0) return { relacionImpedancia: Infinity, impedanciaSalidaAlta: false };
  const relacion = hp.impedance / zOut;
  return { relacionImpedancia: relacion, impedanciaSalidaAlta: relacion < RELACION_IMPEDANCIA_MINIMA };
}

// Sensibilidad en dB SPL/V: la publicada o la convertida desde dB/mW con la impedancia
export function sensibilidadDbV(hp: CatalogItem): number | null {
  const publicada = numero(hp.rawHeadphone?.sensitivity_db_v);
  if (publicada !== null) return publicada;
  if (hp.sensitivity === null || hp.sensitivity === undefined || !hp.impedance) return null;
  return hp.sensitivity + 10 * Math.log10(1000 / hp.impedance);
}

// Ruido de fondo en dB SPL ≈ sensibilidad (dB/V) + 20·log10(ruido en V)
export function estimarHiss(hp: CatalogItem, src: CatalogItem): { hissDb: number | null; nivelHiss: ResultadoSinergia['nivelHiss'] } {
  const ruidoUv = numero(src.rawSource?.output_noise_uv);
  const sensV = sensibilidadDbV(hp);
  if (ruidoUv === null || ruidoUv <= 0 || sensV === null) return { hissDb: null, nivelHiss: null };
  const hissDb = sensV + 20 * Math.log10(ruidoUv * 1e-6);
  const nivelHiss = hissDb >= HISS_AUDIBLE_DB ? 'audible' : hissDb >= HISS_LEVE_DB ? 'leve' : 'inaudible';
  return { hissDb, nivelHiss };
}

/**
 * Compara la potencia que necesita el auricular para llegar al volumen objetivo (110 dB SPL por defecto,
 * más el preamp del EQ si hay uno) con la que entrega la fuente sobre su impedancia. Además evalúa la relación
 * de impedancias (regla de 1/8), el ruido de fondo y el margen de volumen.
 * Usa la sensibilidad normalizada a dB SPL/mW.
 */
export function calcularSinergia(hp: CatalogItem, fuente: CatalogItem | null, opciones: OpcionesSinergia = {}): ResultadoSinergia {
  const splObjetivo = opciones.splObjetivo ?? SPL_OBJETIVO_DB;
  const preampDb = Math.min(0, opciones.preampDb ?? 0);
  // La etapa analógica que ve el auricular: el amplificador si lo hay, si no la fuente
  const src = opciones.amplificador ?? fuente;
  const base = { splObjetivo, preampDb, etapa: (opciones.amplificador ? 'amplificador' : 'fuente') as ResultadoSinergia['etapa'] };

  // Con DAC y amplificador propios, ninguna fuente lo alimenta (puede no haber fuente); por cable
  // con una fuente aparte, se calcula como un auricular común
  if (hp.dacIntegrado && !opciones.porCable) {
    return { ...base, pct: 0, reqMw: 0, maxMw: null, nivel: 'sin_datos', motivo: 'dac_integrado', relacionImpedancia: null, impedanciaSalidaAlta: false };
  }
  if (!src) {
    return { ...base, pct: 0, reqMw: 0, maxMw: null, nivel: 'sin_datos', motivo: 'sin_potencia', relacionImpedancia: null, impedanciaSalidaAlta: false };
  }
  const sensibilidadDudosa = SENSIBILIDAD_DUDOSA.has(hp.sensitivityBasis || '');
  const impedancia = evaluarImpedancia(hp, src);

  // Los electrostáticos se alimentan con un energizador específico, no con un amplificador de auriculares común
  if (hp.needsEnergizer) {
    return { ...base, pct: 0, reqMw: 0, maxMw: null, nivel: 'sin_datos', motivo: 'energizador', relacionImpedancia: null, impedanciaSalidaAlta: false };
  }

  const hiss = estimarHiss(hp, src);
  const extrasHiss = { ...hiss, hissAudible: hiss.nivelHiss === 'audible' };

  if (hp.sensitivity === null || hp.sensitivity === undefined || !hp.impedance) {
    return { ...base, pct: 0, reqMw: 0, maxMw: null, nivel: 'sin_datos', motivo: 'sin_sensibilidad', ...impedancia, ...extrasHiss };
  }

  // Potencia requerida en mW = 10^((SPL - sens) / 10); el preamp negativo del EQ suma lo que resta
  const reqMw = Math.pow(10, (splObjetivo - preampDb - hp.sensitivity) / 10);
  let maxMw = potenciaEnCarga(src.powerOutput, hp.impedance);

  // Si la fuente publica su tensión máxima, con cargas altas la potencia queda limitada por P = V² / Z
  let limitadoPorTension = false;
  const vrms = numero(src.rawSource?.max_output_vrms);
  if (maxMw !== null && vrms !== null && vrms > 0) {
    const porTension = (vrms * vrms / hp.impedance) * 1000;
    if (porTension < maxMw) { maxMw = porTension; limitadoPorTension = true; }
  }

  if (maxMw === null) {
    return { ...base, pct: 0, reqMw, maxMw: null, nivel: 'sin_datos', motivo: 'sin_potencia', sensibilidadDudosa, ...impedancia, ...extrasHiss };
  }

  const margenDb = 10 * Math.log10(maxMw / reqMw);
  const pct = Math.min(200, Math.max(10, Math.round((maxMw / reqMw) * 100)));
  const nivel = pct < 60 ? 'insuficiente' : pct < 90 ? 'aceptable' : pct <= 160 ? 'ideal' : 'sobrada';

  return {
    ...base, pct, reqMw, maxMw, nivel, sensibilidadDudosa, ...impedancia, ...extrasHiss,
    margenDb, volumenIncomodo: margenDb >= MARGEN_VOLUMEN_INCOMODO_DB, limitadoPorTension
  };
}

// Texto corto para mostrar el diagnóstico de una cadena (barra lateral)
export function resumirSinergia(r: ResultadoSinergia): { nivel: 'ok' | 'warning' | 'good'; mensaje: string } {
  if (r.motivo === 'dac_integrado') return { nivel: 'good', mensaje: mensajeDacIntegrado(true) };
  if (r.nivel === 'sin_datos') {
    const mensaje = r.motivo === 'energizador'
      ? 'Auricular electrostático: necesita un energizador dedicado, no un amplificador común.'
      : r.motivo === 'sin_sensibilidad'
        ? 'El fabricante no publica la sensibilidad del auricular: no se puede evaluar la potencia.'
        : r.etapa === 'amplificador'
          ? 'El amplificador no publica su potencia de salida: no se puede evaluar la cadena.'
          : 'La fuente no publica su potencia de salida: no se puede evaluar la cadena.';
    return { nivel: 'ok', mensaje };
  }

  const avisos = [
    r.impedanciaSalidaAlta
      ? `La impedancia de salida es alta para este auricular (relación ${r.relacionImpedancia?.toFixed(1)}:1, conviene ≥ ${RELACION_IMPEDANCIA_MINIMA}:1).`
      : '',
    r.hissAudible ? `Puede oírse ruido de fondo (≈ ${r.hissDb?.toFixed(0)} dB SPL) en silencio.` : '',
    r.volumenIncomodo ? 'Sobra tanta potencia que el volumen útil queda al principio de la perilla: usá la ganancia baja.' : ''
  ].filter(Boolean).join(' ');
  // El preamp del EQ activo es parte de por qué la potencia alcanza o no: se dice que está contado
  const conEq = r.preampDb < 0 ? ` Cuenta el preamp de tu EQ activo (${r.preampDb.toFixed(1)} dB).` : '';
  const sufijo = `${avisos ? ` ${avisos}` : ''}${conEq}`;

  if (r.nivel === 'insuficiente') {
    return { nivel: 'warning', mensaje: `⚠️ Cuello de botella: ${r.etapa === 'amplificador' ? 'el amplificador' : 'la fuente'} no llega a ${r.splObjetivo} dB SPL limpios con este auricular.${sufijo}` };
  }
  if (r.nivel === 'aceptable') {
    return { nivel: 'warning', mensaje: `Potencia justa: alcanza el volumen, pero con poco margen para picos.${sufijo}` };
  }
  if (avisos) {
    return { nivel: 'warning', mensaje: `Potencia suficiente.${sufijo}` };
  }
  return {
    nivel: 'good',
    mensaje: r.relacionImpedancia === null
      ? `✨ Potencia suficiente con margen dinámico (la fuente no publica su impedancia de salida).${conEq}`
      : `✨ Potencia suficiente con margen dinámico e impedancia de salida adecuada.${conEq}`
  };
}
