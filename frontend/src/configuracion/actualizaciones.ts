// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: TEXTOS DE LAS ACTUALIZACIONES
// Qué dice Configuración › Actualizaciones en cada paso (buscando, al día, versión nueva,
// descargando, lista para instalar, error) y qué botón ofrece. Sin React, para poder testearlo.
// =========================================================================

import { type EstadoActualizaciones } from '../plataforma/plataforma';

// Botón que corresponde a cada paso
export type AccionActualizacion = 'buscar' | 'descargar' | 'instalar';

// Fecha y hora cortas, como las muestra la app ("18/11/2026, 18:40")
const fechaCorta = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

// Texto del paso en que está la actualización
export function textoActualizacion(a: EstadoActualizaciones): string {
  const canal = a.canal === 'beta' ? ' del canal beta' : '';
  switch (a.fase) {
    case 'buscando': return 'Buscando una versión nueva…';
    case 'al-dia': return `Tenés la última versión${canal}.${a.ultimaBusqueda ? ` Última búsqueda: ${fechaCorta(a.ultimaBusqueda)}.` : ''}`;
    case 'disponible': return `Hay una versión nueva: ${a.version}.`;
    case 'descargando': return `Descargando la ${a.version}: ${a.progreso ?? 0} %.`;
    case 'lista': return `La ${a.version} está lista. Se instala al reiniciar, o sola al salir de la app.`;
    case 'error': return a.error ?? 'No se pudo completar la actualización.';
    default: return a.automaticas ? 'Busca versiones nuevas sola, al rato de abrir y cada 6 horas.' : 'Todavía no se buscaron versiones nuevas.';
  }
}

// Botón que se ofrece en cada paso
export function accionActualizacion(a: EstadoActualizaciones): AccionActualizacion {
  if (a.fase === 'lista') return 'instalar';
  if (a.fase === 'disponible') return 'descargar';
  return 'buscar';
}

// Las notas de la versión se muestran mientras hay una versión nueva en camino
export const conNotas = (a: EstadoActualizaciones) => Boolean(a.notas) && ['disponible', 'descargando', 'lista'].includes(a.fase);
