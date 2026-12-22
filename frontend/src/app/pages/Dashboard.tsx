// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD (/dashboard)
// Disposición del dashboard: la barra lateral con la cadena y el inventario, el encabezado con las
// pestañas (Catálogo, Sinergia, Ajustar sonido, Fuentes Hi-Res y Panel DAC), el Recomendador y el
// menú del usuario. Los datos y las acciones salen de useDashboard; el contenido de cada pestaña, de
// SeccionActiva; los modales, de ModalesDashboard. La pestaña activa queda en la URL (?tab=, y en
// Ajustar sonido también ?vista=).
// =========================================================================

import React, { useState, useEffect, useRef } from 'react';
import { Wand2, X, User, LogOut, ChevronDown, Shield, ListMusic, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { Toaster } from 'sonner';
import { cn } from '../components/ui/utils';
import { InventorySidebar } from './dashboard/InventorySidebar';
import { funcionDisponible } from '../../plataforma/funciones';
import { PESTANAS_VISIBLES } from './dashboard/secciones';
import { useDashboard } from './dashboard/useDashboard';
import { SeccionActiva } from './dashboard/SeccionActiva';
import { ModalesDashboard } from './dashboard/ModalesDashboard';
import { Pestanas, propsDePanel } from '../components/Pestanas';
import { useFocoAtrapado, useMenuDesplegable } from '../components/teclado';

// =========================================================================
// COMPONENTE PRINCIPAL
// =========================================================================
export function Dashboard() {
  const d = useDashboard();
  const { usuario, activeTab, setActiveTab } = d;

  // Celular: panel desplegable con la cadena y el inventario
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const botonMenuUsuario = useRef<HTMLButtonElement>(null);
  const itemsMenuUsuario = useRef<HTMLDivElement>(null);
  const panelCadena = useRef<HTMLDivElement>(null);
  const cerrarPanelCadena = useRef<HTMLButtonElement>(null);

  // Teclado: el menú de usuario se recorre con flechas y el panel del celular guarda el foco;
  // los dos se cierran con Escape
  useMenuDesplegable(isUserMenuOpen, () => setIsUserMenuOpen(false), botonMenuUsuario, itemsMenuUsuario);
  useFocoAtrapado(isSidebarOpen, panelCadena, () => setIsSidebarOpen(false), cerrarPanelCadena);

  // Menú de usuario: se cierra al hacer clic afuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const sidebar = (
    <InventorySidebar
      catalog={d.catalog}
      inventory={d.inventory}
      selectedHpId={d.selectedHpId}
      selectedSrcId={d.selectedSrcId}
      selectedAmpId={d.selectedAmpId}
      sinFuente={d.cadenaSinFuente}
      eqActivo={d.eqActivo}
      setups={d.setups}
      activeSetupId={d.activeSetup?.id}
      onCambiarSetup={usuario ? (id) => { const s = d.setups.find(x => x.id === id); if (s) d.activarSetup(s).catch(() => {}); } : undefined}
      onGestionarSetups={usuario ? () => { setIsSidebarOpen(false); d.setIsSetupsOpen(true); } : undefined}
      sinGuardar={d.cadenaSinGuardar}
      onGuardarCadena={d.guardarCadenaActiva}
      deEjemplo={d.cadenaDeEjemplo}
      enCadena={d.enCadena}
      cargando={!d.inventarioCargado}
      onUsar={d.usarEnCadena}
      onIrAlCatalogo={() => { setIsSidebarOpen(false); setActiveTab('catalog'); }}
      onAbrirRecomendador={() => { setIsSidebarOpen(false); d.setIsWizardOpen(true); }}
    />
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--c-bg)] relative">
      <Toaster position="bottom-right" richColors />

      {/* Con teclado, el primer Tab ofrece saltar la barra lateral y el encabezado (solo se ve con el foco) */}
      <a
        href="#contenido"
        onClick={e => { e.preventDefault(); document.getElementById('contenido')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-full focus:bg-[var(--c-primary-solid)] focus:text-[var(--c-on-primary)] focus:text-xs focus:font-extrabold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[var(--c-primary-dark)]"
      >
        Saltar al contenido
      </a>

      {/* Escritorio y tablet: barra lateral fija. Celular: panel desplegable con el botón "Mi cadena" */}
      <div className="hidden md:flex">{sidebar}</div>
      <AnimatePresence>
        {isSidebarOpen && (
          <div ref={panelCadena} className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Cadena e inventario">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsSidebarOpen(false)} />
            <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.25 }} className="absolute inset-y-0 left-0 w-[85%] max-w-xs shadow-2xl">
              {sidebar}
              <button
                ref={cerrarPanelCadena}
                onClick={() => setIsSidebarOpen(false)}
                aria-label="Cerrar panel"
                className="absolute top-5 right-4 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <header className="px-4 md:px-8 py-3 md:py-4 border-b border-[var(--c-border)] bg-[var(--c-header-bg)] backdrop-blur-md sticky top-0 z-20 flex flex-wrap 2xl:flex-nowrap items-center justify-between gap-3 2xl:gap-4">
          {/* Hasta 1536 px las pestañas van en su propia fila, para que se vean todas */}
          <Pestanas
            como="nav"
            prefijo="dashboard"
            etiqueta="Secciones del dashboard"
            pestanas={PESTANAS_VISIBLES}
            activa={activeTab}
            alElegir={setActiveTab}
            className="order-2 2xl:order-1 w-full 2xl:w-auto flex gap-2 overflow-x-auto hide-scrollbar py-1"
            clase={elegida => cn(
              "flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs transition-all whitespace-nowrap",
              elegida
                ? "bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md"
                : "bg-transparent text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]"
            )}
          />

          <div className="order-1 2xl:order-2 w-full 2xl:w-auto flex items-center justify-between md:justify-end gap-3 shrink-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden flex items-center gap-2 px-3 py-2 rounded-full text-xs font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm"
            >
              <ListMusic className="w-4 h-4 text-[var(--c-primary)]" /> Mi cadena
            </button>

            <div className="flex items-center gap-3">
              {funcionDisponible('recomendador') && (
                <button
                  onClick={() => d.setIsWizardOpen(true)}
                  aria-label="Recomendador"
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:scale-105 transition-all"
                >
                  <Wand2 className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Recomendador</span>
                </button>
              )}

              {usuario ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    ref={botonMenuUsuario}
                    onClick={() => setIsUserMenuOpen(prev => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={isUserMenuOpen}
                    aria-label={`Menú de ${usuario.username}`}
                    className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] shadow-sm transition-all text-xs font-bold"
                  >
                    <div className="w-7 h-7 rounded-full bg-linear-to-br from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] flex items-center justify-center text-[var(--c-on-primary)] text-xs font-black shadow-inner">
                      {usuario.username.charAt(0).toUpperCase()}
                    </div>
                    <span className="hidden sm:inline max-w-[100px] truncate text-[var(--c-text)]">{usuario.username}</span>
                    <ChevronDown className={cn("w-3.5 h-3.5 text-[var(--c-text-muted)] transition-transform", isUserMenuOpen && "rotate-180")} />
                  </button>

                  <AnimatePresence>
                    {isUserMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        className="absolute right-0 mt-2 w-56 p-2 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-xl z-50 space-y-1"
                      >
                        <div className="px-3 py-2 border-b border-[var(--c-border)] mb-1">
                          <p className="text-xs font-black text-[var(--c-text)] truncate">{usuario.username}</p>
                          <p className="text-[10px] text-[var(--c-text-muted)] truncate">{usuario.email}</p>
                        </div>

                        <div ref={itemsMenuUsuario} role="menu" aria-label="Cuenta" className="space-y-1">
                          <button
                            role="menuitem"
                            tabIndex={-1}
                            // El foco pasa al botón del menú: al cerrar Mi cuenta vuelve ahí
                            onClick={() => { setIsUserMenuOpen(false); botonMenuUsuario.current?.focus(); d.setIsProfileModalOpen(true); }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left"
                          >
                            <User className="w-4 h-4 text-[var(--c-primary)]" />
                            <span>Mi cuenta</span>
                          </button>

                          <Link
                            role="menuitem"
                            tabIndex={-1}
                            to="/configuracion"
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left"
                          >
                            <SlidersHorizontal className="w-4 h-4 text-[var(--c-primary)]" />
                            <span>Configuración</span>
                          </Link>

                          {usuario.role === 'admin' && (
                            <Link
                              role="menuitem"
                              tabIndex={-1}
                              to="/admin"
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left"
                            >
                              <Shield className="w-4 h-4 text-[var(--c-secondary)]" />
                              <span>Administración</span>
                            </Link>
                          )}

                          <button
                            role="menuitem"
                            tabIndex={-1}
                            onClick={d.handleLogout}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors text-left"
                          >
                            <LogOut className="w-4 h-4 text-rose-500" />
                            <span>Cerrar sesión</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  to="/auth"
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary-solid)] hover:text-[var(--c-on-primary)] transition-all shadow-sm"
                >
                  <User className="w-4 h-4" /> Iniciar sesión
                </Link>
              )}
            </div>
          </div>
        </header>

        <div id="contenido" tabIndex={-1} className="p-4 md:p-8 overflow-y-auto flex-1 outline-none">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="max-w-6xl mx-auto"
            {...propsDePanel('dashboard', activeTab)}
          >
            <SeccionActiva d={d} />
          </motion.div>
        </div>
      </main>

      <ModalesDashboard d={d} />
    </div>
  );
}
