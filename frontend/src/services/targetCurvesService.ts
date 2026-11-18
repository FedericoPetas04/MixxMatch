// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE CURVAS
// Curvas objetivo y mediciones de respuesta en frecuencia de cada auricular.
// =========================================================================

import { apiFetch } from './api';
import type { FormaAuricular } from './catalogService';

// Curva en la grilla logarítmica común, normalizada a 0 dB en 1 kHz
export interface CurvaFR {
  freq: number[];
  db: number[];
}

// Curva objetivo (los puntos se piden aparte)
export interface TargetCurveDB {
  id: string;
  name: string;
  description?: string | null;
  applies_to?: FormaAuricular | null;
  rig?: string | null;
  tiene_curva?: boolean;
  atribucion?: string | null;
  curve_data?: CurvaFR | null; // solo viene en getTargetById
}

// Medición de respuesta en frecuencia de un auricular
export interface MedicionFR {
  id: string;
  reviewer: string;
  rig: string | null;
  source_name: string;
  is_preferred: boolean;
  match_method: 'exacta' | 'sin_variante' | null;
  data: CurvaFR;
  atribucion: string;
}

// Lectura de curvas objetivo y mediciones
export const targetCurvesService = {
  async getTargets(): Promise<TargetCurveDB[]> {
    const data = await apiFetch<{ targets?: TargetCurveDB[] }>('/target-curves', {
      errorPorDefecto: 'Error al obtener curvas objetivo'
    });
    return data.targets || [];
  },

  async getTargetById(id: string): Promise<TargetCurveDB> {
    return apiFetch<TargetCurveDB>(`/target-curves/${id}`, {
      errorPorDefecto: 'Error al obtener la curva objetivo'
    });
  },

  // Mediciones de respuesta en frecuencia de un auricular (la preferida primero)
  async getMediciones(headphoneId: string): Promise<MedicionFR[]> {
    const data = await apiFetch<{ mediciones?: MedicionFR[] }>(`/headphones/${headphoneId}/fr-measurements`, {
      errorPorDefecto: 'Error al obtener las mediciones del auricular'
    });
    return data.mediciones || [];
  }
};
