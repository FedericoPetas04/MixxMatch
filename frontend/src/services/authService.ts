import { apiFetch, sesion } from './api';

export interface Usuario {
  id: string; // Tipado exacto como string (UUID en PostgreSQL)
  username: string;
  email: string;
  role?: 'user' | 'admin';
}

export interface AuthResponse {
  mensaje: string;
  usuario: Usuario;
  token: string;
}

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
  },

  getUsuarioActual(): Usuario | null {
    return sesion.getUsuario<Usuario>();
  },

  getToken(): string | null {
    return sesion.getToken();
  }
};
