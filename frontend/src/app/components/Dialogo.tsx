// =========================================================================
// MIXXMATCH FRONTEND - VENTANA DE DIÁLOGO
// Marco común de los modales (ficha y comparador de equipos, Recomendador, Mi cuenta, Mis setups,
// equipo propio, perfil de EQ nuevo y vista previa del EQ): un fondo oscurecido que tapa toda la
// ventana y una caja con la estética de la app y el botón de cerrar arriba a la derecha.
// Se dibuja en la capa de diálogos del proveedor de temas: lleva los colores del tema y ningún
// margen ni desplazamiento de la página lo corre. Escape (y, si se quiere, un clic en el fondo) lo
// cierra; mientras está abierto el foco no sale de la caja y al cerrarse vuelve a donde estaba.
// =========================================================================

import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from './ui/utils';
import { useFocoAtrapado } from './teclado';
import { useCapaDialogos } from './ThemeProvider';

interface PropsDialogo {
  // Nombre del diálogo para los lectores de pantalla (o idTitulo, si tiene un título visible con id)
  etiqueta?: string;
  idTitulo?: string;
  onCerrar: () => void;
  children: React.ReactNode;
  // Ancho máximo de la caja (clase de Tailwind)
  ancho?: string;
  className?: string;
  // Un clic en el fondo cierra. Los formularios lo apagan para no perder lo escrito.
  cerrarAlTocarFondo?: boolean;
  // Elemento que recibe el foco al abrir (por defecto, la caja: Tab sigue por su primer control)
  focoInicial?: React.RefObject<HTMLElement | null>;
  testId?: string;
}

// Ventana modal con fondo, caja y botón de cerrar
export function Dialogo({ etiqueta, idTitulo, onCerrar, children, ancho = 'max-w-xl', className, cerrarAlTocarFondo = true, focoInicial, testId }: PropsDialogo) {
  const caja = useRef<HTMLDivElement>(null);
  const capa = useCapaDialogos();
  useFocoAtrapado(true, caja, onCerrar, focoInicial ?? caja);

  const dialogo = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onMouseDown={e => { if (cerrarAlTocarFondo && e.target === e.currentTarget) onCerrar(); }}
    >
      <motion.div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-label={idTitulo ? undefined : etiqueta}
        aria-labelledby={idTitulo}
        tabIndex={-1}
        data-testid={testId}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className={cn(
          'w-full max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6 outline-none',
          ancho,
          className
        )}
      >
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text-muted)] hover:text-[var(--c-text)] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        {children}
      </motion.div>
    </div>
  );

  return capa ? createPortal(dialogo, capa) : dialogo;
}
