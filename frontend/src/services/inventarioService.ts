// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DEL INVENTARIO
// Equipos que tiene el usuario: listar, agregar, quitar y sincronizar los que estaban en el navegador.
// =========================================================================

import { apiFetch } from './api';

// Inventario del usuario guardado en la base (tabla usuario_inventario, migración 004)
export interface ItemInventario {
  id: string;
  tipo: 'headphone' | 'source';
  item_id: string;
  nombre: string;
  notas: string | null;
  created_at: string;
}

// Antes el inventario vivía en el navegador con esta clave; se migra una sola vez a la base
const claveVieja = (usuarioId: string) => `mixxmatch_inventario_${usuarioId}`;

// Llamadas del inventario
export const inventarioService = {
  async listar(usuarioId: string): Promise<ItemInventario[]> {
    return apiFetch<ItemInventario[]>(`/usuarios/${usuarioId}/inventario`, {
      auth: true,
      errorPorDefecto: 'No se pudo cargar tu inventario'
    });
  },

  async agregar(usuarioId: string, tipo: 'headphone' | 'source', itemId: string): Promise<void> {
    await apiFetch(`/usuarios/${usuarioId}/inventario`, {
      method: 'POST',
      body: { tipo, item_id: itemId },
      auth: true,
      errorPorDefecto: 'No se pudo agregar el equipo al inventario'
    });
  },

  async quitar(usuarioId: string, tipo: 'headphone' | 'source', itemId: string): Promise<void> {
    await apiFetch(`/usuarios/${usuarioId}/inventario?tipo=${tipo}&item_id=${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
      auth: true,
      errorPorDefecto: 'No se pudo quitar el equipo del inventario'
    });
  },

  async sincronizar(usuarioId: string, headphoneIds: string[], sourceIds: string[]): Promise<number> {
    const data = await apiFetch<{ agregados: number }>(`/usuarios/${usuarioId}/inventario/sincronizar`, {
      method: 'POST',
      body: { headphone_ids: headphoneIds, source_ids: sourceIds },
      auth: true,
      errorPorDefecto: 'No se pudo sincronizar el inventario'
    });
    return data.agregados;
  },

  // Ids guardados en el navegador por la versión anterior (vacío si no hay o si el almacenamiento falla)
  leerInventarioViejo(usuarioId: string): string[] {
    try {
      const raw = localStorage.getItem(claveVieja(usuarioId));
      const ids = raw ? JSON.parse(raw) : [];
      return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },

  borrarInventarioViejo(usuarioId: string): void {
    try {
      localStorage.removeItem(claveVieja(usuarioId));
    } catch {
      // Sin almacenamiento disponible: no hay nada que borrar
    }
  }
};
