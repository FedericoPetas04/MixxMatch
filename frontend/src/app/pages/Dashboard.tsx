// =========================================================================
// MIXXMATCH - DASHBOARD PRINCIPAL (LABORATORIO DE AUDIO & CONTROL DSP)
// =========================================================================
import React, { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { Search, Settings2, BarChart2, Zap, FolderHeart, Wand2, X, Disc3, User, LogOut, ChevronDown, Shield, ListMusic } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { toast, Toaster } from 'sonner';
import { authService, type Usuario } from '../../services/authService';
import { catalogService, type CatalogItem } from '../../services/catalogService';
import { setupsService, type SetupUsuario } from '../../services/setupsService';
import { inventarioService } from '../../services/inventarioService';
import { cn } from '../components/ui/utils';
import { InventorySidebar } from './dashboard/InventorySidebar';
import { funcionDisponible, type IdFuncion } from '../../plataforma/funciones';
import { SoloEn } from '../../plataforma/SoloEn';

// Cada pestaña se carga bajo demanda para achicar el bundle inicial
const SynergyTab = lazy(() => import('./dashboard/SynergyTab').then(m => ({ default: m.SynergyTab })));
const CatalogTab = lazy(() => import('./dashboard/CatalogTab').then(m => ({ default: m.CatalogTab })));
const CurvesTab = lazy(() => import('./dashboard/CurvesTab').then(m => ({ default: m.CurvesTab })));
const SourcesTab = lazy(() => import('./dashboard/SourcesTab').then(m => ({ default: m.SourcesTab })));
const DesktopControlTab = lazy(() => import('./dashboard/DesktopControlTab').then(m => ({ default: m.DesktopControlTab })));
const ProfilesTab = lazy(() => import('./dashboard/ProfilesTab').then(m => ({ default: m.ProfilesTab })));
// Los modales solo se abren con un clic: se cargan aparte
const WizardModal = lazy(() => import('./dashboard/WizardModal').then(m => ({ default: m.WizardModal })));
const AccountModal = lazy(() => import('./dashboard/AccountModal').then(m => ({ default: m.AccountModal })));

type TabId = 'catalog' | 'synergy' | 'curves' | 'profiles' | 'sources' | 'desktop';

// Cada pestaña declara a qué función del registro pertenece: si la función no está
// disponible en esta plataforma (web o escritorio), la pestaña no se muestra
const PESTANAS: { id: TabId; label: string; icon: typeof Search; funcion: IdFuncion }[] = [
  { id: 'catalog', label: 'Catálogo', icon: Search, funcion: 'catalogo' },
  { id: 'synergy', label: 'Sinergia', icon: Zap, funcion: 'sinergia' },
  { id: 'curves', label: 'Curvas A/B', icon: BarChart2, funcion: 'curvas' },
  { id: 'profiles', label: 'Perfiles DSP', icon: FolderHeart, funcion: 'perfiles' },
  { id: 'sources', label: 'Fuentes Hi-Res', icon: Disc3, funcion: 'fuentesHiRes' },
  { id: 'desktop', label: 'Panel DAC', icon: Settings2, funcion: 'panelDac' }
];
const PESTANAS_VISIBLES = PESTANAS.filter(p => funcionDisponible(p.funcion));
const PESTANA_INICIAL: TabId = 'profiles';

// =========================================================================
// COMPONENTE PRINCIPAL
// =========================================================================
export function Dashboard() {
  // La pestaña activa vive en la URL (?tab=curves): se puede compartir el link y el botón "atrás" funciona
  const [searchParams, setSearchParams] = useSearchParams();
  const tabEnUrl = searchParams.get('tab') as TabId | null;
  const activeTab: TabId = PESTANAS_VISIBLES.some(p => p.id === tabEnUrl) ? tabEnUrl! : PESTANA_INICIAL;
  const setActiveTab = (tab: TabId) => setSearchParams({ tab });

  const [selectedHpId, setSelectedHpId] = useState<string | ''>('');
  const [selectedSrcId, setSelectedSrcId] = useState<string | ''>('');
  const [inventory, setInventory] = useState<string[]>([]);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [activeSetup, setActiveSetup] = useState<SetupUsuario | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // 1. Cargar catálogo
  useEffect(() => {
    const cargarCatalogoReal = async () => {
      try {
        setIsLoadingCatalog(true);
        const items = await catalogService.getAllCatalog();
        setCatalog(items);

        const primerHp = items.find(i => i.type === 'headphone');
        const primerSrc = items.find(i => i.type === 'source');
        if (primerHp) setSelectedHpId(primerHp.id);
        if (primerSrc) setSelectedSrcId(primerSrc.id);
      } catch {
        toast.error('No se pudo cargar el catálogo desde la base de datos');
      } finally {
        setIsLoadingCatalog(false);
      }
    };

    cargarCatalogoReal();
  }, []);

  // 2. Sesión activa
  useEffect(() => {
    setUsuario(authService.getUsuarioActual());

    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 3. Cargar el setup y el inventario guardados en la cuenta
  useEffect(() => {
    if (!usuario?.id || catalog.length === 0) return;
    const usuarioId = String(usuario.id);
    const existe = (id: string) => catalog.some(c => c.id === id);
    const tipoDe = (id: string) => catalog.find(c => c.id === id)?.type;

    const cargarDatosUsuario = async () => {
      let setupActivo: SetupUsuario | undefined;
      try {
        const setups = await setupsService.getSetups(usuarioId);
        setupActivo = setups.find(s => s.is_active) || setups[0];
        if (setupActivo) {
          setActiveSetup(setupActivo);
          setSelectedHpId(setupActivo.headphone.id);
          setSelectedSrcId(setupActivo.source.id);
        }
      } catch {
        console.warn('Sin setups previos para este usuario.');
      }

      try {
        const enBase = (await inventarioService.listar(usuarioId)).map(i => i.item_id);

        // Lo que falta en la base: el inventario que la versión anterior guardaba en el navegador
        // y los equipos del setup activo. Se suben una sola vez.
        const faltantes = [
          ...inventarioService.leerInventarioViejo(usuarioId),
          ...(setupActivo ? [setupActivo.headphone.id, setupActivo.source.id] : [])
        ].filter(id => existe(id) && !enBase.includes(id));
        const unicos = [...new Set(faltantes)];

        if (unicos.length > 0) {
          await inventarioService.sincronizar(
            usuarioId,
            unicos.filter(id => tipoDe(id) === 'headphone'),
            unicos.filter(id => tipoDe(id) === 'source')
          );
        }
        inventarioService.borrarInventarioViejo(usuarioId);
        setInventory([...new Set([...enBase, ...unicos])].filter(existe));
      } catch {
        toast.error('No se pudo cargar tu inventario');
      }
    };

    cargarDatosUsuario();
  }, [usuario, catalog]);

  const handleLogout = async () => {
    await authService.logout();
    toast.success('Sesión finalizada');
    navigate('/auth');
  };

  // Persiste la cadena auricular + fuente como setup activo del usuario
  const guardarSetup = useCallback(async (hpId: string, srcId: string) => {
    if (!usuario?.id) return;
    try {
      const hpItem = catalog.find(c => c.id === hpId);
      const srcItem = catalog.find(c => c.id === srcId);
      const nombreSetup = `${hpItem?.name || 'Auricular'} + ${srcItem?.name || 'DAC'}`.slice(0, 100);
      const datos = { headphone_id: hpId, source_id: srcId, setup_name: nombreSetup, is_active: true };

      if (activeSetup) {
        await setupsService.actualizarSetup(String(usuario.id), activeSetup.id, datos);
      } else {
        setActiveSetup(await setupsService.crearSetup(String(usuario.id), datos));
      }
    } catch {
      toast.error('No se pudo guardar el setup en tu cuenta');
    }
  }, [usuario, catalog, activeSetup]);

  const toggleInventory = async (id: string) => {
    const item = catalog.find(c => c.id === id);
    if (!item || !usuario?.id) return;
    const usuarioId = String(usuario.id);

    const exists = inventory.includes(id);
    const esDeLaCadena = id === selectedHpId || id === selectedSrcId;

    if (exists) {
      const restantes = inventory.filter(x => x !== id);

      // Si se quita un equipo de la cadena activa, se reemplaza por otro del mismo tipo del inventario
      // y se guarda el setup, para que la cadena y el setup de la cuenta no queden desincronizados
      const reemplazo = esDeLaCadena
        ? restantes.map(x => catalog.find(c => c.id === x)).find(c => c?.type === item.type)
        : undefined;
      if (esDeLaCadena && !reemplazo) {
        toast.info(`'${item.name}' es parte de tu cadena activa: agregá otro ${item.type === 'headphone' ? 'auricular' : 'DAC/fuente'} antes de quitarlo.`);
        return;
      }

      try {
        await inventarioService.quitar(usuarioId, item.type, id);
      } catch (e) {
        toast.error((e as Error).message);
        return;
      }
      setInventory(restantes);

      if (reemplazo) {
        const hpId = item.type === 'headphone' ? reemplazo.id : selectedHpId;
        const srcId = item.type === 'source' ? reemplazo.id : selectedSrcId;
        if (item.type === 'headphone') setSelectedHpId(reemplazo.id); else setSelectedSrcId(reemplazo.id);
        toast.info(`'${item.name}' quitado. Cadena activa: ${reemplazo.name}`);
        if (hpId && srcId) await guardarSetup(hpId, srcId);
      } else {
        toast.info(`'${item.name}' quitado del inventario`);
      }
      return;
    }

    try {
      await inventarioService.agregar(usuarioId, item.type, id);
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
    setInventory([...inventory, id]);
    toast.success(`'${item.name}' añadido al inventario`);

    const hpId = item.type === 'headphone' ? item.id : selectedHpId;
    const srcId = item.type === 'source' ? item.id : selectedSrcId;
    if (item.type === 'headphone') setSelectedHpId(item.id);
    if (item.type === 'source') setSelectedSrcId(item.id);
    if (hpId && srcId) await guardarSetup(hpId, srcId);
  };

  const handleApplyRecommendation = async (hpId: string, srcId: string) => {
    setSelectedHpId(hpId);
    setSelectedSrcId(srcId);
    const nuevos = [hpId, srcId].filter(id => !inventory.includes(id));
    if (usuario?.id && nuevos.length > 0) {
      try {
        await inventarioService.sincronizar(
          String(usuario.id),
          nuevos.filter(id => id === hpId),
          nuevos.filter(id => id === srcId)
        );
        setInventory([...inventory, ...nuevos]);
      } catch {
        toast.error('No se pudo agregar la recomendación a tu inventario');
      }
    }
    setActiveTab('synergy');
    toast.success('Cadena recomendada cargada');
    await guardarSetup(hpId, srcId);
  };

  const sidebar = (
    <InventorySidebar
      catalog={catalog}
      inventory={inventory}
      selectedHpId={selectedHpId}
      selectedSrcId={selectedSrcId}
    />
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--c-bg)] relative">
      <Toaster position="bottom-right" richColors />

      {/* Escritorio y tablet: barra lateral fija. Celular: panel desplegable con el botón "Mi cadena" */}
      <div className="hidden md:flex">{sidebar}</div>
      <AnimatePresence>
        {isSidebarOpen && (
          <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Cadena e inventario">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsSidebarOpen(false)} />
            <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.25 }} className="absolute inset-y-0 left-0 w-[85%] max-w-xs shadow-2xl">
              {sidebar}
              <button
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
        <header className="px-4 md:px-8 py-3 md:py-4 border-b border-[var(--c-border)] bg-[var(--c-header-bg)] backdrop-blur-md sticky top-0 z-20 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3 xl:gap-4">
          {/* Hasta 1280 px las pestañas van en su propia fila, para que se vean todas */}
          <nav role="tablist" aria-label="Secciones del dashboard" className="order-2 xl:order-1 w-full xl:w-auto flex gap-2 overflow-x-auto hide-scrollbar py-1">
            {PESTANAS_VISIBLES.map(tab => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs transition-all whitespace-nowrap",
                  activeTab === tab.id
                    ? "bg-[var(--c-primary)] text-white shadow-md"
                    : "bg-transparent text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]"
                )}
              >
                <tab.icon className="w-4 h-4" aria-hidden="true" />
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="order-1 xl:order-2 w-full xl:w-auto flex items-center justify-between md:justify-end gap-3 shrink-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden flex items-center gap-2 px-3 py-2 rounded-full text-xs font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm"
            >
              <ListMusic className="w-4 h-4 text-[var(--c-primary)]" /> Mi cadena
            </button>

            <div className="flex items-center gap-3">
              {funcionDisponible('recomendador') && (
                <button
                  onClick={() => setIsWizardOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-[var(--c-secondary)] to-[var(--c-primary)] text-white shadow-md hover:scale-105 transition-all"
                >
                  <Wand2 className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Recomendador</span>
                </button>
              )}

              {usuario ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setIsUserMenuOpen(prev => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={isUserMenuOpen}
                    className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] shadow-sm transition-all text-xs font-bold"
                  >
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--c-secondary)] to-[var(--c-primary)] flex items-center justify-center text-white text-xs font-black shadow-inner">
                      {usuario.username.charAt(0).toUpperCase()}
                    </div>
                    <span className="hidden sm:inline max-w-[100px] truncate text-[var(--c-text)]">{usuario.username}</span>
                    <ChevronDown className={cn("w-3.5 h-3.5 text-[var(--c-text-muted)] transition-transform", isUserMenuOpen && "rotate-180")} />
                  </button>

                  <AnimatePresence>
                    {isUserMenuOpen && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        className="absolute right-0 mt-2 w-56 p-2 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-xl z-50 space-y-1"
                      >
                        <div className="px-3 py-2 border-b border-[var(--c-border)] mb-1">
                          <p className="text-xs font-black text-[var(--c-text)] truncate">{usuario.username}</p>
                          <p className="text-[10px] text-[var(--c-text-muted)] truncate">{usuario.email}</p>
                        </div>

                        <button
                          role="menuitem"
                          onClick={() => { setIsUserMenuOpen(false); setIsProfileModalOpen(true); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left"
                        >
                          <User className="w-4 h-4 text-[var(--c-primary)]" />
                          <span>Mi Cuenta</span>
                        </button>

                        {usuario.role === 'admin' && (
                          <Link
                            role="menuitem"
                            to="/admin"
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors text-left"
                          >
                            <Shield className="w-4 h-4 text-[var(--c-secondary)]" />
                            <span>Administración</span>
                          </Link>
                        )}

                        <button
                          role="menuitem"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors text-left"
                        >
                          <LogOut className="w-4 h-4 text-rose-500" />
                          <span>Cerrar Sesión</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  to="/auth"
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary)] hover:text-white transition-all shadow-sm"
                >
                  <User className="w-4 h-4" /> Iniciar Sesión
                </Link>
              )}
            </div>
          </div>
        </header>

        <div className="p-4 md:p-8 overflow-y-auto flex-1">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="max-w-6xl mx-auto"
            role="tabpanel"
          >
            <Suspense fallback={<p className="text-sm font-semibold text-[var(--c-text-muted)]">Cargando módulo...</p>}>
            {activeTab === 'synergy' && (
              <SynergyTab
                usuario={usuario}
                catalog={catalog}
                selectedHpId={selectedHpId} setSelectedHpId={setSelectedHpId}
                selectedSrcId={selectedSrcId} setSelectedSrcId={setSelectedSrcId}
              />
            )}

            {activeTab === 'catalog' && (
              <CatalogTab
                catalog={catalog}
                isLoading={isLoadingCatalog}
                inventory={inventory}
                toggleInventory={toggleInventory}
                selectedSrcId={selectedSrcId}
              />
            )}

            {activeTab === 'curves' && (
              <CurvesTab
                catalog={catalog}
                selectedHpId={selectedHpId}
              />
            )}

            {activeTab === 'profiles' && (
              <ProfilesTab
                usuario={usuario}
                catalog={catalog}
                selectedHpId={selectedHpId}
                setSelectedHpId={setSelectedHpId}
                selectedSrcId={selectedSrcId}
              />
            )}

            {activeTab === 'sources' && (
              <SourcesTab />
            )}

            {activeTab === 'desktop' && (
              <SoloEn funcion="panelDac">
                <DesktopControlTab
                  catalog={catalog}
                  inventory={inventory}
                  selectedSrcId={selectedSrcId}
                  setSelectedSrcId={setSelectedSrcId}
                />
              </SoloEn>
            )}
            </Suspense>
          </motion.div>
        </div>
      </main>

      <AnimatePresence>
        {isWizardOpen && (
          <Suspense fallback={null}>
            <WizardModal
              usuario={usuario}
              catalog={catalog}
              onClose={() => setIsWizardOpen(false)}
              onApply={handleApplyRecommendation}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isProfileModalOpen && usuario && (
          <Suspense fallback={null}>
            <AccountModal
              usuario={usuario}
              onClose={() => setIsProfileModalOpen(false)}
              onLogout={handleLogout}
              onCuentaEliminada={() => navigate('/')}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}
