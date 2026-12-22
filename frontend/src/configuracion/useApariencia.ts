// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: APLICAR LA APARIENCIA
// Lleva a toda la app los ajustes de apariencia que no son el tema: tamaño de la interfaz,
// densidad y animaciones. Lo usa el envoltorio común de las rutas (routes.tsx).
// =========================================================================

import { useEffect } from 'react';
import { puenteEscritorio } from '../plataforma/plataforma';
import { almacen } from './almacen';
import { usePreferencia } from './usePreferencias';

// Tamaño base del texto (styles/theme.css) y espaciado del modo compacto (el normal es 0.25rem)
const TEXTO_BASE_PX = 16;
const ESPACIADO_COMPACTO = '0.21rem';

// Aplica el tamaño, la densidad y las animaciones elegidas. Devuelve cómo tratar las animaciones
// de motion: 'user' (como diga el sistema), 'always' (reducidas) o 'never' (completas).
export function useApariencia(): 'user' | 'always' | 'never' {
  const [escala] = usePreferencia<number>('apariencia.escala');
  const [densidad] = usePreferencia<string>('apariencia.densidad');
  const [movimiento] = usePreferencia<string>('apariencia.movimiento');

  // Tamaño: en la app de escritorio lo aplica la ventana entera (zoom); en la web, el tamaño base
  // del texto, del que dependen las medidas de la interfaz
  useEffect(() => {
    if (puenteEscritorio()) return;
    document.documentElement.style.fontSize = escala === 100 ? '' : `${(TEXTO_BASE_PX * escala) / 100}px`;
  }, [escala]);

  // Densidad: todos los espaciados salen de una sola variable
  useEffect(() => {
    if (densidad === 'compacta') document.documentElement.style.setProperty('--spacing', ESPACIADO_COMPACTO);
    else document.documentElement.style.removeProperty('--spacing');
  }, [densidad]);

  // Animaciones de CSS (las de motion las maneja MotionConfig con lo que devuelve este hook)
  useEffect(() => {
    document.documentElement.classList.toggle('reducir-movimiento', movimiento === 'reducir');
  }, [movimiento]);

  return movimiento === 'reducir' ? 'always' : movimiento === 'completo' ? 'never' : 'user';
}

// Cómo desplazar la página al saltar a una sección: suave, salvo que se reduzcan las animaciones
// (en los ajustes o, con "como el sistema", en el sistema)
export function comoDesplazar(): ScrollBehavior {
  const movimiento = almacen.valor('apariencia.movimiento');
  if (movimiento === 'reducir') return 'auto';
  if (movimiento === 'completo') return 'smooth';
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

// Cómo dibujar los gráficos según los ajustes: si llevan rejilla y por cuánto multiplicar el grosor
export function useGraficos(): { rejilla: boolean; grosor: number } {
  const [rejilla] = usePreferencia<boolean>('graficos.rejilla');
  const [grosor] = usePreferencia<string>('graficos.grosor');
  return { rejilla, grosor: grosor === 'fino' ? 0.6 : grosor === 'grueso' ? 1.5 : 1 };
}
