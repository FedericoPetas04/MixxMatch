// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE EQUIPOS PROPIOS
// Cargar, listar, editar y borrar los auriculares y fuentes propios del usuario.
// =========================================================================

import { apiFetch } from './api';
import type { HeadphoneDB, SourceDB, FormaAuricular, DisenoAcustico, TipoTransductor, PotenciaSalida } from './catalogService';

// Equipos que el usuario carga para sí porque no están en el catálogo (privados, migración 005)
export type TipoEquipo = 'headphone' | 'source';

// Campos que el usuario puede cargar de un auricular propio
export interface DatosAuricularPropio {
  brand: string;
  model: string;
  impedance_ohms: number;
  sensitivity_db_mw?: number | null;
  sensitivity_db_v?: number | null;
  form_factor: FormaAuricular;
  acoustic_design?: DisenoAcustico | null;
  driver_type?: TipoTransductor | null;
  // Trae su propio DAC y amplificador (USB o inalámbrico)
  dac_integrado?: boolean;
}

// Campos que el usuario puede cargar de una fuente propia
export interface DatosFuentePropia {
  brand: string;
  model: string;
  type: string;
  form_factor: 'desktop' | 'portable' | 'dongle';
  power_output_mw?: PotenciaSalida | null;
  output_impedance_ohms?: number | null;
  max_output_vrms?: number | null;
  output_noise_uv?: number | null;
}

// CRUD de equipos propios
export const equiposPropiosService = {
  async listar(usuarioId: string): Promise<{ headphones: HeadphoneDB[]; sources: SourceDB[] }> {
    return apiFetch(`/usuarios/${usuarioId}/equipos`, { auth: true, errorPorDefecto: 'No se pudieron cargar tus equipos propios' });
  },

  async crear(usuarioId: string, tipo: TipoEquipo, datos: DatosAuricularPropio | DatosFuentePropia): Promise<HeadphoneDB | SourceDB> {
    const r = await apiFetch<{ equipo: HeadphoneDB | SourceDB }>(`/usuarios/${usuarioId}/equipos`, {
      method: 'POST', body: { tipo, ...datos }, auth: true, errorPorDefecto: 'No se pudo guardar el equipo'
    });
    return r.equipo;
  },

  async actualizar(usuarioId: string, tipo: TipoEquipo, id: string, datos: Partial<DatosAuricularPropio | DatosFuentePropia>): Promise<HeadphoneDB | SourceDB> {
    const r = await apiFetch<{ equipo: HeadphoneDB | SourceDB }>(`/usuarios/${usuarioId}/equipos/${tipo}/${id}`, {
      method: 'PUT', body: datos, auth: true, errorPorDefecto: 'No se pudo actualizar el equipo'
    });
    return r.equipo;
  },

  async eliminar(usuarioId: string, tipo: TipoEquipo, id: string): Promise<void> {
    await apiFetch(`/usuarios/${usuarioId}/equipos/${tipo}/${id}`, { method: 'DELETE', auth: true, errorPorDefecto: 'No se pudo borrar el equipo' });
  }
};
