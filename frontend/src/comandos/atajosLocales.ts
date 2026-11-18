// =========================================================================
// MIXXMATCH FRONTEND - ATAJOS DE TECLADO DENTRO DE LA APP
// Qué tecla hace qué con la ventana al frente (no son los atajos globales de la app de escritorio):
// abrir la paleta de comandos, ir a Configuración y, en la app, plegar la barra lateral e ir a una
// sección. Es un archivo chico a propósito: se carga al arrancar, y la paleta, recién al usarla.
// =========================================================================

import { type Plataforma } from '../plataforma/plataforma';

// Atajos de teclado dentro de la app (no son globales: funcionan con la ventana al frente)
export type AtajoLocal = { tipo: 'paleta' } | { tipo: 'configuracion' } | { tipo: 'plegar' } | { tipo: 'seccion'; indice: number };

// Lo mínimo de un evento de teclado
export interface Tecla {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * Qué atajo de la app corresponde a una tecla (null si ninguno).
 * Web y escritorio: Ctrl+K (paleta) y Ctrl+, (Configuración).
 * Solo escritorio: Ctrl+B (plegar la barra lateral) y Ctrl+1…9 (ir a una sección); en la web esas
 * teclas son del navegador (marcadores, pestañas) y no se tocan.
 * En macOS, Cmd hace de Ctrl.
 */
export function atajoLocal(e: Tecla, plataforma: Plataforma): AtajoLocal | null {
  const control = e.ctrlKey || e.metaKey;
  if (!control || e.altKey || e.shiftKey) return null;
  if (e.code === 'KeyK') return { tipo: 'paleta' };
  if (e.code === 'Comma' || e.key === ',') return { tipo: 'configuracion' };
  if (plataforma !== 'escritorio') return null;
  if (e.code === 'KeyB') return { tipo: 'plegar' };
  const digito = /^Digit([1-9])$/.exec(e.code);
  if (digito) return { tipo: 'seccion', indice: Number(digito[1]) - 1 };
  return null;
}
