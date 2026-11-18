// =========================================================================
// MIXXMATCH FRONTEND - UTILIDADES DE CURVAS DE RESPUESTA EN FRECUENCIA
// Grilla común de 240 puntos, interpolación, suavizado, ajustes del target (graves, agudos,
// inclinación), desvío RMS y hooks para leer mediciones y curvas objetivo con caché.
// Las usan Comparar curvas, Ecualizar, AutoEQ y Probá antes de comprar.
// =========================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { type CatalogItem } from '../../../services/catalogService';
import { targetCurvesService, type CurvaFR, type MedicionFR, type TargetCurveDB } from '../../../services/targetCurvesService';
import { gananciaBanda } from './peq';

// Grilla común (igual a la del importador): 240 puntos logarítmicos entre 20 Hz y 20 kHz
export const GRILLA = Array.from({ length: 240 }, (_, i) => Number((20 * Math.pow(1000, i / 239)).toPrecision(4)));
export const MARCAS_EJE = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const PUNTOS_POR_OCTAVA = (GRILLA.length - 1) / Math.log2(1000);

// Etiqueta del eje: 1000 → "1k"
export const etiquetaFrecuencia = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`);

// Interpolación lineal en escala log de frecuencia (para curvas cargadas con otra grilla)
export function interpolar(curva: CurvaFR, f: number): number {
  const { freq, db } = curva;
  if (f <= freq[0]) return db[0];
  if (f >= freq[freq.length - 1]) return db[db.length - 1];
  const i = freq.findIndex(x => x >= f);
  const t = (Math.log(f) - Math.log(freq[i - 1])) / (Math.log(freq[i]) - Math.log(freq[i - 1]));
  return db[i - 1] + t * (db[i] - db[i - 1]);
}

// Curva llevada a la grilla común
export const enGrilla = (curva: CurvaFR): number[] => GRILLA.map(f => interpolar(curva, f));

// Familia de rig: las curvas solo son comparables dentro de la misma familia
export const familiaRig = (rig?: string | null) => {
  if (!rig) return null;
  if (/HMS/i.test(rig)) return 'hms';
  if (/5128/.test(rig)) return '5128';
  return 'gras_711';
};

// Target por defecto según la forma del auricular
export const targetPorDefecto = (targets: TargetCurveDB[], hp: CatalogItem | undefined) => {
  const inEar = hp?.headphoneForm === 'in_ear' || hp?.headphoneForm === 'earbud';
  return targets.find(t => t.name === (inEar ? 'Harman in-ear 2019' : 'Harman over-ear 2018')) || targets[0];
};

// Suavizado de 1/n de octava: promedio móvil sobre la grilla logarítmica (0 = sin suavizar)
export function suavizar(valores: number[], fraccionOctava: number): number[] {
  if (!fraccionOctava) return valores;
  const medio = Math.max(1, Math.round(PUNTOS_POR_OCTAVA / fraccionOctava / 2));
  return valores.map((_, i) => {
    const desde = Math.max(0, i - medio);
    const hasta = Math.min(valores.length - 1, i + medio);
    let suma = 0;
    for (let j = desde; j <= hasta; j++) suma += valores[j];
    return suma / (hasta - desde + 1);
  });
}

// Ajustes de preferencia sobre el target, como el panel "Preference Adjustments" de squig.link
export interface AjustesTarget {
  graves: number;      // shelf de graves en 105 Hz (dB)
  agudos: number;      // shelf de agudos en 10 kHz (dB)
  inclinacion: number; // dB por octava, centrada en 1 kHz
}
export const SIN_AJUSTES: AjustesTarget = { graves: 0, agudos: 0, inclinacion: 0 };
// true si el usuario movió algún ajuste del target
export const hayAjustes = (a: AjustesTarget) => a.graves !== 0 || a.agudos !== 0 || a.inclinacion !== 0;

// Controles de los ajustes (los usan Comparar curvas, AutoEQ y el resultado del EQ)
export const CONTROLES_AJUSTE: { id: keyof AjustesTarget; label: string; min: number; max: number; paso: number; unidad: string }[] = [
  { id: 'graves', label: 'Graves (shelf 105 Hz)', min: -10, max: 10, paso: 0.5, unidad: 'dB' },
  { id: 'agudos', label: 'Agudos (shelf 10 kHz)', min: -10, max: 10, paso: 0.5, unidad: 'dB' },
  { id: 'inclinacion', label: 'Inclinación', min: -1.5, max: 1.5, paso: 0.1, unidad: 'dB/oct' }
];

// Aplica graves, agudos e inclinación a una curva objetivo
export function ajustarTarget(valores: number[], a: AjustesTarget): number[] {
  if (!a.graves && !a.agudos && !a.inclinacion) return valores;
  return valores.map((v, i) => {
    const f = GRILLA[i];
    return v
      + gananciaBanda({ band: 0, type: 'LowShelf', frequency: 105, gain: a.graves, q_factor: 0.71 }, f)
      + gananciaBanda({ band: 0, type: 'HighShelf', frequency: 10000, gain: a.agudos, q_factor: 0.71 }, f)
      + a.inclinacion * Math.log2(f / 1000);
  });
}

// Desvío RMS respecto del target entre 20 Hz y 10 kHz, con la curva alineada al target en su promedio
// (los agudos por encima de 10 kHz dependen mucho del rig y de la colocación)
export function desvioRms(curva: number[], target: number[]): number {
  const idx = GRILLA.map((f, i) => (f <= 10000 ? i : -1)).filter(i => i >= 0);
  const dif = idx.map(i => curva[i] - target[i]);
  const media = dif.reduce((a, b) => a + b, 0) / dif.length;
  return Math.sqrt(dif.reduce((a, d) => a + (d - media) ** 2, 0) / dif.length);
}

// Mediciones de un auricular (la preferida primero)
export function useMediciones(hpId: string) {
  const [mediciones, setMediciones] = useState<MedicionFR[]>([]);
  const [cargando, setCargando] = useState(false);
  useEffect(() => {
    setMediciones([]);
    if (!hpId) return;
    let vigente = true;
    setCargando(true);
    targetCurvesService.getMediciones(hpId)
      .then(m => { if (vigente) setMediciones(m); })
      .catch(() => { if (vigente) toast.error('No se pudieron cargar las mediciones del auricular'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [hpId]);
  return { mediciones, cargando };
}

// Curvas objetivo que tienen puntos cargados (la lista se pide una sola vez por sesión)
let listaTargets: Promise<TargetCurveDB[]> | null = null;
// Hook: lista de curvas objetivo
export function useTargets() {
  const [targets, setTargets] = useState<TargetCurveDB[]>([]);
  useEffect(() => {
    let vigente = true;
    if (!listaTargets) {
      listaTargets = targetCurvesService.getTargets()
        .then(t => t.filter(x => x.tiene_curva))
        .catch(() => { listaTargets = null; toast.error('No se pudieron cargar las curvas objetivo'); return []; });
    }
    listaTargets.then(t => { if (vigente) setTargets(t); });
    return () => { vigente = false; };
  }, []);
  return targets;
}

// La curva de un target puntual, ya llevada a la grilla común (null mientras carga o si no tiene datos)
export function useCurvaTarget(id: string): number[] | null {
  const [curva, setCurva] = useState<number[] | null>(null);
  useEffect(() => {
    setCurva(null);
    if (!id) return;
    let vigente = true;
    curvaDeTarget(id).then(c => { if (vigente) setCurva(c ? enGrilla(c) : null); });
    return () => { vigente = false; };
  }, [id]);
  return curva;
}

// La curva de un target puntual (se pide una sola vez por id)
const cacheTargets = new Map<string, Promise<CurvaFR | null>>();
// Puntos de una curva objetivo (con caché por id)
export function curvaDeTarget(id: string): Promise<CurvaFR | null> {
  if (!cacheTargets.has(id)) {
    cacheTargets.set(id, targetCurvesService.getTargetById(id).then(t => t.curve_data || null).catch(() => {
      cacheTargets.delete(id);
      return null;
    }));
  }
  return cacheTargets.get(id)!;
}
