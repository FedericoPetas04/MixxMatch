// =========================================================================
// MIXXMATCH FRONTEND - AUTOEQ PROPIO
// Calcula las bandas de un PEQ que llevan la medición de un auricular hacia un target:
// una curva objetivo (con los ajustes del usuario) o la medición de otro auricular.
// Corre entero en el navegador, sobre la grilla común de 240 puntos.
// =========================================================================

import type { PEQBand } from '../../../services/peqService';
import { GRILLA, suavizar } from './curvas';
import { MAX_BANDAS, gananciaTotal, respuestaBanda } from './peq';

// Opciones que elige el usuario
export interface OpcionesAutoEq {
  bandas: number;        // cantidad máxima de filtros
  gananciaMax: number;   // dB, en valor absoluto, por filtro
  qMin: number;
  qMax: number;
  fMin: number;          // rango que se corrige (Hz)
  fMax: number;
  usarShelves: boolean;  // empezar con un shelf de graves y otro de agudos
}

export const OPCIONES_AUTOEQ: OpcionesAutoEq = {
  bandas: 8, gananciaMax: 12, qMin: 0.5, qMax: 6, fMin: 20, fMax: 16000, usarShelves: true
};

// Por encima de 10 kHz la medición depende mucho del rig y de la colocación: se corrige con menos peso
const FRECUENCIA_AGUDOS = 10000;
const PESO_AGUDOS = 0.25;
// En agudos las resonancias angostas cambian con la colocación: desde 6 kHz se suaviza más (1/3 de octava
// a partir de 8 kHz) y los realces quedan limitados, para no perseguir picos que no se oyen igual en cada oreja
const SUAVIZADO_AGUDOS_DESDE = 6000;
const SUAVIZADO_AGUDOS_HASTA = 8000;
const REALCE_MAX_AGUDOS_DB = 6;
// Fuera del rango a corregir el EQ debe seguir la corrección del borde, sin cambios propios (peso chico)
const PESO_FUERA_DE_RANGO = 0.1;
// Penaliza las ganancias grandes para no apilar filtros que se cancelan entre sí; los realces cuestan
// más que los recortes porque obligan a bajar el preamp
const PENALIZACION_GANANCIA = 0.02;
const FACTOR_REALCE = 3;
// Por debajo de este residuo (dB) no vale la pena sumar otro filtro
const RESIDUO_MINIMO_DB = 0.3;

interface Banda { type: PEQBand['type']; f: number; g: number; q: number }

// Recorta un valor al rango [min, max]
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const aBandaPeq = (b: Banda, n = 0): PEQBand => ({ band: n, type: b.type, frequency: b.f, gain: b.g, q_factor: b.q });
// Respuesta de una banda sobre la grilla común
const respuesta = (b: Banda) => respuestaBanda(aBandaPeq(b), GRILLA);

// Ganancia permitida para un filtro: los realces en agudos tienen un techo más bajo
function limitarGanancia(b: Banda, gMax: number): number {
  const techo = b.f > SUAVIZADO_AGUDOS_HASTA ? Math.min(gMax, REALCE_MAX_AGUDOS_DB) : gMax;
  return limitar(b.g, -gMax, techo);
}

// Rango de frecuencias en el que puede moverse cada tipo de filtro
function rangoFrecuencia(tipo: Banda['type'], op: OpcionesAutoEq): [number, number] {
  if (tipo === 'LowShelf') return [Math.max(op.fMin, 20), Math.min(op.fMax, 400)];
  if (tipo === 'HighShelf') return [Math.max(op.fMin, 1000), Math.min(op.fMax, 16000)];
  return [op.fMin, op.fMax];
}

/**
 * Devuelve las bandas del EQ. `medicion` y `target` van en la grilla común (curvas.ts → GRILLA).
 * 1. Calcula la diferencia target − medición, alineada en su promedio y suavizada a 1/12 de octava
 *    (1/3 de octava en agudos).
 * 2. Ubica los filtros de a uno donde más falta corregir, con el Q según el ancho de la zona a corregir.
 * 3. Ajusta frecuencia, ganancia y Q de todos los filtros a la vez (búsqueda por coordenadas)
 *    minimizando el error cuadrático ponderado.
 */
