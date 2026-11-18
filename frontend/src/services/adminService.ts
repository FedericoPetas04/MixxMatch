// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DEL PANEL DE ADMINISTRACIÓN
// Resumen con conteos, equipos propios repetidos y el pedido "crudo" que usa el explorador de la API.
// =========================================================================

import { API_URL, apiFetch, sesion } from './api';

// Conteos del panel de administración
export interface ResumenAdmin {
  usuarios: number;
  administradores: number;
  auriculares: number;
  fuentes: number;
  mediciones: number;
  curvas_objetivo: number;
  perfiles_oficiales: number;
  perfiles_de_usuarios: number;
  setups: number;
  equipos_en_inventarios: number;
  equipos_propios: number;
  ultima_importacion: string | null;
}

// Equipo propio que cargaron dos o más usuarios: candidato a sumarse al catálogo
export interface EquipoPropioRepetido {
  tipo: 'headphone' | 'source';
  marca: string;
  modelo: string;
  usuarios: number;
}

// Métodos HTTP que admite el explorador de la API
export type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';

// Respuesta cruda para el explorador de API: no lanza error ante un 4xx/5xx, lo muestra
export interface RespuestaCruda {
  status: number;
  ok: boolean;
  ms: number;
  data: unknown;
}

// Llamadas del panel de administración
export const adminService = {
  async resumen(): Promise<ResumenAdmin> {
    return apiFetch<ResumenAdmin>('/admin/resumen', { auth: true, errorPorDefecto: 'No se pudo cargar el resumen' });
  },

  async equiposPropiosRepetidos(): Promise<EquipoPropioRepetido[]> {
    return apiFetch<EquipoPropioRepetido[]>('/admin/equipos-propios-repetidos', { auth: true, errorPorDefecto: 'No se pudieron cargar los equipos propios' });
  },

  // CRUD genérico de la API (lanza el error del backend si falla)
  async enviar<T = unknown>(method: Metodo, path: string, body?: unknown): Promise<T> {
    return apiFetch<T>(path, { method, body, auth: true, errorPorDefecto: `Error en ${method} ${path}` });
  },

  // Explorador: cualquier endpoint, con la sesión del admin; un 401 no cierra la sesión del panel
  async pedirCrudo(method: Metodo, path: string, body?: unknown, conSesion = true): Promise<RespuestaCruda> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = sesion.getToken();
    if (conSesion && token) headers['Authorization'] = `Bearer ${token}`;

    const inicio = performance.now();
    const res = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const texto = await res.text();
    let data: unknown = texto;
    try { data = texto ? JSON.parse(texto) : null; } catch { /* respuesta de texto */ }
    return { status: res.status, ok: res.ok, ms: Math.round(performance.now() - inicio), data };
  }
};
