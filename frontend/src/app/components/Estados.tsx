// =========================================================================
// MIXXMATCH FRONTEND - ESTADOS VACÍOS, DE CARGA Y AVISOS
// Piezas compartidas para cuando una pantalla no tiene qué mostrar todavía:
//  - EstadoVacio: tarjeta con ícono, título, explicación y acciones (nada cargado, falta instalar algo).
//  - Esqueleto y EsqueletoSeccion: bloques que ocupan el lugar del contenido mientras se descarga.
//  - Aviso: franja con un mensaje de atención o de error dentro de una pantalla (más suave en los
//    temas oscuros).
// =========================================================================

import React from 'react';
import { AlertTriangle, type LucideIcon } from 'lucide-react';
import { cn } from './ui/utils';

interface EstadoVacioProps {
  icono: LucideIcon;
  titulo: string;
  detalle?: React.ReactNode;
  // Acciones para seguir (botones o links)
  children?: React.ReactNode;
  // 'tarjeta' ocupa su propia tarjeta; 'interno' va adentro de una tarjeta que ya existe
  variante?: 'tarjeta' | 'interno';
  testId?: string;
}

// Tarjeta para cuando no hay nada que mostrar, con el camino para seguir
export function EstadoVacio({ icono: Icono, titulo, detalle, children, variante = 'tarjeta', testId }: EstadoVacioProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'text-center space-y-3',
        variante === 'tarjeta' ? 'p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm' : 'py-4'
      )}
    >
      <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center">
        <Icono className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-lg font-extrabold text-[var(--c-text)]">{titulo}</h3>
      {detalle && <p className="text-sm font-medium text-[var(--c-text-muted)] max-w-md mx-auto leading-relaxed">{detalle}</p>}
      {children && <div className="flex flex-wrap items-center justify-center gap-3 pt-1">{children}</div>}
    </div>
  );
}

// Bloque que ocupa el lugar de un contenido que todavía no llegó
export function Esqueleto({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('rounded-2xl bg-[var(--c-card-bg-hover)] border border-[var(--c-border)] animate-pulse motion-reduce:animate-none', className)} />;
}

// Lugar de una sección entera mientras se descarga: título, bajada y tarjetas
export function EsqueletoSeccion() {
  return (
    <div role="status" aria-label="Cargando" data-testid="cargando-seccion" className="space-y-8">
      <div className="space-y-3">
        <Esqueleto className="h-8 w-64" />
        <Esqueleto className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Esqueleto className="h-64 rounded-[2.5rem] lg:col-span-2" />
        <Esqueleto className="h-64 rounded-[2.5rem]" />
      </div>
      <Esqueleto className="h-40 rounded-[2.5rem]" />
    </div>
  );
}

interface AvisoProps {
  // 'atencion' para algo que conviene resolver; 'error' para algo que falló
  tono?: 'atencion' | 'error';
  children: React.ReactNode;
  testId?: string;
}

// Franja con un mensaje de atención o de error
export function Aviso({ tono = 'atencion', children, testId }: AvisoProps) {
  return (
    <div
      role={tono === 'error' ? 'alert' : 'status'}
      data-testid={testId}
      className={cn(
        'p-4 rounded-2xl border text-xs font-semibold leading-relaxed flex items-start gap-2',
        tono === 'error'
          ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200'
          : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200'
      )}
    >
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
