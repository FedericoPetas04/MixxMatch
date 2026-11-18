// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DE AUTENTICACIÓN
// Login, registro, cierre de sesión, recuperación de contraseña y usuario guardado en el navegador.
// =========================================================================

import { apiFetch, sesion } from './api';
import { cache } from './cache';

// Usuario de la sesión (lo que devuelve el backend al entrar)
export interface Usuario {
  id: string; // Tipado exacto como string (UUID en PostgreSQL)
  username: string;
  email: string;
  role?: 'user' | 'admin';
}

// Respuesta de login y registro
export interface AuthResponse {
  mensaje: string;
  usuario: Usuario;
  token: string;
}

// Llamadas de acceso y sesión
export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await apiFetch<AuthResponse>('/usuarios/login', {
      method: 'POST',
      body: { email, password },
      errorPorDefecto: 'Error al iniciar sesión'
    });

    sesion.guardar(data.token, data.usuario);
    return data;
  },

  async register(username: string, email: string, password: string): Promise<AuthResponse> {
    const data = await apiFetch<AuthResponse>('/usuarios/register', {
      method: 'POST',
      body: { username, email, password },
      errorPorDefecto: 'Error al registrar el usuario'
    });

    sesion.guardar(data.token, data.usuario);
    return data;
  },

  // Avisa al backend para que invalide el token (y los de otros navegadores) antes de borrarlo localmente
  async logout(): Promise<void> {
    if (sesion.getToken()) {
      try {
        await apiFetch('/usuarios/logout', { method: 'POST', auth: true });
      } catch {
        // Sin conexión o con el token ya vencido: igual se cierra la sesión local
      }
    }
    sesion.limpiar();
    // Las copias locales de lo que era de la cuenta no quedan en la PC
    await cache.borrarDeCuentas();
  },

  // "¿Olvidaste tu contraseña?": el backend responde lo mismo exista o no la cuenta
  async solicitarRecuperacion(email: string): Promise<string> {
    const data = await apiFetch<{ mensaje: string }>('/usuarios/forgot-password', {
      method: 'POST',
      body: { email },
      errorPorDefecto: 'No se pudo pedir el link de recuperación'
    });
    return data.mensaje;
  },

  // Crea la contraseña nueva con el token del link del email (un solo uso, vence en 30 minutos)
  async restablecerPassword(token: string, password: string): Promise<string> {
    const data = await apiFetch<{ mensaje: string }>('/usuarios/reset-password', {
      method: 'POST',
      body: { token, password },
      errorPorDefecto: 'No se pudo cambiar la contraseña'
    });
    sesion.limpiar();
    return data.mensaje;
  },

  getUsuarioActual(): Usuario | null {
    return sesion.getUsuario<Usuario>();
  },

  getToken(): string | null {
    return sesion.getToken();
  }
};