export function calcularAutoEq(medicion: number[], target: number[], opciones: Partial<OpcionesAutoEq> = {}): PEQBand[] {
  const op: OpcionesAutoEq = { ...OPCIONES_AUTOEQ, ...opciones };
  op.fMax = Math.min(op.fMax, 20000);
  op.fMin = Math.max(op.fMin, 20);
  const n = limitar(Math.round(op.bandas), 1, MAX_BANDAS);
  const gMax = Math.abs(op.gananciaMax);
  const N = GRILLA.length;

  const peso: number[] = GRILLA.map(f => (f < op.fMin || f > op.fMax ? 0 : f > FRECUENCIA_AGUDOS ? PESO_AGUDOS : 1));
  const sumaPesos = peso.reduce((a, b) => a + b, 0);
  if (sumaPesos === 0 || medicion.length !== N || target.length !== N) return [];

  const crudo = target.map((t, i) => t - medicion[i]);
  const media = crudo.reduce((a, d, i) => a + d * peso[i], 0) / sumaPesos;
  const alineado = crudo.map(d => d - media);
  const fino = suavizar(alineado, 12);
  const grueso = suavizar(alineado, 3);
  const objetivo = GRILLA.map((f, i) => {
    const t = limitar(Math.log2(f / SUAVIZADO_AGUDOS_DESDE) / Math.log2(SUAVIZADO_AGUDOS_HASTA / SUAVIZADO_AGUDOS_DESDE), 0, 1);
    return fino[i] * (1 - t) + grueso[i] * t;
  });

  // Para el error: dentro del rango, el objetivo; afuera, la corrección del borde más cercano con poco peso
  const primero = peso.findIndex(p => p > 0);
  const ultimo = N - 1 - [...peso].reverse().findIndex(p => p > 0);
  const objetivoError = objetivo.map((o, i) => (i < primero ? objetivo[primero] : i > ultimo ? objetivo[ultimo] : o));
  const pesoError = peso.map(p => (p > 0 ? p : PESO_FUERA_DE_RANGO));

  const bandas: Banda[] = [];
  const respuestas: number[][] = [];
  const total = new Array<number>(N).fill(0);
  const agregar = (b: Banda) => {
    const r = respuesta(b);
    bandas.push(b);
    respuestas.push(r);
    r.forEach((v, i) => { total[i] += v; });
  };
  const residuoMedio = (desde: number, hasta: number) => {
    let suma = 0, pesos = 0;
    GRILLA.forEach((f, i) => {
      if (f >= desde && f <= hasta && peso[i] > 0) { suma += (objetivo[i] - total[i]) * peso[i]; pesos += peso[i]; }
    });
    return pesos > 0 ? suma / pesos : 0;
  };

  // 1. Shelves de partida: corrigen la tendencia general de graves y agudos
  if (op.usarShelves && n >= 3) {
    if (op.fMin < 60) agregar({ type: 'LowShelf', f: 105, g: limitar(residuoMedio(op.fMin, 60), -gMax, gMax), q: 0.71 });
    if (op.fMax > FRECUENCIA_AGUDOS) {
      const agudos: Banda = { type: 'HighShelf', f: 10000, g: residuoMedio(FRECUENCIA_AGUDOS, op.fMax), q: 0.71 };
      agudos.g = limitarGanancia(agudos, gMax);
      agregar(agudos);
    }
  }

  // 2. Filtros de pico donde el residuo ponderado es mayor
  while (bandas.length < n) {
    const residuo = objetivo.map((o, i) => o - total[i]);
    let mejor = -1, maximo = 0;
    for (let i = 0; i < N; i++) {
      const v = Math.abs(residuo[i]) * peso[i];
      if (v > maximo) { maximo = v; mejor = i; }
    }
    if (mejor < 0 || maximo < RESIDUO_MINIMO_DB) break;

    // Ancho de la zona a corregir: hasta donde el residuo cae a la mitad (con el mismo signo)
    const g = residuo[mejor];
    const mitad = Math.abs(g) / 2;
    let izq = mejor, der = mejor;
    while (izq > 0 && residuo[izq - 1] * Math.sign(g) > mitad) izq--;
    while (der < N - 1 && residuo[der + 1] * Math.sign(g) > mitad) der++;
    const k = Math.pow(2, Math.max(Math.log2(GRILLA[der] / GRILLA[izq]), 1 / 12));
    const q = Math.sqrt(k) / (k - 1);

    const banda: Banda = { type: 'Peak', f: GRILLA[mejor], g, q: limitar(q, op.qMin, op.qMax) };
    banda.g = limitarGanancia(banda, gMax);
    agregar(banda);
  }

  // 3. Ajuste fino por coordenadas: se prueba mover cada parámetro y se acepta si baja el error
  const errorCon = (j: number, r: number[], b: Banda) => {
    let e = 0;
    for (let i = 0; i < N; i++) {
      const d = objetivoError[i] - (total[i] - respuestas[j][i] + r[i]);
      e += pesoError[i] * d * d;
    }
    let pen = 0;
    bandas.forEach((x, idx) => { const gx = idx === j ? b.g : x.g; pen += gx * gx * (gx > 0 ? FACTOR_REALCE : 1); });
    return e + PENALIZACION_GANANCIA * pen;
  };
  let errorActual = bandas.length > 0 ? errorCon(0, respuestas[0], bandas[0]) : 0;

  const PASOS = { f: 1 / 6, g: 1, q: 0.25 }; // octavas, dB y log2 del Q
  let escala = 1;
  for (let vuelta = 0; vuelta < 300 && escala > 0.02 && bandas.length > 0; vuelta++) {
    let mejoro = false;
    for (let j = 0; j < bandas.length; j++) {
      const parametros: (keyof typeof PASOS)[] = bandas[j].type === 'Peak' ? ['f', 'g', 'q'] : ['f', 'g'];
      for (const p of parametros) {
        for (const dir of [1, -1]) {
          const b = { ...bandas[j] };
          const delta = dir * PASOS[p] * escala;
          if (p === 'f') { const [lo, hi] = rangoFrecuencia(b.type, op); b.f = limitar(b.f * Math.pow(2, delta), lo, hi); }
          if (p === 'g') b.g = b.g + delta;
          b.g = limitarGanancia(b, gMax);
          if (p === 'q') b.q = limitar(b.q * Math.pow(2, delta), op.qMin, op.qMax);
          const r = respuesta(b);
          const e = errorCon(j, r, b);
          if (e < errorActual - 1e-6) {
            for (let i = 0; i < N; i++) total[i] += r[i] - respuestas[j][i];
            respuestas[j] = r;
            bandas[j] = b;
            errorActual = e;
            mejoro = true;
            break;
          }
        }
      }
    }
    if (!mejoro) escala /= 2;
  }

  // Valores redondeados como los mostraría un ecualizador; se descartan los filtros que no hacen nada
  return bandas
    .map(b => ({
      ...b,
      f: Math.round(b.f),
      g: Math.round(b.g * 10) / 10,
      q: Math.max(0.1, Math.round(b.q * 100) / 100)
    }))
    .filter(b => Math.abs(b.g) >= 0.1)
    .sort((a, b) => a.f - b.f)
    .map((b, i) => aBandaPeq(b, i + 1));
}

// La medición con el EQ aplicado, normalizada otra vez a 0 dB en 1 kHz (como las mediciones originales)
export function curvaConEq(original: number[], bandas: PEQBand[]): number[] {
  const en1k = gananciaTotal(bandas, 1000);
  const eq = new Array<number>(GRILLA.length).fill(0);
  for (const b of bandas) respuestaBanda(b, GRILLA).forEach((v, i) => { eq[i] += v; });
  return original.map((v, i) => v + eq[i] - en1k);
}
