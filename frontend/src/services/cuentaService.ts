// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE LA CUENTA
// Perfil, preferencias (dónde escucha y gustos musicales), cambio de contraseña y borrado de la cuenta.
// =========================================================================

import { apiFetch, sesion } from './api';
import type { Usuario } from './authService';

// Dónde escucha el usuario (mismo enum que la base)
export type Ambiente = 'home_office' | 'office' | 'travel' | 'studio' | 'outdoor';

export const ETIQUETA_AMBIENTE: Record<Ambiente, string> = {
  home_office: 'Casa / home office',
  office: 'Oficina',
  travel: 'Viajes y transporte',
  studio: 'Estudio / producción',
  outdoor: 'Al aire libre'
};

// Lo que el asistente recuerda entre sesiones (se guarda en usuarios.musical_preferences)
export interface PreferenciasMusicales {
  genero?: string;
  firma?: string;
  forma?: string;
}

// Perfil completo de la cuenta
export interface PerfilUsuario {
  id: string;
  username: string;
  email: string;
  role: 'user' | 'admin';
  musical_preferences: PreferenciasMusicales | null;
  environment: Ambiente | null;
  created_at: string;
}

// Llamadas de "Mi cuenta"
export const cuentaService = {
  async obtenerPerfil(usuarioId: string): Promise<PerfilUsuario> {
    return apiFetch<PerfilUsuario>(`/usuarios/profile/${usuarioId}`, {
      auth: true,
      errorPorDefecto: 'No se pudo cargar tu perfil'
    });
  },

  async guardarPreferencias(
    usuarioId: string,
    cambios: { musical_preferences?: PreferenciasMusicales | null; environment?: Ambiente | null }
  ): Promise<void> {
    await apiFetch(`/usuarios/update-preferences/${usuarioId}`, {
      method: 'PUT',
      body: cambios,
      auth: true,
      errorPorDefecto: 'No se pudieron guardar tus preferencias'
    });
  },

  // El backend cierra las demás sesiones y devuelve un token nuevo para esta
  async cambiarPassword(oldPassword: string, newPassword: string): Promise<void> {
    const data = await apiFetch<{ token: string }>('/usuarios/change-password', {
      method: 'POST',
      body: { oldPassword, newPassword },
      auth: true,
      errorPorDefecto: 'No se pudo cambiar la contraseña'
    });
    const usuario = sesion.getUsuario<Usuario>();
    if (data.token && usuario) sesion.guardar(data.token, usuario);
  },

  async eliminarCuenta(usuarioId: string): Promise<void> {
    await apiFetch(`/usuarios/delete-account/${usuarioId}`, {
      method: 'DELETE',
      auth: true,
      errorPorDefecto: 'No se pudo eliminar la cuenta'
    });
    sesion.limpiar();
  }
};
