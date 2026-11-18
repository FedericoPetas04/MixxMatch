// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - BARRA LATERAL DE NAVEGACIÓN
// Reemplaza a las pestañas de la web en la app de escritorio: las secciones agrupadas (navegacion.ts),
// el Recomendador y, abajo, la cuenta y Configuración. Se pliega a solo íconos y recuerda cómo quedó.
// =========================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ChevronUp, LogOut, PanelLeftClose, PanelLeftOpen, Shield, SlidersHorizontal, User, Wand2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../app/components/ui/utils';
import { type DatosDashboard } from '../app/pages/dashboard/useDashboard';
import { funcionDisponible } from '../plataforma/funciones';
import { GRUPOS, destinoDe, itemActivo, type ItemNavegacion } from './navegacion';

interface Props {
  d: DatosDashboard;
  items: ItemNavegacion[];
  // true en la pantalla de Configuración: ninguna sección queda marcada
  enConfiguracion?: boolean;
  plegada: boolean;
  // Sin esta función la barra no se puede desplegar (la ventana es angosta para los nombres)
  onPlegar?: (plegada: boolean) => void;
}

const CLASE_ITEM = 'w-full flex items-center gap-3 rounded-xl text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';
const CLASE_OPCION = 'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left';

// La cuenta, al pie de la barra: menú con Mi Cuenta y Cerrar sesión, o el acceso si no hay sesión
function Cuenta({ d, plegada }: { d: DatosDashboard; plegada: boolean }) {
  const { usuario } = d;
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);

  // El menú se cierra al hacer clic afuera o con Escape
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    };
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTeclear);
    };
  }, [abierto]);

  if (!usuario) {
    return (
      <Link
        to="/auth"
        aria-label="Iniciar sesión"
        title="Sin cuenta, el EQ del sistema funciona igual. Tu inventario y tus perfiles propios se guardan con una cuenta."
        className={cn(
          'flex items-center justify-center gap-2 rounded-full text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary)] hover:text-white transition-all shadow-sm',
          plegada ? 'w-10 h-10 mx-auto' : 'px-4 py-2.5'
        )}
      >
        <User className="w-4 h-4" aria-hidden="true" /> {!plegada && 'Iniciar sesión'}
      </Link>
    );
  }

  return (
    <div className="relative" ref={contenedor}>
      <button
        type="button"
        onClick={() => setAbierto(v => !v)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={`Cuenta de ${usuario.username}`}
        title={plegada ? usuario.username : undefined}
        className={cn(
          'w-full flex items-center gap-2.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] shadow-sm transition-all text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]',
          plegada ? 'p-1.5 justify-center' : 'p-2 pr-3'
        )}
      >
        <span className="w-7 h-7 rounded-full bg-linear-to-br from-[var(--c-secondary)] to-[var(--c-primary)] flex items-center justify-center text-white text-xs font-black shadow-inner shrink-0">
          {usuario.username.charAt(0).toUpperCase()}
        </span>
        {!plegada && (
          <>
            <span className="flex-1 min-w-0 truncate text-left text-[var(--c-text)]">{usuario.username}</span>
            <ChevronUp className={cn('w-3.5 h-3.5 text-[var(--c-text-muted)] transition-transform', abierto && 'rotate-180')} aria-hidden="true" />
          </>
        )}
      </button>

      <AnimatePresence>
        {abierto && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            className="absolute left-0 bottom-full mb-2 w-56 p-2 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] shadow-xl z-50 space-y-1"
          >
            <div className="px-3 py-2 border-b border-[var(--c-border)] mb-1 select-text">
              <p className="text-xs font-black text-[var(--c-text)] truncate">{usuario.username}</p>
              <p className="text-[10px] text-[var(--c-text-muted)] truncate">{usuario.email}</p>
            </div>
            <button role="menuitem" onClick={() => { setAbierto(false); d.setIsProfileModalOpen(true); }} className={CLASE_OPCION}>
              <User className="w-4 h-4 text-[var(--c-primary)]" aria-hidden="true" />
              <span>Mi Cuenta</span>
            </button>
            {usuario.role === 'admin' && (
              <Link role="menuitem" to="/admin" className={CLASE_OPCION}>
                <Shield className="w-4 h-4 text-[var(--c-secondary)]" aria-hidden="true" />
                <span>Administración</span>
              </Link>
            )}
            <button role="menuitem" onClick={d.handleLogout} className={cn(CLASE_OPCION, 'text-rose-600 hover:bg-rose-50')}>
              <LogOut className="w-4 h-4 text-rose-500" aria-hidden="true" />
              <span>Cerrar Sesión</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Barra lateral con las secciones de la app
export function BarraLateral({ d, items, enConfiguracion = false, plegada, onPlegar }: Props) {
  const activo = enConfiguracion ? null : itemActivo(items, d.activeTab, d.vistaAjuste);
  const ir = (item: ItemNavegacion) => d.navigate(destinoDe(item));

  return (
    <aside
      data-testid="barra-lateral"
      data-plegada={plegada}
      className={cn(
        'shrink-0 h-full flex flex-col border-r border-[var(--c-border)] bg-[var(--c-card-bg)] select-none transition-[width] duration-200 motion-reduce:transition-none',
        plegada ? 'w-[68px]' : 'w-60'
      )}
    >
      <nav aria-label="Secciones" className={cn('flex-1 min-h-0 overflow-y-auto py-3 space-y-3', plegada ? 'px-2.5' : 'px-3')}>
        {GRUPOS.map(grupo => {
          const delGrupo = items.filter(i => i.grupo === grupo.id);
          if (delGrupo.length === 0) return null;
          return (
            <div key={grupo.id} role="group" aria-label={grupo.titulo ?? 'Inicio'} className="space-y-1">
              {grupo.titulo && (plegada
                ? <div aria-hidden="true" className="h-px mx-2 mb-2 bg-[var(--c-border)]" />
                : <p className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-widest text-[var(--c-text-muted)]">{grupo.titulo}</p>)}
              {delGrupo.map(item => {
                const esActivo = item.id === activo?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => ir(item)}
                    aria-current={esActivo ? 'page' : undefined}
                    aria-label={item.label}
                    title={plegada ? item.label : undefined}
                    className={cn(
                      CLASE_ITEM,
                      plegada ? 'h-9 justify-center' : 'px-3 py-2 text-left',
                      esActivo
                        ? 'bg-[var(--c-primary)] text-white shadow-md'
                        : 'text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]'
                    )}
                  >
                    <item.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {!plegada && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className={cn('border-t border-[var(--c-border)] py-3 space-y-2', plegada ? 'px-2.5' : 'px-3')}>
        {funcionDisponible('recomendador') && (
          <button
            type="button"
            onClick={() => d.setIsWizardOpen(true)}
            aria-label="Recomendador"
            title={plegada ? 'Recomendador' : undefined}
            className={cn(
              'flex items-center justify-center gap-2 rounded-full text-xs font-black uppercase tracking-wider bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] text-white shadow-md hover:opacity-90 transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)]',
              plegada ? 'w-10 h-10 mx-auto' : 'w-full px-4 py-2.5'
            )}
          >
            <Wand2 className="w-4 h-4" aria-hidden="true" /> {!plegada && 'Recomendador'}
          </button>
        )}
        <Cuenta d={d} plegada={plegada} />
        <button
          type="button"
          onClick={() => d.navigate('/configuracion')}
          aria-current={enConfiguracion ? 'page' : undefined}
          aria-label="Configuración"
          title={plegada ? 'Configuración' : undefined}
          className={cn(
            CLASE_ITEM,
            plegada ? 'h-9 justify-center' : 'px-3 py-2',
            enConfiguracion ? 'bg-[var(--c-primary)] text-white shadow-md' : 'text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]'
          )}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!plegada && <span>Configuración</span>}
        </button>
        {onPlegar && <button
          type="button"
          onClick={() => onPlegar(!plegada)}
          aria-label={plegada ? 'Mostrar los nombres de las secciones' : 'Plegar la barra lateral'}
          aria-pressed={plegada}
          title={plegada ? 'Mostrar los nombres' : undefined}
          className={cn(CLASE_ITEM, 'text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]', plegada ? 'h-9 justify-center' : 'px-3 py-2')}
        >
          {plegada ? <PanelLeftOpen className="w-4 h-4" aria-hidden="true" /> : <PanelLeftClose className="w-4 h-4" aria-hidden="true" />}
          {!plegada && <span>Plegar</span>}
        </button>}
      </div>
    </aside>
  );
}
