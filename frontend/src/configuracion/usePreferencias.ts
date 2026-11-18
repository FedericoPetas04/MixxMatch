// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: HOOKS DE LOS AJUSTES
// usePreferencia('seccion.clave') devuelve el valor de un ajuste y la función para cambiarlo, y
// vuelve a dibujar el componente cuando cambia (desde Configuración, otra ventana o la bandeja).
// leerPreferencia sirve para tomar el valor una sola vez, por ejemplo como valor inicial de una
// pantalla.
// =========================================================================

import { useCallback, useSyncExternalStore } from 'react';
import { almacen } from './almacen';
import { type Preferencias, type Valor } from './definicion';

// Todos los ajustes
export function usePreferencias(): Preferencias {
  return useSyncExternalStore(almacen.suscribir, almacen.leer, almacen.leer);
}

// Valor de un ajuste y función para cambiarlo. El tipo lo indica quien lo usa, según el ajuste.
export function usePreferencia<T extends Valor>(ruta: string): [T, (valor: T) => Promise<void>] {
  const leer = useCallback(() => almacen.valor(ruta) as T, [ruta]);
  const valor = useSyncExternalStore(almacen.suscribir, leer, leer);
  const cambiar = useCallback((nuevo: T) => almacen.cambiar(ruta, nuevo), [ruta]);
  return [valor, cambiar];
}

// Valor actual de un ajuste, sin suscribirse (para valores iniciales)
export function leerPreferencia<T extends Valor>(ruta: string): T {
  return almacen.valor(ruta) as T;
}
