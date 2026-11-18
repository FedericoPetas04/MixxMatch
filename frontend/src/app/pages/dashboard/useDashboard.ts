// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: DATOS Y ACCIONES
// Hook con todo lo que el dashboard carga y cambia, sin nada de la disposición: el catálogo (con los
// equipos propios), el inventario, los setups, la cadena activa (auricular, fuente y amplificador),
// la sección activa y qué modal está abierto. Lo usa la disposición del dashboard (Dashboard.tsx),
// que reparte los datos a las secciones (SeccionActiva.tsx) y a los modales (ModalesDashboard.tsx).
// =========================================================================

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { authService, type Usuario } from '../../../services/authService';
import { catalogService, type CatalogItem } from '../../../services/catalogService';
import { setupsService, type SetupUsuario } from '../../../services/setupsService';
import { inventarioService } from '../../../services/inventarioService';
import { equiposPropiosService, type TipoEquipo, type DatosAuricularPropio, type DatosFuentePropia } from '../../../services/equiposPropiosService';
import { type Ambiente } from '../../../services/cuentaService';
import { confirmar } from '../../components/Confirmar';
import { useSeccion } from './secciones';

// Evento con el que la paleta de comandos pide abrir el Recomendador (comandos/PaletaComandos.tsx)
const EVENTO_RECOMENDADOR = 'mixxmatch:abrir-recomendador';

// Datos y acciones del dashboard
export function useDashboard() {
  const { activeTab, setActiveTab, vistaAjuste, setVistaAjuste } = useSeccion();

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
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [usuario] = useState<Usuario | null>(() => authService.getUsuarioActual());
  const usuarioId = usuario?.id ? String(usuario.id) : '';
  const navigate = useNavigate();

  // La paleta de comandos puede pedir que se abra el Recomendador
  useEffect(() => {
    const abrir = () => setIsWizardOpen(true);
    window.addEventListener(EVENTO_RECOMENDADOR, abrir);
    return () => window.removeEventListener(EVENTO_RECOMENDADOR, abrir);
  }, []);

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

  // 2. Cargar los setups y el inventario guardados en la cuenta (una vez, cuando ya está el catálogo)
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
    const acepto = await confirmar({
      titulo: `¿Borrar «${item.name}»?`,
      detalle: 'Se quita también de tu inventario.',
      confirmar: 'Borrar',
      peligro: true
    });
    if (!acepto) return;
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

  return {
    // Sección activa (URL)
    activeTab, setActiveTab, vistaAjuste, setVistaAjuste,
    // Sesión
    usuario, handleLogout, navigate,
    // Catálogo, inventario y cadena activa
    catalog, isLoadingCatalog, inventory, toggleInventory,
    selectedHpId, setSelectedHpId, selectedSrcId, setSelectedSrcId, selectedAmpId, setSelectedAmpId,
    // Setups
    setups, activeSetup, activarSetup, crearSetupNombrado, editarSetup, guardarCadenaEnSetup, eliminarSetup,
    // Equipos propios
    equipoPropio, setEquipoPropio, guardarEquipoPropio, borrarEquipoPropio,
    // Recomendador
    handleApplyRecommendation,
    // Modales abiertos
    isWizardOpen, setIsWizardOpen, isSetupsOpen, setIsSetupsOpen, isProfileModalOpen, setIsProfileModalOpen
  };
}

// Lo que devuelve useDashboard: lo reciben la sección activa y los modales
export type DatosDashboard = ReturnType<typeof useDashboard>;
