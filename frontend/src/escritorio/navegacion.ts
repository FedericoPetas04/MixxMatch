// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - NAVEGACIÓN DE LA APP
// Los ítems de la barra lateral de la app de escritorio, armados a partir del registro de secciones
// del dashboard (pages/dashboard/secciones.ts): cada pestaña es un ítem y las vistas de Ajustar
// sonido van sueltas, cada una como un ítem más. La sección sigue en la URL (?tab= y ?vista=), así
// los links son los mismos que en la web. También da el título de cada pantalla para la barra de
// título y la ventana (y, en la web, para la pestaña del navegador).
// =========================================================================

import { type LucideIcon } from 'lucide-react';
import { funcionDisponible, type IdFuncion } from '../plataforma/funciones';
import { plataformaActual, type Plataforma } from '../plataforma/plataforma';
import { PESTANAS, VISTAS_AJUSTE, pestanaEn, type TabId, type VistaAjuste } from '../app/pages/dashboard/secciones';

// Grupos de la barra lateral, en orden
export type GrupoNavegacion = 'inicio' | 'explorar' | 'ajustar' | 'equipo';
export const GRUPOS: { id: GrupoNavegacion; titulo: string | null }[] = [
  { id: 'inicio', titulo: null },
  { id: 'explorar', titulo: 'Explorar' },
  { id: 'ajustar', titulo: 'Ajustar sonido' },
  { id: 'equipo', titulo: 'Equipo y fuentes' }
];

// Un ítem de la barra lateral: lleva a una pestaña y, en Ajustar sonido, a una de sus vistas
export interface ItemNavegacion {
  id: string;
  label: string;
  icon: LucideIcon;
  grupo: GrupoNavegacion;
  tab: TabId;
  vista?: VistaAjuste;
}

const GRUPO_DE_PESTANA: Record<TabId, GrupoNavegacion> = {
  inicio: 'inicio',
  catalog: 'explorar',
  synergy: 'explorar',
  ajustar: 'ajustar',
  desktop: 'equipo',
  sources: 'equipo'
};

// Ítems disponibles en la plataforma, en el orden en que se muestran
export function itemsDeNavegacion(plataforma: Plataforma = plataformaActual()): ItemNavegacion[] {
  const disponible = (funcion: IdFuncion) => funcionDisponible(funcion, plataforma);
  const items: ItemNavegacion[] = [];
  for (const pestana of PESTANAS) {
    if (pestana.id === 'ajustar') {
      for (const vista of VISTAS_AJUSTE) {
        if (disponible(vista.funcion)) items.push({ id: `ajustar:${vista.id}`, label: vista.label, icon: vista.icon, grupo: 'ajustar', tab: 'ajustar', vista: vista.id });
      }
    } else if ((Array.isArray(pestana.funcion) ? pestana.funcion : [pestana.funcion]).some(disponible)) {
      items.push({ id: pestana.id, ...pestanaEn(pestana, plataforma), grupo: GRUPO_DE_PESTANA[pestana.id], tab: pestana.id });
    }
  }
  const orden = GRUPOS.map(g => g.id);
  return items.sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo));
}

// Ítem que corresponde a la sección activa (null si ninguno)
export function itemActivo(items: ItemNavegacion[], tab: TabId, vista: VistaAjuste): ItemNavegacion | null {
  return items.find(i => i.tab === tab && (i.vista === undefined || i.vista === vista)) ?? null;
}

// Dirección de un ítem dentro de la app
export function destinoDe(item: Pick<ItemNavegacion, 'tab' | 'vista'>): string {
  return `/dashboard?tab=${item.tab}${item.vista ? `&vista=${item.vista}` : ''}`;
}

// Nombre de las pantallas que no son secciones del dashboard
const TITULOS_DE_RUTA: Record<string, string> = {
  '/configuracion': 'Configuración',
  '/bienvenida': 'Primeros pasos',
  '/auth': 'Acceso',
  '/restablecer': 'Contraseña nueva',
  '/admin': 'Administración'
};

// Título de la pantalla actual, para la barra de título y, en la web, la pestaña del navegador
// ('' si no tiene uno propio)
export function tituloDePantalla(ruta: string, tab: TabId, vista: VistaAjuste, items: ItemNavegacion[]): string {
  const limpia = ruta.replace(/\/+$/, '') || '/';
  if (limpia === '/dashboard') return itemActivo(items, tab, vista)?.label ?? '';
  return TITULOS_DE_RUTA[limpia] ?? '';
}

// Título de la ventana: "Sección · MixxMatch", o solo "MixxMatch"
export function tituloDeVentana(pantalla: string): string {
  return pantalla ? `${pantalla} · MixxMatch` : 'MixxMatch';
}
