// =========================================================================
// MIXXMATCH FRONTEND - MOSTRAR SEGÚN LA PLATAFORMA
// <SoloEn funcion="..."> muestra su contenido solo si esa función está disponible en la plataforma
// actual (web o escritorio, ver funciones.ts); si no, un aviso o lo que se pase en "alternativa".
// =========================================================================

import React from 'react';
import { Monitor } from 'lucide-react';
import { funcionDisponible, FUNCIONES, type IdFuncion } from './funciones';

interface SoloEnProps {
  funcion: IdFuncion;
  children: React.ReactNode;
  // Qué mostrar cuando la función no está en esta plataforma. Por defecto, un aviso; null para no mostrar nada.
  alternativa?: React.ReactNode | null;
}

// Muestra su contenido solo si la función está disponible en la plataforma actual (ver funciones.ts)
export function SoloEn({ funcion, children, alternativa }: SoloEnProps) {
  if (funcionDisponible(funcion)) return <>{children}</>;
  if (alternativa !== undefined) return <>{alternativa}</>;

  return (
    <div className="p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm text-center space-y-3">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center">
        <Monitor className="w-6 h-6" />
      </div>
      <h3 className="text-lg font-extrabold">{FUNCIONES[funcion].nombre}</h3>
      <p className="text-sm font-medium text-[var(--c-text-muted)]">Disponible en la app de escritorio de MixxMatch.</p>
    </div>
  );
}
