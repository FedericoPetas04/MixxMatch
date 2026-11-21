// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑAS
// Lista de pestañas accesible (patrón de pestañas de WAI-ARIA) con el aspecto que le pasa cada
// pantalla: cada pestaña sabe qué panel controla, solo la elegida entra en el recorrido con Tab, y
// las flechas, Inicio y Fin pasan a otra pestaña y la eligen. El panel se marca con propsDePanel.
// La usan el dashboard, Ajustar sonido, Mi cuenta y la administración.
// =========================================================================

import React, { useRef } from 'react';
import { type LucideIcon } from 'lucide-react';
import { indiceConTecla } from './teclado';

// Una pestaña: identificador, texto e ícono
export interface Pestana<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

// Identificadores que unen cada pestaña con el panel
export const idDePestana = (prefijo: string, id: string) => `${prefijo}-pestana-${id}`;
export const idDePanel = (prefijo: string) => `${prefijo}-panel`;

// Atributos del panel que muestra la pestaña elegida
export function propsDePanel(prefijo: string, activa: string) {
  return { id: idDePanel(prefijo), role: 'tabpanel', 'aria-labelledby': idDePestana(prefijo, activa) } as const;
}

interface Props<T extends string> {
  pestanas: readonly Pestana<T>[];
  activa: T;
  alElegir: (id: T) => void;
  // Nombre de la lista para los lectores de pantalla
  etiqueta: string;
  // Prefijo de los identificadores (único en la página)
  prefijo: string;
  // Etiqueta de la lista: nav cuando es la navegación principal de la pantalla
  como?: 'nav' | 'div';
  className?: string;
  // Clases de cada pestaña según esté elegida o no
  clase: (elegida: boolean) => string;
  claseIcono?: string;
}

// Lista de pestañas con el teclado del patrón de WAI-ARIA (la pestaña se elige al llegar a ella)
export function Pestanas<T extends string>({ pestanas, activa, alElegir, etiqueta, prefijo, como = 'div', className, clase, claseIcono = 'w-4 h-4' }: Props<T>) {
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const Lista = como;
  // Si la elegida no está en la lista, la primera queda en el recorrido con Tab
  const hayElegida = pestanas.some(p => p.id === activa);

  const alTeclear = (e: React.KeyboardEvent) => {
    const actual = pestanas.findIndex(p => p.id === activa);
    const siguiente = indiceConTecla(actual, e.key, pestanas.length, 'horizontal');
    if (siguiente === null) return;
    e.preventDefault();
    alElegir(pestanas[siguiente].id);
    botones.current[siguiente]?.focus();
  };

  return (
    <Lista role="tablist" aria-label={etiqueta} className={className} onKeyDown={alTeclear}>
      {pestanas.map((p, i) => {
        const elegida = p.id === activa;
        return (
          <button
            key={p.id}
            ref={b => { botones.current[i] = b; }}
            type="button"
            role="tab"
            id={idDePestana(prefijo, p.id)}
            aria-selected={elegida}
            aria-controls={idDePanel(prefijo)}
            tabIndex={elegida || (!hayElegida && i === 0) ? 0 : -1}
            onClick={() => alElegir(p.id)}
            className={clase(elegida)}
          >
            <p.icon className={claseIcono} aria-hidden="true" /> {p.label}
          </button>
        );
      })}
    </Lista>
  );
}
