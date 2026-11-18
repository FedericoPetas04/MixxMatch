// =========================================================================
// MIXXMATCH FRONTEND - CLIENTE HTTP
// URL base de la API (la del build o, en la app de escritorio, la elegida en Configuración), sesión
// guardada (token y usuario) y apiFetch: arma el pedido, agrega el token y convierte los errores en
// mensajes; ante un 401 con sesión borra la sesión y vuelve a /auth.
// Las lecturas que salen bien quedan copiadas (cache.ts): si el servidor no responde, se devuelve la
// última copia. Lo que se quiere guardar sin conexión falla con un mensaje claro.
// =========================================================================

// En la app de escritorio manda el servidor elegido en Configuración › Avanzado, si hay uno
const apiElegida = typeof window !== 'undefined' ? window.mixxmatchEscritorio?.apiUrl : null;
export const API_URL = apiElegida || import.meta.env.VITE_API_URL || 'http://localhost:3000';

const TOKEN_KEY = 'token';
const USUARIO_KEY = 'usuario';

export const sesion = {
  getToken: (): string | null => localStorage.getItem(TOKEN_KEY),
  guardar(token: string, usuario: unknown): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USUARIO_KEY, JSON.stringify(usuario));
  },
  getUsuario<T>(): T | null {
    try {
      const raw = localStorage.getItem(USUARIO_KEY);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  limpiar(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USUARIO_KEY);
  }
};

import { cache } from './cache';

// Mensajes cuando el servidor no responde
const SIN_CONEXION_LEER = 'No se pudo conectar con el servidor de MixxMatch y todavía no hay una copia guardada de estos datos.';
const SIN_CONEXION_GUARDAR = 'Sin conexión con el servidor de MixxMatch: no se pudo guardar. Probá de nuevo cuando vuelva la conexión.';
// Errores de un proxy o de un servidor caído: se tratan como falta de conexión
const SERVIDOR_CAIDO = new Set([502, 503, 504]);

// Sesión vencida o revocada: limpia y manda al login
function handleSessionExpired(): void {
  sesion.limpiar();
  if (typeof window !== 'undefined' && !window.location.pathname.includes('/auth')) {
    window.location.href = '/auth';
  }
}

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  errorPorDefecto?: string;
}

// Hace un pedido a la API y devuelve el JSON; si falla, lanza un Error con el mensaje del backend
export async function apiFetch<T = unknown>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false, errorPorDefecto = 'Error al comunicarse con el servidor' } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = sesion.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  // Sin conexión: una lectura devuelve la última copia; un cambio falla con un mensaje claro
  const sinConexion = async (): Promise<T> => {
    if (method !== 'GET') throw new Error(SIN_CONEXION_GUARDAR);
    const copia = await cache.leer(path);
    if (!copia) throw new Error(SIN_CONEXION_LEER);
    return copia.datos as T;
  };

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    return sinConexion();
  }
  if (SERVIDOR_CAIDO.has(res.status)) return sinConexion();

  // Si el servidor no responde JSON, no se pierde el error
  const data = await res.json().catch(() => null);

  if (res.status === 401 && auth) {
    handleSessionExpired();
    throw new Error('Sesión expirada. Por favor ingresa nuevamente.');
  }

  if (!res.ok) {
    throw new Error(data?.error || data?.message || errorPorDefecto);
  }

  if (method === 'GET') await cache.guardar(path, data);
  return data as T;
}
