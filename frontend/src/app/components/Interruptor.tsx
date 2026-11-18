// =========================================================================
// MIXXMATCH FRONTEND - INTERRUPTOR
// Interruptor de encendido y apagado con el estilo de la app (role="switch").
// =========================================================================

import React from 'react';
import { cn } from './ui/utils';

interface InterruptorProps {
  activo: boolean;
  onCambiar: (valor: boolean) => void;
  // Nombre accesible del interruptor
  etiqueta: string;
  deshabilitado?: boolean;
}

// Interruptor con el estilo de la app
export function Interruptor({ activo, onCambiar, etiqueta, deshabilitado }: InterruptorProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={() => onCambiar(!activo)}
      className={cn(
        'w-12 h-6 rounded-full transition-colors relative border border-black/10 shadow-inner shrink-0 disabled:opacity-50 disabled:cursor-not-allowed',
        activo ? 'bg-[var(--c-primary)]' : 'bg-neutral-300'
      )}
    >
      <span className={cn('w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all shadow-md', activo ? 'right-0.5' : 'left-0.5')} />
    </button>
  );
}
