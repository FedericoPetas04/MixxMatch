// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE SETUPS
// Cadenas con nombre (auricular, DAC y amplificador opcional): listar, crear, editar, activar y borrar.
// =========================================================================

import { apiFetch } from './api';
import { type Ambiente } from './cuentaService';

interface EquipoResumido {
  id: string;
  brand: string;
  model: string;
  type: string;
}

// Setup con su cadena completa
export interface SetupUsuario {
  id: string;
  setup_name: string;
  is_active: boolean;
  ambiente: Ambiente | null;
  created_at: string;
  headphone: {
    id: string;
    brand: string;
    model: string;
    form_factor: string | null;
    acoustic_design: string | null;
    impedance_ohms: number;
    sensitivity_db_mw: number | null;
  };
  source: EquipoResumido;
  // Amplificador separado entre el DAC y el auricular (null si la fuente maneja el auricular directo)
  amp: EquipoResumido | null;
  // Configuración personalizada activa para ese auricular (null si el usuario no activó ninguna)
  config_activa?: {
    tipo: 'custom';
    nombre: string;
    id_referencia: string;
  } | null;
}

// Datos para crear un setup
export interface CrearSetupDTO {
  headphone_id: string;
  source_id: string;
  amp_id?: string | null;
  ambiente?: Ambiente | null;
  setup_name: string;
  is_active?: boolean;
}

// Llamadas de setups
export const setupsService = {
  async getSetups(usuarioId: string): Promise<SetupUsuario[]> {
    const data = await apiFetch<{ setups?: SetupUsuario[] }>(`/usuarios/${usuarioId}/setups`, {
      auth: true,
      errorPorDefecto: 'Error al obtener los setups del usuario'
    });
    return data.setups || [];
  },

  async crearSetup(usuarioId: string, setup: CrearSetupDTO): Promise<SetupUsuario> {
    const data = await apiFetch<{ setup_creado: SetupUsuario }>(`/usuarios/${usuarioId}/setups`, {
      method: 'POST',
      body: setup,
      auth: true,
      errorPorDefecto: 'Error al registrar setup'
    });
    return data.setup_creado;
  },

  async actualizarSetup(usuarioId: string, setupId: string, setup: Partial<CrearSetupDTO>): Promise<SetupUsuario> {
    const data = await apiFetch<{ datos_actualizados: SetupUsuario }>(`/usuarios/${usuarioId}/setups/${setupId}`, {
      method: 'PUT',
      body: setup,
      auth: true,
      errorPorDefecto: 'Error al actualizar setup'
    });
    return data.datos_actualizados;
  },

  async eliminarSetup(usuarioId: string, setupId: string): Promise<void> {
    await apiFetch(`/usuarios/${usuarioId}/setups/${setupId}`, {
      method: 'DELETE',
      auth: true,
      errorPorDefecto: 'Error al eliminar setup'
    });
  }
};
