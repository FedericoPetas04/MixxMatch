// Cliente HTTP central: URL base por variable de entorno, token y manejo único de errores y sesión expirada
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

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

export async function apiFetch<T = unknown>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false, errorPorDefecto = 'Error al comunicarse con el servidor' } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = sesion.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. ¿Está corriendo el backend?');
  }

  // Si el servidor no responde JSON (por ejemplo un 502 de un proxy), no se pierde el error
  const data = await res.json().catch(() => null);

  if (res.status === 401 && auth) {
    handleSessionExpired();
    throw new Error('Sesión expirada. Por favor ingresa nuevamente.');
  }

  if (!res.ok) {
    throw new Error(data?.error || data?.message || errorPorDefecto);
  }

  return data as T;
}
