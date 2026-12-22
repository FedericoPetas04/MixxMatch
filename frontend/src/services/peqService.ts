// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE PERFILES DE EQ
// Perfiles propios del usuario (CRUD) y perfiles oficiales de cada auricular (listar y clonar).
// =========================================================================

import { apiFetch } from './api';

// Una banda de EQ paramétrico: tipo, frecuencia, ganancia y Q
export interface PEQBand {
  band: number;
  type: 'Peak' | 'LowShelf' | 'HighShelf';
  frequency: number;
  gain: number;
  q_factor: number;
}

// Perfil de EQ del usuario
export interface CustomConfigDB {
  id: string;
  usuario_id: string;
  headphone_id: string;
  source_id: string | null;
  parent_profile_id?: string | null;
  config_name: string;
  peq_settings: PEQBand[];
  is_active: boolean;
  created_at: string;
}

// Perfil de EQ oficial de un auricular
export interface DSPProfileDB {
  id: string;
  headphone_id: string;
  target_id: string | null;
  target_name: string | null;
  is_official: boolean;
  created_at: string;
  author?: string | null;        // AutoEQ, oratory1990, Rtings/AutoEQ...
  details?: string | null;       // ej. "Measured by crinacle" o "Harman Target"
  measured_by?: string | null;
  preamp_db?: number | string | null;
  bandas?: number;
  atribucion?: string | null;
  peq_parameters?: PEQBand[];
}

// Datos para crear un perfil de EQ
export interface CrearConfigDTO {
  headphone_id: string;
  source_id?: string | null;
  parent_profile_id?: string | null;
  config_name: string;
  peq_settings: PEQBand[];
  is_active?: boolean;
}

// Aviso (en window) de que cambiaron los perfiles de la cuenta: se creó, editó, activó o borró uno
export const EVENTO_PERFILES = 'mixxmatch:perfiles';
const avisarCambio = () => window.dispatchEvent(new CustomEvent(EVENTO_PERFILES));

// Llamadas de perfiles de EQ
export const peqService = {
  // Obtener las configuraciones personalizadas del usuario
  async getCustomConfigs(usuarioId: string): Promise<CustomConfigDB[]> {
    const data = await apiFetch<{ custom_configs?: CustomConfigDB[] }>(`/usuarios/${usuarioId}/custom-configs`, {
      auth: true,
      errorPorDefecto: 'Error al obtener configuraciones PEQ'
    });
    return data.custom_configs || [];
  },

  // Crear una nueva configuración personalizada
  async crearConfig(usuarioId: string, payload: CrearConfigDTO): Promise<CustomConfigDB> {
    const data = await apiFetch<{ config_creada: CustomConfigDB }>(`/usuarios/${usuarioId}/custom-configs`, {
      method: 'POST',
      body: payload,
      auth: true,
      errorPorDefecto: 'Error al guardar configuración PEQ'
    });
    avisarCambio();
    return data.config_creada;
  },

  // Modificar ganancias, frecuencias o estado de activación
  async actualizarConfig(usuarioId: string, id: string, payload: Partial<CrearConfigDTO>): Promise<CustomConfigDB> {
    const data = await apiFetch<{ config_actualizada: CustomConfigDB }>(`/usuarios/${usuarioId}/custom-configs/${id}`, {
      method: 'PUT',
      body: payload,
      auth: true,
      errorPorDefecto: 'Error al actualizar ecualización PEQ'
    });
    avisarCambio();
    return data.config_actualizada;
  },

  // Eliminar configuración
  async eliminarConfig(usuarioId: string, id: string): Promise<void> {
    await apiFetch(`/usuarios/${usuarioId}/custom-configs/${id}`, {
      method: 'DELETE',
      auth: true,
      errorPorDefecto: 'Error al eliminar perfil PEQ'
    });
    avisarCambio();
  },

  // Obtener perfiles de fábrica oficiales para un auricular
  async getOfficialProfiles(headphoneId: string): Promise<DSPProfileDB[]> {
    const data = await apiFetch<{ profiles?: DSPProfileDB[] }>(`/headphones/${headphoneId}/dsp-profiles?oficial=true`, {
      errorPorDefecto: 'Error al obtener perfiles oficiales'
    });
    return data.profiles || [];
  },

  // Un perfil oficial con sus bandas (la lista no las trae)
  async getOfficialProfile(headphoneId: string, profileId: string): Promise<DSPProfileDB> {
    return apiFetch<DSPProfileDB>(`/headphones/${headphoneId}/dsp-profiles/${profileId}`, {
      errorPorDefecto: 'Error al obtener el perfil oficial'
    });
  },

  // Clonar perfil oficial a la biblioteca del usuario autenticado
  async clonarOficial(headphoneId: string, profileId: string): Promise<CustomConfigDB> {
    const data = await apiFetch<{ config_custom: CustomConfigDB }>(`/headphones/${headphoneId}/dsp-profiles/${profileId}/clone`, {
      method: 'POST',
      auth: true,
      errorPorDefecto: 'Error al clonar perfil oficial'
    });
    avisarCambio();
    return data.config_custom;
  }
};
