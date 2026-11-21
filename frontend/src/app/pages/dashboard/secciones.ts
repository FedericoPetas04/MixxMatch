// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: REGISTRO DE SECCIONES Y NAVEGACIÓN
// Las secciones del dashboard y las vistas de Ajustar sonido, cada una con la función del registro
// de plataformas a la que pertenece (ver plataforma/funciones.ts): si la función no está en esta
// plataforma, la sección no se muestra. En la web son las pestañas del encabezado; en la app de
// escritorio, los ítems de la barra lateral (escritorio/navegacion.ts), que suma Inicio. Una
// sección puede llamarse distinto en la app (el Panel DAC de la web es Dispositivos en la app).
// useSeccion lee y cambia la sección activa, que vive en la URL (?tab=, y en Ajustar sonido
// también ?vista=).
// =========================================================================

import { House, Search, Settings2, SlidersHorizontal, Zap, Disc3, FolderHeart, BarChart2, ShoppingBag, MonitorSpeaker, Speaker } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { funcionDisponible, type IdFuncion } from '../../../plataforma/funciones';
import { plataformaActual, type Plataforma } from '../../../plataforma/plataforma';
import { leerPreferencia } from '../../../configuracion/usePreferencias';

// Pestañas del dashboard y vistas de Ajustar sonido
export type TabId = 'inicio' | 'catalog' | 'synergy' | 'ajustar' | 'sources' | 'desktop';
export type VistaAjuste = 'ecualizar' | 'comparar' | 'probar' | 'sistema';

// Las vistas de Ajustar sonido (EQ del sistema solo aparece en la app de escritorio)
export const VISTAS_AJUSTE: { id: VistaAjuste; label: string; icon: typeof Search; funcion: IdFuncion }[] = [
  { id: 'ecualizar', label: 'Ecualizar', icon: FolderHeart, funcion: 'perfiles' },
  { id: 'comparar', label: 'Comparar curvas', icon: BarChart2, funcion: 'curvas' },
  { id: 'probar', label: 'Probá antes de comprar', icon: ShoppingBag, funcion: 'probarAntes' },
  { id: 'sistema', label: 'EQ del sistema', icon: MonitorSpeaker, funcion: 'aplicarEqSistema' }
];
export const VISTAS_VISIBLES = VISTAS_AJUSTE.filter(v => funcionDisponible(v.funcion));

// Una pestaña del dashboard. Con varias funciones se muestra si al menos una está disponible.
export interface Pestana {
  id: TabId;
  label: string;
  icon: typeof Search;
  funcion: IdFuncion | IdFuncion[];
  // Nombre e ícono en la app de escritorio, si cambian
  enEscritorio?: { label: string; icon: typeof Search };
}

export const PESTANAS: Pestana[] = [
  { id: 'inicio', label: 'Inicio', icon: House, funcion: 'inicioEscritorio' },
  { id: 'catalog', label: 'Catálogo', icon: Search, funcion: 'catalogo' },
  { id: 'synergy', label: 'Sinergia', icon: Zap, funcion: 'sinergia' },
  { id: 'ajustar', label: 'Ajustar sonido', icon: SlidersHorizontal, funcion: VISTAS_AJUSTE.map(v => v.funcion) },
  { id: 'sources', label: 'Fuentes Hi-Res', icon: Disc3, funcion: 'fuentesHiRes' },
  { id: 'desktop', label: 'Panel DAC', icon: Settings2, funcion: ['panelDac', 'dispositivos'], enEscritorio: { label: 'Dispositivos', icon: Speaker } }
];

// Nombre e ícono de una pestaña en la plataforma
export function pestanaEn(pestana: Pestana, plataforma: Plataforma): { label: string; icon: typeof Search } {
  return plataforma === 'escritorio' && pestana.enEscritorio ? pestana.enEscritorio : { label: pestana.label, icon: pestana.icon };
}

export const PESTANAS_VISIBLES = PESTANAS
  .filter(p => (Array.isArray(p.funcion) ? p.funcion : [p.funcion]).some(f => funcionDisponible(f)))
  .map(p => ({ ...p, ...pestanaEn(p, plataformaActual()) }));
// Sección que se abre sin ?tab=: Inicio en la app de escritorio, Ajustar sonido en la web
export const PESTANA_INICIAL: TabId = PESTANAS_VISIBLES.some(p => p.id === 'inicio') ? 'inicio' : 'ajustar';

// Sección y vista con las que se abre el dashboard sin ?tab=: la elegida en Configuración (General ›
// Sección de inicio) si está disponible en esta plataforma; si no, la predeterminada
export function seccionDeInicio(elegida: string): { tab: TabId; vista?: VistaAjuste } {
  if (VISTAS_VISIBLES.some(v => v.id === elegida)) return { tab: 'ajustar', vista: elegida as VistaAjuste };
  if (elegida !== 'ajustar' && PESTANAS_VISIBLES.some(p => p.id === elegida)) return { tab: elegida as TabId };
  return { tab: PESTANA_INICIAL };
}

// Dirección a la que lleva un enlace mixxmatch://abrir/seccion/<valor> (mismos valores que la
// sección de inicio, más Configuración); lo que no está en esta plataforma va a la sección inicial
export function rutaDeSeccion(valor: string): string {
  if (valor === 'configuracion') return '/configuracion';
  const { tab, vista } = seccionDeInicio(valor);
  return `/dashboard?tab=${tab}${vista ? `&vista=${vista}` : ''}`;
}

// Links viejos (?tab=curves / ?tab=profiles) de antes de unir las pestañas en "Ajustar sonido"
const TABS_VIEJAS: Record<string, VistaAjuste> = { curves: 'comparar', profiles: 'ecualizar' };

// Sección activa según la URL y funciones para cambiarla: se puede compartir el link y el botón
// "atrás" funciona
export function useSeccion() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabCruda = searchParams.get('tab') || '';
  const tabEnUrl = (TABS_VIEJAS[tabCruda] ? 'ajustar' : tabCruda) as TabId;
  const inicio = seccionDeInicio(leerPreferencia<string>('general.seccionInicial'));
  const tabValida = PESTANAS_VISIBLES.some(p => p.id === tabEnUrl);
  const activeTab: TabId = tabValida ? tabEnUrl : inicio.tab;
  const setActiveTab = (tab: TabId) => setSearchParams({ tab });

  const vistaEnUrl = (TABS_VIEJAS[tabCruda] || searchParams.get('vista')) as VistaAjuste;
  const vistaAjuste: VistaAjuste = VISTAS_VISIBLES.some(v => v.id === vistaEnUrl) ? vistaEnUrl : (!tabValida && inicio.vista) || VISTAS_VISIBLES[0].id;
  const setVistaAjuste = (vista: VistaAjuste) => setSearchParams({ tab: 'ajustar', vista });

  return { activeTab, setActiveTab, vistaAjuste, setVistaAjuste };
}
