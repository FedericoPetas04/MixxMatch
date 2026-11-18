// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - MINI VENTANA (/mini)
// Lo que se ve en la mini ventana de la app: el perfil que suena y la salida, el interruptor para
// comparar con y sin EQ, pasar al perfil anterior o siguiente (o elegir uno), volver a la app y
// cerrarla. Es una ventana aparte, chica y siempre visible; toda entera sirve para arrastrarla.
// Se actualiza sola con cada cambio (useEstadoApp).
// =========================================================================

import React, { useEffect } from 'react';
import { Activity, ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { Toaster } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { Interruptor } from '../app/components/Interruptor';
import { puenteEscritorio } from '../plataforma/plataforma';
import { useAccionNativa } from '../plataforma/salidas';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { textoPreamp } from './inicio';

const CLASE_BOTON = 'sin-arrastre p-1.5 rounded-lg text-[var(--c-text-muted)] hover:text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors disabled:opacity-40 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';

// Contenido de la mini ventana
export function MiniVentana() {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const { ocupado, ejecutar } = useAccionNativa();

  useEffect(() => { document.title = 'MixxMatch'; }, []);

  if (!puente) return <p className="p-4 text-xs font-semibold text-[var(--c-text-muted)]">La mini ventana es de la app de escritorio.</p>;

  const perfiles = estado?.perfiles ?? [];
  const posicion = estado ? perfiles.findIndex(p => p.id === estado.perfilActivo) : -1;
  const activo = posicion >= 0 ? perfiles[posicion] : null;
  const apoListo = Boolean(estado?.apo.disponible);
  // Perfil vecino dando la vuelta (sin EQ: el primero o el último)
  const vecino = (paso: 1 | -1) => {
    if (perfiles.length === 0) return null;
    const destino = posicion === -1 ? (paso === 1 ? 0 : perfiles.length - 1) : (posicion + paso + perfiles.length) % perfiles.length;
    return perfiles[destino].id;
  };
  const pasar = (paso: 1 | -1) => {
    const id = vecino(paso);
    if (id) ejecutar(() => puente.usarPerfilGuardado(id));
  };
  const puedePasar = apoListo && !ocupado && (perfiles.length > 1 || (perfiles.length === 1 && !activo));

  return (
    <div className="zona-arrastre h-screen flex flex-col bg-[var(--c-bg)] border border-[var(--c-border)] overflow-hidden" data-testid="mini-ventana">
      <Toaster position="top-center" richColors />
      <div className="flex items-center gap-2 pl-3 pr-1.5 pt-1.5">
        <Activity className="w-3.5 h-3.5 text-[var(--c-primary)]" aria-hidden="true" />
        <span className="flex-1 min-w-0 truncate text-[10px] font-bold uppercase tracking-widest text-[var(--c-text-muted)]" data-testid="mini-salida">
          {estado?.salidaActual ? estado.salidaActual.nombre : 'MixxMatch'}
        </span>
        <button type="button" onClick={() => { puente.ventana.mostrarPrincipal().catch(() => {}); }} aria-label="Abrir MixxMatch" title="Abrir MixxMatch" className={CLASE_BOTON}>
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => { puente.ventana.cerrarMini().catch(() => {}); }} aria-label="Cerrar la mini ventana" title="Cerrar" className={CLASE_BOTON}>
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center gap-1 px-1.5">
        <button type="button" onClick={() => pasar(-1)} disabled={!puedePasar} aria-label="Perfil anterior" title="Perfil anterior" className={CLASE_BOTON}>
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="flex-1 min-w-0 text-center">
          <p className="text-base font-extrabold text-[var(--c-text)] truncate" title={activo?.nombre} data-testid="mini-perfil">
            {!estado ? '…' : activo ? activo.nombre : 'Sin EQ'}
          </p>
          <p className="text-[11px] font-semibold text-[var(--c-text-muted)] truncate">
            {!estado ? ''
              : !apoListo ? 'Falta Equalizer APO'
              : !activo ? (perfiles.length === 0 ? 'Aplicá un EQ desde la app' : 'Elegí un perfil con las flechas')
              : `${estado.encendido ? 'Encendido' : 'Apagado para comparar'}${estado.preampDb !== null ? ` · preamp ${textoPreamp(estado.preampDb)}` : ''}`}
          </p>
        </div>
        <button type="button" onClick={() => pasar(1)} disabled={!puedePasar} aria-label="Perfil siguiente" title="Perfil siguiente" className={CLASE_BOTON}>
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center gap-2 px-3 pb-3">
        <select
          aria-label="Perfil que suena"
          value={estado?.perfilActivo ?? ''}
          disabled={!estado || !apoListo || ocupado}
          onChange={e => ejecutar(() => puente.usarPerfilGuardado(e.target.value || null))}
          className={cn('sin-arrastre flex-1 min-w-0 p-2 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer disabled:opacity-50')}
        >
          <option value="">Sin EQ</option>
          {perfiles.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        <span className="sin-arrastre flex items-center">
          <Interruptor
            etiqueta="EQ encendido"
            activo={Boolean(activo) && Boolean(estado?.encendido)}
            deshabilitado={!activo || !apoListo || ocupado}
            onCambiar={valor => ejecutar(() => puente.encenderEq(valor))}
          />
        </span>
      </div>
    </div>
  );
}
