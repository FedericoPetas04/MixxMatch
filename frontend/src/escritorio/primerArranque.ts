// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - PRIMER ARRANQUE: QUÉ PROPONER
// La lógica de los tres pasos de la primera vez, sin React para poder testearla: si Equalizer APO
// ya está listo, qué auriculares mostrar mientras se busca el tuyo y qué perfil proponerle (el
// oficial si tiene; si no, un AutoEQ calculado con su medición hacia la curva objetivo de su forma).
// =========================================================================

import { type CatalogItem } from '../services/catalogService';
import { type DSPProfileDB } from '../services/peqService';
import { type EstadoAppEscritorio } from '../plataforma/plataforma';
import { sinTildes } from '../configuracion/definicion';

// ¿Equalizer APO está instalado y, si se sabe, puesto en la salida actual?
export function apoListo(estado: EstadoAppEscritorio): boolean {
  return estado.apo.disponible && estado.salidaActual?.apo !== false;
}

// Cuántos auriculares se muestran en la búsqueda
const MAXIMO_RESULTADOS = 8;

/**
 * Auriculares del catálogo que coinciden con lo escrito (todas las palabras, sin tildes). Primero los
 * que tienen perfil oficial, después los que tienen medición (con esos se puede proponer un EQ).
 * Sin texto no muestra nada: el catálogo tiene cientos.
 */
export function buscarAuriculares(catalogo: CatalogItem[], texto: string): CatalogItem[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const puntaje = (h: CatalogItem) => ((h.officialProfiles ?? 0) > 0 ? 2 : 0) + (h.hasMeasurement ? 1 : 0);
  return catalogo
    .filter(h => h.type === 'headphone' && palabras.every(p => sinTildes(h.name).includes(p)))
    .sort((a, b) => puntaje(b) - puntaje(a) || a.name.localeCompare(b.name, 'es'))
    .slice(0, MAXIMO_RESULTADOS);
}

// Qué se le puede proponer a un auricular
export type Propuesta = 'oficial' | 'autoeq' | 'ninguna';

export function propuestaPara(auricular: CatalogItem): Propuesta {
  if ((auricular.officialProfiles ?? 0) > 0) return 'oficial';
  if (auricular.hasMeasurement) return 'autoeq';
  return 'ninguna';
}

// Autores de perfiles oficiales en orden de preferencia (los demás van después)
const AUTORES_PREFERIDOS = ['oratory1990', 'AutoEQ'];

// El perfil oficial que se propone entre los de un auricular (null si no hay)
export function perfilOficialPreferido(perfiles: DSPProfileDB[]): DSPProfileDB | null {
  if (perfiles.length === 0) return null;
  const orden = (p: DSPProfileDB) => {
    const i = AUTORES_PREFERIDOS.findIndex(a => a.toLowerCase() === (p.author ?? '').toLowerCase());
    return i === -1 ? AUTORES_PREFERIDOS.length : i;
  };
  return [...perfiles].sort((a, b) => orden(a) - orden(b))[0];
}

// Nombre con el que queda guardado en la app el perfil aplicado
export function nombreDelPerfil(auricular: CatalogItem, origen: { autor?: string | null; target?: string | null }): string {
  if (origen.target) return `${auricular.name} · AutoEQ hacia ${origen.target}`;
  return `${auricular.name} · ${origen.autor || 'perfil oficial'}`;
}
