// =========================================================================
// MIXXMATCH FRONTEND - DIÁLOGO DE CONFIRMACIÓN
// Reemplaza al window.confirm del navegador por un diálogo con la estética de la app.
//  - confirmar({ titulo, detalle, ... }) devuelve una promesa con true (aceptó) o false (canceló,
//    apretó Escape o hizo clic afuera).
//  - <AnfitrionConfirmar /> se monta una sola vez, dentro del proveedor de temas (routes.tsx), y es
//    quien dibuja el diálogo.
// El foco arranca en "Cancelar" (Enter no borra nada por accidente), no sale del diálogo mientras
// está abierto y al cerrar vuelve a donde estaba. Abierto encima de un modal, se queda con el
// teclado: Escape cierra solo la confirmación.
// =========================================================================

import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from './ui/utils';
import { anotarPanel } from './teclado';

// Qué se pregunta
export interface PedidoConfirmar {
  titulo: string;
  detalle?: string;
  // Texto del botón que confirma (por defecto, "Aceptar")
  confirmar?: string;
  cancelar?: string;
  // true cuando confirmar borra algo: el botón va en rojo
  peligro?: boolean;
}

type Pendiente = { pedido: PedidoConfirmar; resolver: (acepto: boolean) => void };

// El anfitrión montado (si hay uno) recibe los pedidos por acá
let mostrar: ((pendiente: Pendiente) => void) | null = null;

// Pide confirmación. Sin anfitrión montado usa el diálogo del navegador.
export function confirmar(pedido: PedidoConfirmar): Promise<boolean> {
  if (!mostrar) {
    return Promise.resolve(typeof window !== 'undefined' && window.confirm([pedido.titulo, pedido.detalle].filter(Boolean).join('\n\n')));
  }
  const anfitrion = mostrar;
  return new Promise(resolver => anfitrion({ pedido, resolver }));
}

const CLASE_BOTON = 'px-5 py-2.5 rounded-xl text-xs font-extrabold transition-opacity hover:opacity-90 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)]';

// El diálogo abierto: maneja el foco y el teclado
function Dialogo({ pedido, alResponder }: { pedido: PedidoConfirmar; alResponder: (acepto: boolean) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const botonCancelar = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idDetalle = useId();

  useEffect(() => {
    const panel = anotarPanel();
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    botonCancelar.current?.focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (!panel.arriba()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        alResponder(false);
        return;
      }
      if (e.key !== 'Tab' || !caja.current) return;
      // El foco da la vuelta entre los botones del diálogo
      const botones = [...caja.current.querySelectorAll<HTMLElement>('button')];
      const primero = botones[0];
      const ultimo = botones[botones.length - 1];
      const actual = document.activeElement;
      if (!caja.current.contains(actual)) { e.preventDefault(); primero.focus(); }
      else if (e.shiftKey && actual === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && actual === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', alTeclear, true);
    return () => {
      document.removeEventListener('keydown', alTeclear, true);
      panel.cerrar();
      if (anterior?.isConnected) anterior.focus();
    };
  }, [alResponder]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) alResponder(false); }}>
      <div
        ref={caja}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={pedido.detalle ? idDetalle : undefined}
        data-testid="confirmar"
        className="w-full max-w-md p-6 md:p-8 rounded-[2rem] bg-[var(--c-bg)] border border-[var(--c-border)] shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-4">
          <div className={cn(
            'w-11 h-11 rounded-2xl flex items-center justify-center shrink-0',
            pedido.peligro ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400' : 'bg-[var(--c-primary-light)] text-[var(--c-primary)]'
          )}>
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <h2 id={idTitulo} className="text-lg font-extrabold text-[var(--c-text)] leading-snug break-words">{pedido.titulo}</h2>
            {pedido.detalle && <p id={idDetalle} className="text-sm font-medium text-[var(--c-text-muted)] leading-relaxed">{pedido.detalle}</p>}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button ref={botonCancelar} type="button" onClick={() => alResponder(false)} className={cn(CLASE_BOTON, 'border border-[var(--c-border)] bg-[var(--c-card-bg)] text-[var(--c-text)]')}>
            {pedido.cancelar ?? 'Cancelar'}
          </button>
          <button type="button" onClick={() => alResponder(true)} className={cn(CLASE_BOTON, 'shadow-md', pedido.peligro ? 'bg-rose-600 text-white' : 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)]')}>
            {pedido.confirmar ?? 'Aceptar'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Dibuja el diálogo cuando alguien llama a confirmar()
export function AnfitrionConfirmar() {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const actual = useRef<Pendiente | null>(null);
  actual.current = pendiente;

  useEffect(() => {
    // Si llega un pedido con otro abierto, el anterior se da por cancelado
    const recibir = (nuevo: Pendiente) => {
      actual.current?.resolver(false);
      setPendiente(nuevo);
    };
    mostrar = recibir;
    return () => {
      if (mostrar === recibir) mostrar = null;
      actual.current?.resolver(false);
    };
  }, []);

  // Estable entre renders: el diálogo no vuelve a tomar el foco mientras está abierto
  const responder = useRef((acepto: boolean) => {
    actual.current?.resolver(acepto);
    setPendiente(null);
  }).current;

  if (!pendiente) return null;
  return <Dialogo pedido={pendiente.pedido} alResponder={responder} />;
}
