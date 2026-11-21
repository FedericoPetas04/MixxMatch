// =========================================================================
// MIXXMATCH FRONTEND - ENLACES mixxmatch:// A LA APP DE ESCRITORIO
// Arma los enlaces que abren la app de escritorio en una sección, en la ficha de un auricular o en
// un perfil de la cuenta (la app los lee en escritorio/enlaces.js, con la misma lista de secciones:
// un test las compara). Desde la web, "Abrir en la app" intenta abrirla: un sitio no puede saber si
// está instalada, así que la pantalla ofrece la descarga por si no pasó nada.
// =========================================================================

// Secciones a las que puede llevar un enlace
export const SECCIONES_DE_ENLACE = ['inicio', 'catalog', 'synergy', 'ecualizar', 'comparar', 'probar', 'sistema', 'sources', 'desktop', 'configuracion'] as const;

export type TipoEnlace = 'seccion' | 'auricular' | 'perfil';

// Enlace a la app: mixxmatch://abrir/<tipo>/<valor>
export const enlaceApp = (tipo: TipoEnlace, valor: string) => `mixxmatch://abrir/${tipo}/${encodeURIComponent(valor)}`;

// Pide al sistema que abra el enlace con la app (si no está instalada, no pasa nada)
export function abrirEnLaApp(enlace: string): void {
  if (!enlace.startsWith('mixxmatch://')) return;
  window.location.href = enlace;
}
