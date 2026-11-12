// =========================================================================
// MIXXMATCH - DASHBOARD PRINCIPAL (LABORATORIO DE AUDIO & CONTROL DSP)
// =========================================================================
import React, { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { Search, Settings2, SlidersHorizontal, Zap, Wand2, X, Disc3, User, LogOut, ChevronDown, Shield, ListMusic } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { toast, Toaster } from 'sonner';
import { authService, type Usuario } from '../../services/authService';
import { catalogService, type CatalogItem } from '../../services/catalogService';
import { setupsService, type SetupUsuario } from '../../services/setupsService';
import { inventarioService } from '../../services/inventarioService';
import { equiposPropiosService, type TipoEquipo, type DatosAuricularPropio, type DatosFuentePropia } from '../../services/equiposPropiosService';
import { type Ambiente } from '../../services/cuentaService';
import { cn } from '../components/ui/utils';
import { InventorySidebar } from './dashboard/InventorySidebar';
import { funcionDisponible, type IdFuncion } from '../../plataforma/funciones';
import { SoloEn } from '../../plataforma/SoloEn';

// Cada pestaña se carga bajo demanda para achicar el bundle inicial
const SynergyTab = lazy(() => import('./dashboard/SynergyTab').then(m => ({ default: m.SynergyTab })));
const CatalogTab = lazy(() => import('./dashboard/CatalogTab').then(m => ({ default: m.CatalogTab })));
const AjustarSonidoTab = lazy(() => import('./dashboard/AjustarSonidoTab').then(m => ({ default: m.AjustarSonidoTab })));
const SourcesTab = lazy(() => import('./dashboard/SourcesTab').then(m => ({ default: m.SourcesTab })));
const DesktopControlTab = lazy(() => import('./dashboard/DesktopControlTab').then(m => ({ default: m.DesktopControlTab })));
// Los modales solo se abren con un clic: se cargan aparte
const WizardModal = lazy(() => import('./dashboard/WizardModal').then(m => ({ default: m.WizardModal })));
const AccountModal = lazy(() => import('./dashboard/AccountModal').then(m => ({ default: m.AccountModal })));
const SetupsModal = lazy(() => import('./dashboard/SetupsModal').then(m => ({ default: m.SetupsModal })));
const EquipoPropioModal = lazy(() => import('./dashboard/EquipoPropioModal').then(m => ({ default: m.EquipoPropioModal })));

type TabId = 'catalog' | 'synergy' | 'ajustar' | 'sources' | 'desktop';
type VistaAjuste = 'ecualizar' | 'comparar' | 'probar';
const VISTAS: VistaAjuste[] = ['ecualizar', 'comparar', 'probar'];
const VISTA_FUNCION: Record<VistaAjuste, IdFuncion> = { ecualizar: 'perfiles', comparar: 'curvas', probar: 'probarAntes' };
// Links viejos (?tab=curves / ?tab=profiles) de antes de unir las pestañas en "Ajustar sonido"
const TABS_VIEJAS: Record<string, VistaAjuste> = { curves: 'comparar', profiles: 'ecualizar' };

// Cada pestaña declara a qué función del registro pertenece: si la función no está
// disponible en esta plataforma (web o escritorio), la pestaña no se muestra
// (una pestaña con varias funciones se muestra si al menos una está disponible)
const PESTANAS: { id: TabId; label: string; icon: typeof Search; funcion: IdFuncion | IdFuncion[] }[] = [
  { id: 'catalog', label: 'Catálogo', icon: Search, funcion: 'catalogo' },
  { id: 'synergy', label: 'Sinergia', icon: Zap, funcion: 'sinergia' },
  { id: 'ajustar', label: 'Ajustar sonido', icon: SlidersHorizontal, funcion: Object.values(VISTA_FUNCION) },
  { id: 'sources', label: 'Fuentes Hi-Res', icon: Disc3, funcion: 'fuentesHiRes' },
  { id: 'desktop', label: 'Panel DAC', icon: Settings2, funcion: 'panelDac' }
];
const PESTANAS_VISIBLES = PESTANAS.filter(p => (Array.isArray(p.funcion) ? p.funcion : [p.funcion]).some(f => funcionDisponible(f)));
const VISTAS_VISIBLES = VISTAS.filter(v => funcionDisponible(VISTA_FUNCION[v]));
const PESTANA_INICIAL: TabId = 'ajustar';

// =========================================================================
// COMPONENTE PRINCIPAL
// =========================================================================
export function Dashboard() {
  // La pestaña activa vive en la URL (?tab=curves): se puede compartir el link y el botón "atrás" funciona
  const [searchParams, setSearchParams] = useSearchParams();
  const tabCruda = searchParams.get('tab') || '';
  const tabEnUrl = (TABS_VIEJAS[tabCruda] ? 'ajustar' : tabCruda) as TabId;
  const activeTab: TabId = PESTANAS_VISIBLES.some(p => p.id === tabEnUrl) ? tabEnUrl : PESTANA_INICIAL;
  const setActiveTab = (tab: TabId) => setSearchParams({ tab });
  // Dentro de "Ajustar sonido", la vista también vive en la URL (?tab=ajustar&vista=comparar)
  const vistaEnUrl = (TABS_VIEJAS[tabCruda] || searchParams.get('vista')) as VistaAjuste;
  const vistaAjuste: VistaAjuste = VISTAS_VISIBLES.includes(vistaEnUrl) ? vistaEnUrl : VISTAS_VISIBLES[0];
  const setVistaAjuste = (vista: VistaAjuste) => setSearchParams({ tab: 'ajustar', vista });

  const [selectedHpId, setSelectedHpId] = useState<string | ''>('');
  const [selectedSrcId, setSelectedSrcId] = useState<string | ''>('');
  // Amplificador separado entre el DAC y el auricular ('' = no hay)
  const [selectedAmpId, setSelectedAmpId] = useState<string | ''>('');
  const [inventory, setInventory] = useState<string[]>([]);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [activeSetup, setActiveSetup] = useState<SetupUsuario | null>(null);
  const [setups, setSetups] = useState<SetupUsuario[]>([]);
  const [isSetupsOpen, setIsSetupsOpen] = useState(false);
  const [equipoPropio, setEquipoPropio] = useState<{ abierto: boolean; equipo: CatalogItem | null }>({ abierto: false, equipo: null });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [usuario] = useState<Usuario | null>(() => authService.getUsuarioActual());
  const usuarioId = usuario?.id ? String(usuario.id) : '';
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // 1. Cargar catálogo (con sesión incluye los equipos propios del usuario)
  const recargarCatalogo = useCallback(async () => {
    const items = await catalogService.getAllCatalog(usuarioId || undefined);
    setCatalog(items);
    return items;
  }, [usuarioId]);

  useEffect(() => {
    const cargarCatalogoReal = async () => {
      try {
        setIsLoadingCatalog(true);
        const items = await recargarCatalogo();

        const primerHp = items.find(i => i.type === 'headphone' && !i.propio);
        const primerSrc = items.find(i => i.type === 'source' && !i.propio);
        if (primerHp) setSelectedHpId(prev => prev || primerHp.id);
        if (primerSrc) setSelectedSrcId(prev => prev || primerSrc.id);
      } catch {
        toast.error('No se pudo cargar el catálogo desde la base de datos');
      } finally {
        setIsLoadingCatalog(false);
      }
    };

    cargarCatalogoReal();
  }, []);

  // 2. Menú de usuario: se cierra al hacer clic afuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 3. Cargar los setups y el inventario guardados en la cuenta (una vez, cuando ya está el catálogo)
  const catalogoListo = catalog.length > 0;
  useEffect(() => {
    if (!usuario?.id || !catalogoListo) return;
    const usuarioId = String(usuario.id);
    const existe = (id: string) => catalog.some(c => c.id === id);
    const tipoDe = (id: string) => catalog.find(c => c.id === id)?.type;

    const cargarDatosUsuario = async () => {
      let setupActivo: SetupUsuario | undefined;
      try {
        const lista = await setupsService.getSetups(usuarioId);
        setSetups(lista);
        setupActivo = lista.find(s => s.is_active);
        if (setupActivo) aplicarSetup(setupActivo);
      } catch {
        console.warn('Sin setups previos para este usuario.');
      }

      try {
        const enBase = (await inventarioService.listar(usuarioId)).map(i => i.item_id);

        // Lo que falta en la base: el inventario que la versión anterior guardaba en el navegador
        // y los equipos del setup activo. Se suben una sola vez.
        const faltantes = [
          ...inventarioService.leerInventarioViejo(usuarioId),
          ...(setupActivo ? [setupActivo.headphone.id, setupActivo.source.id, setupActivo.amp?.id || ''] : [])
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
  }, [usuario, catalogoListo]);

  const handleLogout = async () => {
    await authService.logout();
    toast.success('Sesión finalizada');
    navigate('/auth');
  };

  // Carga la cadena de un setup en la pantalla
  function aplicarSetup(s: SetupUsuario) {
    setActiveSetup(s);
    setSelectedHpId(s.headphone.id);
    setSelectedSrcId(s.source.id);
    setSelectedAmpId(s.amp?.id || '');
  }
  // Reemplaza un setup en la lista; si queda activo, los demás dejan de estarlo
  const reemplazarSetup = (act: SetupUsuario) =>
    setSetups(prev => prev.map(x => (x.id === act.id ? act : act.is_active ? { ...x, is_active: false } : x)));

  // Persiste la cadena actual en el setup activo (sin cambiarle el nombre) o crea uno si no hay
  const guardarSetup = useCallback(async (hpId: string, srcId: string, ampId: string = selectedAmpId) => {
    if (!usuario?.id) return;
    const amp_id = ampId && ampId !== srcId ? ampId : null;
    try {
      if (activeSetup) {
        const act = await setupsService.actualizarSetup(usuarioId, activeSetup.id, { headphone_id: hpId, source_id: srcId, amp_id });
        setActiveSetup(act);
        reemplazarSetup(act);
      } else {
        const hpItem = catalog.find(c => c.id === hpId);
        const srcItem = catalog.find(c => c.id === srcId);
        const nombreSetup = `${hpItem?.name || 'Auricular'} + ${srcItem?.name || 'DAC'}`.slice(0, 100);
        const nuevo = await setupsService.crearSetup(usuarioId, { headphone_id: hpId, source_id: srcId, amp_id, setup_name: nombreSetup, is_active: true });
        setActiveSetup(nuevo);
        setSetups(prev => [nuevo, ...prev.map(x => ({ ...x, is_active: false }))]);
      }
    } catch {
      toast.error('No se pudo guardar el setup en tu cuenta');
    }
  }, [usuario, usuarioId, catalog, activeSetup, selectedAmpId]);

  // --- Mis setups (varias cadenas con nombre) ---
  // Muestra el error y lo vuelve a lanzar para que el modal sepa que la acción falló
  const conAviso = async <T,>(accion: () => Promise<T>): Promise<T> => {
    try { return await accion(); } catch (e) { toast.error((e as Error).message); throw e; }
  };
  const ampValido = () => (selectedAmpId && selectedAmpId !== selectedSrcId ? selectedAmpId : null);

  const activarSetup = (s: SetupUsuario) => conAviso(async () => {
    const act = await setupsService.actualizarSetup(usuarioId, s.id, { is_active: true });
    reemplazarSetup(act);
    aplicarSetup(act);
    toast.success(`Setup «${act.setup_name}» activo`);
  });
  const crearSetupNombrado = (nombre: string, ambiente: Ambiente | null) => conAviso(async () => {
    const nuevo = await setupsService.crearSetup(usuarioId, {
      headphone_id: selectedHpId, source_id: selectedSrcId, amp_id: ampValido(), ambiente, setup_name: nombre, is_active: true
    });
    setSetups(prev => [nuevo, ...prev.map(x => ({ ...x, is_active: false }))]);
    setActiveSetup(nuevo);
    toast.success(`Setup «${nombre}» creado y activo`);
  });
  const editarSetup = (s: SetupUsuario, cambios: { setup_name?: string; ambiente?: Ambiente | null }) => conAviso(async () => {
    const act = await setupsService.actualizarSetup(usuarioId, s.id, cambios);
    reemplazarSetup(act);
    if (activeSetup?.id === act.id) setActiveSetup(act);
  });
  const guardarCadenaEnSetup = (s: SetupUsuario) => conAviso(async () => {
    const act = await setupsService.actualizarSetup(usuarioId, s.id, {
      headphone_id: selectedHpId, source_id: selectedSrcId, amp_id: ampValido(), is_active: true
    });
    reemplazarSetup(act);
    setActiveSetup(act);
    toast.success(`Cadena guardada en «${act.setup_name}»`);
  });
  const eliminarSetup = (s: SetupUsuario) => conAviso(async () => {
    await setupsService.eliminarSetup(usuarioId, s.id);
    setSetups(prev => prev.filter(x => x.id !== s.id));
    if (activeSetup?.id === s.id) setActiveSetup(null);
    toast.success('Setup borrado');
  });

  // --- Equipos propios (los que no están en el catálogo) ---
  const guardarEquipoPropio = async (tipo: TipoEquipo, datos: DatosAuricularPropio | DatosFuentePropia) => {
    const editando = equipoPropio.equipo;
    if (editando) {
      await equiposPropiosService.actualizar(usuarioId, tipo, editando.id, datos);
    } else {
      // Si lo carga es porque lo tiene: queda en el inventario
      const nuevo = await equiposPropiosService.crear(usuarioId, tipo, datos);
      await inventarioService.agregar(usuarioId, tipo, nuevo.id).then(() => setInventory(prev => [...prev, nuevo.id])).catch(() => {});
    }
    await recargarCatalogo();
    toast.success(editando ? 'Equipo actualizado' : 'Equipo guardado y agregado a tu inventario');
  };

  const borrarEquipoPropio = async (item: CatalogItem) => {
    if (!window.confirm(`¿Borrar «${item.name}»? Se quita también de tu inventario.`)) return;
    try {
      await equiposPropiosService.eliminar(usuarioId, item.type, item.id);
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
    setInventory(prev => prev.filter(x => x !== item.id));
    const items = await recargarCatalogo().catch(() => catalog);
    if (selectedAmpId === item.id) setSelectedAmpId('');
    if (selectedHpId === item.id) setSelectedHpId(items.find(i => i.type === 'headphone')?.id || '');
    if (selectedSrcId === item.id) setSelectedSrcId(items.find(i => i.type === 'source')?.id || '');
    toast.success(`«${item.name}» borrado`);
  };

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

      // Si era el amplificador de la cadena, la cadena queda sin amplificador separado
      if (id === selectedAmpId) {
        setSelectedAmpId('');
        if (selectedHpId && selectedSrcId) await guardarSetup(selectedHpId, selectedSrcId, '');
      }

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
    // La recomendación es una fuente que maneja el auricular directo: sin amplificador separado
    setSelectedHpId(hpId);
    setSelectedSrcId(srcId);
    setSelectedAmpId('');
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
    await guardarSetup(hpId, srcId, '');
  };

  const sidebar = (
    <InventorySidebar
      catalog={catalog}
      inventory={inventory}
      selectedHpId={selectedHpId}
      selectedSrcId={selectedSrcId}
      selectedAmpId={selectedAmpId}
      setups={setups}
      activeSetupId={activeSetup?.id}
      onCambiarSetup={usuario ? (id) => { const s = setups.find(x => x.id === id); if (s) activarSetup(s).catch(() => {}); } : undefined}
      onGestionarSetups={usuario ? () => { setIsSidebarOpen(false); setIsSetupsOpen(true); } : undefined}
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
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] text-white shadow-md hover:scale-105 transition-all"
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
                    <div className="w-7 h-7 rounded-full bg-linear-to-br from-[var(--c-secondary)] to-[var(--c-primary)] flex items-center justify-center text-white text-xs font-black shadow-inner">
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
                selectedAmpId={selectedAmpId} setSelectedAmpId={setSelectedAmpId}
              />
            )}

            {activeTab === 'catalog' && (
              <CatalogTab
                catalog={catalog}
                isLoading={isLoadingCatalog}
                inventory={inventory}
                toggleInventory={toggleInventory}
                selectedSrcId={selectedSrcId}
                onCargarPropio={usuario && funcionDisponible('equiposPropios') ? () => setEquipoPropio({ abierto: true, equipo: null }) : undefined}
                onEditarPropio={(item) => setEquipoPropio({ abierto: true, equipo: item })}
                onBorrarPropio={borrarEquipoPropio}
              />
            )}

            {activeTab === 'ajustar' && (
              <AjustarSonidoTab
                vista={vistaAjuste}
                setVista={setVistaAjuste}
                usuario={usuario}
                catalog={catalog}
                inventory={inventory}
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
        {isSetupsOpen && usuario && (
          <Suspense fallback={null}>
            <SetupsModal
              setups={setups}
              catalog={catalog}
              cadenaActual={{ hpId: selectedHpId, srcId: selectedSrcId, ampId: selectedAmpId }}
              onClose={() => setIsSetupsOpen(false)}
              onCrear={crearSetupNombrado}
              onActivar={activarSetup}
              onEditar={editarSetup}
              onGuardarCadena={guardarCadenaEnSetup}
              onEliminar={eliminarSetup}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {equipoPropio.abierto && usuario && (
          <Suspense fallback={null}>
            <EquipoPropioModal
              equipo={equipoPropio.equipo}
              onClose={() => setEquipoPropio({ abierto: false, equipo: null })}
              onGuardar={guardarEquipoPropio}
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
