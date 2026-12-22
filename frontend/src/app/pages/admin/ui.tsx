// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: PIEZAS VISUALES COMPARTIDAS
// Clases de inputs y etiquetas, tarjeta y título, con la misma estética que el dashboard.
// =========================================================================

import React from 'react';
import { cn } from '../../components/ui/utils';

export const CLASE_INPUT = 'w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors';
export const CLASE_LABEL = 'text-[10px] font-bold text-[var(--c-text-muted)] uppercase tracking-wider block mb-1';
export const BOTON_PRIMARIO = 'px-5 py-2.5 rounded-xl font-extrabold text-xs text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-md hover:scale-[1.02] transition-all disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2';
export const BOTON_SECUNDARIO = 'px-4 py-2.5 rounded-xl font-bold text-xs bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50 flex items-center justify-center gap-2';
export const BOTON_PELIGRO = 'px-4 py-2.5 rounded-xl font-extrabold text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors disabled:opacity-50 flex items-center justify-center gap-2';

// Contenedor con el borde y el redondeo de la app
export function Tarjeta({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('p-6 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm', className)}>
      {children}
    </div>
  );
}

// Título de sección con ícono
export function Titulo({ icono: Icono, children, extra }: { icono: React.ComponentType<{ className?: string }>; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 className="text-base font-extrabold flex items-center gap-2">
        <Icono className="w-5 h-5 text-[var(--c-primary)]" /> {children}
      </h2>
      {extra}
    </div>
  );
}

// Botón de borrado en dos pasos: el primer clic pide confirmación
export function BotonBorrar({ onConfirmar, disabled, texto = 'Borrar' }: { onConfirmar: () => void; disabled?: boolean; texto?: string }) {
  const [confirmando, setConfirmando] = React.useState(false);
  React.useEffect(() => {
    if (!confirmando) return;
    const t = setTimeout(() => setConfirmando(false), 4000);
    return () => clearTimeout(t);
  }, [confirmando]);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => (confirmando ? (setConfirmando(false), onConfirmar()) : setConfirmando(true))}
      className={confirmando ? cn(BOTON_PELIGRO, 'bg-rose-600 text-white hover:bg-rose-700') : BOTON_PELIGRO}
    >
      {confirmando ? 'Confirmar: no se puede deshacer' : texto}
    </button>
  );
}
