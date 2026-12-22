// =========================================================================
// MIXXMATCH FRONTEND - TECLADO Y FOCO
// Piezas para manejar con teclado las listas de pestañas, los menús desplegables y los paneles
// que se abren encima del contenido: qué elemento sigue con cada flecha, un menú que se recorre con
// flechas y se cierra con Escape, y un panel que guarda el foco adentro mientras está abierto.
// Con varios paneles abiertos a la vez (un diálogo de confirmación encima de un modal), solo el de
// más arriba atiende el teclado.
// =========================================================================

import { useEffect, useRef, type RefObject } from 'react';

// Sentido de una lista: las pestañas van en fila (flechas izquierda y derecha) y los menús en
// columna (flechas arriba y abajo)
export type Orientacion = 'horizontal' | 'vertical';

/**
 * Índice al que lleva una tecla en una lista de `total` elementos, dando la vuelta en los extremos.
 * Inicio y Fin van al primero y al último. Devuelve null si la tecla no mueve nada.
 *  actual: índice del elemento con foco (-1 si ninguno: la flecha de avance va al primero)
 */
export function indiceConTecla(actual: number, tecla: string, total: number, orientacion: Orientacion): number | null {
  if (total <= 0) return null;
  const avanzar = orientacion === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  const retroceder = orientacion === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  if (tecla === avanzar) return actual < 0 ? 0 : (actual + 1) % total;
  if (tecla === retroceder) return actual < 0 ? total - 1 : (actual - 1 + total) % total;
  return null;
}

// Paneles abiertos encima del contenido (modales, menús, la paleta de comandos, la confirmación),
// del primero que se abrió al último
const panelesAbiertos: object[] = [];

/**
 * Anota un panel recién abierto. arriba() dice si sigue siendo el último abierto (el único que
 * atiende Escape, Tab y las flechas) y cerrar() lo saca de la lista.
 */
export function anotarPanel(): { arriba: () => boolean; cerrar: () => void } {
  const panel = {};
  panelesAbiertos.push(panel);
  return {
    arriba: () => panelesAbiertos[panelesAbiertos.length - 1] === panel,
    cerrar: () => {
      const i = panelesAbiertos.indexOf(panel);
      if (i >= 0) panelesAbiertos.splice(i, 1);
    },
  };
}

// Lo que se puede enfocar con Tab dentro de un elemento (visible y habilitado)
const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function enfocablesDe(caja: HTMLElement): HTMLElement[] {
  return [...caja.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(e => e.getClientRects().length > 0);
}

/**
 * Menú desplegable con teclado (patrón "botón de menú"). Mientras está abierto: el foco pasa al
 * ítem marcado (aria-checked) o al primero, las flechas arriba y abajo, Inicio y Fin recorren los
 * ítems, Escape lo cierra y devuelve el foco al botón, y Tab lo cierra dejando seguir al foco.
 *  boton: botón que lo abre · menu: elemento con los ítems (role="menuitem…")
 */
export function useMenuDesplegable(abierto: boolean, cerrar: () => void, boton: RefObject<HTMLElement | null>, menu: RefObject<HTMLElement | null>): void {
  const cerrarActual = useRef(cerrar);
  cerrarActual.current = cerrar;

  useEffect(() => {
    if (!abierto) return;
    const panel = anotarPanel();
    const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const marcado = items().find(i => i.getAttribute('aria-checked') === 'true');
    (marcado ?? items()[0])?.focus();

    const alTeclear = (e: KeyboardEvent) => {
      // Con otro panel abierto encima (o la tecla ya atendida), el menú no hace nada
      if (e.defaultPrevented || !panel.arriba()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrarActual.current();
        boton.current?.focus();
        return;
      }
      if (e.key === 'Tab') {
        cerrarActual.current();
        return;
      }
      const lista = items();
      const actual = lista.indexOf(document.activeElement as HTMLElement);
      const siguiente = indiceConTecla(actual, e.key, lista.length, 'vertical');
      if (siguiente === null) return;
      e.preventDefault();
      lista[siguiente].focus();
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      panel.cerrar();
    };
  }, [abierto, boton, menu]);
}

/**
 * Panel que se abre encima del contenido (role="dialog"): al abrirse lleva el foco adentro
 * (a `inicial`, o al primer elemento enfocable), Tab y Mayús+Tab dan la vuelta sin salir del
 * panel, Escape lo cierra y, al cerrarse, el foco vuelve a donde estaba antes de abrirlo.
 * Mientras haya otro panel abierto encima, este no atiende el teclado.
 */
export function useFocoAtrapado(activo: boolean, caja: RefObject<HTMLElement | null>, alEscape: () => void, inicial?: RefObject<HTMLElement | null>): void {
  const alEscapeActual = useRef(alEscape);
  alEscapeActual.current = alEscape;

  useEffect(() => {
    if (!activo) return;
    const panel = anotarPanel();
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (inicial?.current ?? (caja.current && enfocablesDe(caja.current)[0]))?.focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !panel.arriba()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        alEscapeActual.current();
        return;
      }
      if (e.key !== 'Tab' || !caja.current) return;
      const lista = enfocablesDe(caja.current);
      if (!lista.length) return;
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const actual = document.activeElement;
      // Con el foco afuera o en la caja misma, Tab va al primero y Mayús+Tab al último
      if (!caja.current.contains(actual) || actual === caja.current) { e.preventDefault(); (e.shiftKey ? ultimo : primero).focus(); }
      else if (e.shiftKey && actual === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && actual === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      panel.cerrar();
      if (anterior?.isConnected) anterior.focus();
    };
  }, [activo, caja, inicial]);
}
