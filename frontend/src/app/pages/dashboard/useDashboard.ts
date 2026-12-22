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
import { esNombreAutomatico, nombreAutomaticoSetup, setupsService, type CrearSetupDTO, type SetupUsuario } from '../../../services/setupsService';
import { inventarioService } from '../../../services/inventarioService';
import { guardarCadenaLocal, leerCadenaLocal } from '../../../services/cadenaLocal';
import { equiposPropiosService, type TipoEquipo, type DatosAuricularPropio, type DatosFuentePropia } from '../../../services/equiposPropiosService';
import { type Ambiente } from '../../../services/cuentaService';
import { confirmar } from '../../components/Confirmar';
import { useSeccion } from './secciones';
import { useEqActivo } from './useEqActivo';

// Evento con el que la paleta de comandos pide abrir el Recomendador (comandos/PaletaComandos.tsx)
const EVENTO_RECOMENDADOR = 'mixxmatch:abrir-recomendador';

// Datos y acciones del dashboard
export function useDashboard() {
  const { activeTab, setActiveTab, vistaAjuste, setVistaAjuste } = useSeccion();

  const [selectedHpId, setSelectedHpId] = useState<string | ''>('');
  const [selectedSrcId, setSelectedSrcId] = useState<string | ''>('');
  // Auriculares con DAC integrado que se usan con una fuente aparte (por cable). Los que no están
  // en la lista suenan solos, con su propio DAC
  const [integradosConFuente, setIntegradosConFuente] = useState<string[]>([]);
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
  // true mientras se guarda la cadena en el setup activo (no se avisa "sin guardar" en ese momento)
  const [guardandoCadena, setGuardandoCadena] = useState(false);
  // false hasta que llega el inventario de la cuenta
  const [inventarioCargado, setInventarioCargado] = useState(false);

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

        // Sin cuenta, la cadena arranca como quedó en este equipo; si no hay, con equipos de ejemplo
        const recordada = usuarioId ? {} : leerCadenaLocal();
        const recordado = (tipo: CatalogItem['type'], id?: string) => items.find(i => i.type === tipo && i.id === id);
        const primerHp = recordado('headphone', recordada.hpId) || items.find(i => i.type === 'headphone' && !i.propio);
        const primerSrc = recordado('source', recordada.srcId) || items.find(i => i.type === 'source' && !i.propio);
        const amp = recordado('source', recordada.ampId);
        if (primerHp) setSelectedHpId(prev => prev || primerHp.id);
        if (primerSrc) setSelectedSrcId(prev => prev || primerSrc.id);
        if (amp) setSelectedAmpId(prev => prev || amp.id);
        if (primerHp?.dacIntegrado && recordada.conFuente) elegirFuenteAparte(primerHp.id, true);
      } catch {
        toast.error('No se pudo cargar el catálogo desde la base de datos');
      } finally {
        setIsLoadingCatalog(false);
      }
    };

    cargarCatalogoReal();
  }, []);

  // Sin cuenta no hay setups: la cadena elegida se recuerda en este equipo
  useEffect(() => {
    if (usuarioId || !selectedHpId || !selectedSrcId) return;
    guardarCadenaLocal({ hpId: selectedHpId, srcId: selectedSrcId, ampId: selectedAmpId, conFuente: integradosConFuente.includes(selectedHpId) });
  }, [usuarioId, selectedHpId, selectedSrcId, selectedAmpId, integradosConFuente]);

  // EQ activo de la cuenta para el auricular de la cadena
  const eqActivo = useEqActivo(usuarioId, selectedHpId);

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
        const guardados = await setupsService.getSetups(usuarioId);
        // Un setup con el nombre automático de otra cadena (de antes de que el nombre siguiera a la
        // cadena) pasa a nombrar la suya
        const nombres = (tipo: CatalogItem['type']) => new Set(catalog.filter(c => c.type === tipo).map(c => c.name));
        const auriculares = nombres('headphone');
        const fuentes = nombres('source');
        const lista = await Promise.all(guardados.map(async s => {
          const propio = nombreAutomaticoSetup(`${s.headphone.brand} ${s.headphone.model}`, s.source ? `${s.source.brand} ${s.source.model}` : null);
          if (propio === s.setup_name || !esNombreAutomatico(s.setup_name, auriculares, fuentes)) return s;
          return setupsService.actualizarSetup(usuarioId, s.id, { setup_name: propio }).catch(() => s);
        }));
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
          ...(setupActivo ? [setupActivo.headphone.id, setupActivo.source?.id || '', setupActivo.amp?.id || ''] : [])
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
        const propios = [...new Set([...enBase, ...unicos])].filter(existe);
        setInventory(propios);
        // Sin setup activo, la cadena arranca con los equipos del inventario (no con los de ejemplo)
        if (!setupActivo) {
          const hp = propios.find(id => tipoDe(id) === 'headphone');
          const src = propios.find(id => tipoDe(id) === 'source');
          if (hp) setSelectedHpId(hp);
          if (src) setSelectedSrcId(src);
        }
      } catch {
        toast.error('No se pudo cargar tu inventario');
      } finally {
        setInventarioCargado(true);
      }
    };

    cargarDatosUsuario();
  }, [usuario, catalogoListo]);

  const handleLogout = async () => {
    await authService.logout();
    toast.success('Sesión finalizada');
    navigate('/auth');
  };

  // Carga la cadena de un setup en la pantalla. Un setup sin fuente (auricular con DAC integrado)
  // deja elegida la fuente que había, para cuando se vuelva a un auricular que la necesite
  function aplicarSetup(s: SetupUsuario) {
    setActiveSetup(s);
    setSelectedHpId(s.headphone.id);
    if (s.source) setSelectedSrcId(s.source.id);
    setSelectedAmpId(s.amp?.id || '');
    if (s.headphone.dac_integrado) elegirFuenteAparte(s.headphone.id, Boolean(s.source));
  }

  // true si el auricular trae su propio DAC y amplificador
  const tieneDacIntegrado = (hpId: string) => Boolean(catalog.find(c => c.id === hpId)?.dacIntegrado);
  // true si la cadena de ese auricular lleva fuente: siempre, salvo un DAC integrado que suena solo
  const usaFuente = (hpId: string) => !tieneDacIntegrado(hpId) || integradosConFuente.includes(hpId);
  // Un auricular con DAC integrado pasa a usarse con una fuente aparte (por cable) o vuelve a sonar solo
  const elegirFuenteAparte = (hpId: string, usar: boolean) =>
    setIntegradosConFuente(prev => (usar ? (prev.includes(hpId) ? prev : [...prev, hpId]) : prev.filter(id => id !== hpId)));
  // Hay cadena para guardar: auricular y fuente, o auricular con DAC integrado que suena solo
  const cadenaCompleta = (hpId: string, srcId: string) => Boolean(hpId && (srcId || !usaFuente(hpId)));
  // Reemplaza un setup en la lista; si queda activo, los demás dejan de estarlo
  const reemplazarSetup = (act: SetupUsuario) =>
    setSetups(prev => prev.map(x => (x.id === act.id ? act : act.is_active ? { ...x, is_active: false } : x)));

  // Nombre automático de una cadena ("Auricular + Fuente", o el auricular si suena sin fuente)
  const nombreDeCadena = (hpId: string, srcId: string | null) =>
    nombreAutomaticoSetup(catalog.find(c => c.id === hpId)?.name || 'Auricular', srcId ? catalog.find(c => c.id === srcId)?.name || 'DAC' : null);
  // Cambios para guardar una cadena en un setup: si el setup tiene un nombre automático, el nombre
  // sigue a la cadena nueva (uno que el usuario renombró no se toca)
  const cambiosDeCadena = (setup: SetupUsuario, cadena: Pick<CrearSetupDTO, 'headphone_id' | 'source_id' | 'amp_id'>): Partial<CrearSetupDTO> => {
    const nombres = (tipo: CatalogItem['type']) => new Set(catalog.filter(c => c.type === tipo).map(c => c.name));
    const nuevo = nombreDeCadena(cadena.headphone_id, cadena.source_id);
    return nuevo !== setup.setup_name && esNombreAutomatico(setup.setup_name, nombres('headphone'), nombres('source'))
      ? { ...cadena, setup_name: nuevo }
      : cadena;
  };

  // Persiste la cadena en el setup activo o crea uno (con nombre automático) si no hay
  const guardarSetup = useCallback(async (hpId: string, srcId: string, ampId: string = selectedAmpId) => {
    if (!usuario?.id) return;
    // Con un DAC integrado que suena solo, el setup se guarda sin fuente ni amplificador
    const integrado = Boolean(catalog.find(c => c.id === hpId)?.dacIntegrado) && !integradosConFuente.includes(hpId);
    const source_id = integrado ? null : srcId || null;
    const amp_id = !integrado && ampId && ampId !== srcId ? ampId : null;
    setGuardandoCadena(true);
    try {
      if (activeSetup) {
        const act = await setupsService.actualizarSetup(usuarioId, activeSetup.id, cambiosDeCadena(activeSetup, { headphone_id: hpId, source_id, amp_id }));
        setActiveSetup(act);
        reemplazarSetup(act);
      } else {
        const nuevo = await setupsService.crearSetup(usuarioId, { headphone_id: hpId, source_id, amp_id, setup_name: nombreDeCadena(hpId, source_id), is_active: true });
        setActiveSetup(nuevo);
        setSetups(prev => [nuevo, ...prev.map(x => ({ ...x, is_active: false }))]);
      }
    } catch {
      toast.error('No se pudo guardar el setup en tu cuenta');
    } finally {
      setGuardandoCadena(false);
    }
  }, [usuario, usuarioId, catalog, activeSetup, selectedAmpId, integradosConFuente]);

  // --- Mis setups (varias cadenas con nombre) ---
  // Muestra el error y lo vuelve a lanzar para que el modal sepa que la acción falló
  const conAviso = async <T,>(accion: () => Promise<T>): Promise<T> => {
    try { return await accion(); } catch (e) { toast.error((e as Error).message); throw e; }
  };
  const ampValido = () => (selectedAmpId && selectedAmpId !== selectedSrcId ? selectedAmpId : null);
  // La cadena elegida, lista para guardar en un setup (sin fuente si el DAC integrado suena solo)
  const cadenaElegida = () => !usaFuente(selectedHpId)
    ? { headphone_id: selectedHpId, source_id: null, amp_id: null }
    : { headphone_id: selectedHpId, source_id: selectedSrcId || null, amp_id: ampValido() };

  const activarSetup = (s: SetupUsuario) => conAviso(async () => {
    const act = await setupsService.actualizarSetup(usuarioId, s.id, { is_active: true });
    reemplazarSetup(act);
    aplicarSetup(act);
    toast.success(`Setup «${act.setup_name}» activo`);
  });
  const crearSetupNombrado = (nombre: string, ambiente: Ambiente | null) => conAviso(async () => {
    const nuevo = await setupsService.crearSetup(usuarioId, { ...cadenaElegida(), ambiente, setup_name: nombre, is_active: true });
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
    setGuardandoCadena(true);
    try {
      const act = await setupsService.actualizarSetup(usuarioId, s.id, { ...cambiosDeCadena(s, cadenaElegida()), is_active: true });
      reemplazarSetup(act);
      setActiveSetup(act);
      toast.success(`Cadena guardada en «${act.setup_name}»`);
    } finally {
      setGuardandoCadena(false);
    }
  });
  // La cadena en pantalla difiere de la guardada en el setup activo (se cambió en Sinergia, por ejemplo)
  const elegida = cadenaElegida();
  const cadenaSinGuardar = Boolean(activeSetup) && !guardandoCadena && (
    elegida.headphone_id !== activeSetup?.headphone.id ||
    (elegida.source_id || '') !== (activeSetup?.source?.id || '') ||
    (elegida.amp_id || '') !== (activeSetup?.amp?.id || '')
  );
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
        toast.info(`«${item.name}» es parte de tu cadena activa: agregá otro ${item.type === 'headphone' ? 'auricular' : 'DAC/fuente'} antes de quitarlo.`);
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
        if (cadenaCompleta(selectedHpId, selectedSrcId)) await guardarSetup(selectedHpId, selectedSrcId, '');
      }

      if (reemplazo) {
        const hpId = item.type === 'headphone' ? reemplazo.id : selectedHpId;
        const srcId = item.type === 'source' ? reemplazo.id : selectedSrcId;
        if (item.type === 'headphone') setSelectedHpId(reemplazo.id); else setSelectedSrcId(reemplazo.id);
        toast.info(`«${item.name}» quitado. Cadena activa: ${reemplazo.name}`);
        if (cadenaCompleta(hpId, srcId)) await guardarSetup(hpId, srcId);
      } else {
        toast.info(`«${item.name}» quitado del inventario`);
      }
      return;
    }

    try {
      await inventarioService.agregar(usuarioId, item.type, id);
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
    const propios = [...inventory, id];
    setInventory(propios);
    toast.success(`«${item.name}» agregado al inventario`);
    await ponerEnCadena(item, propios);
  };

  // Pone un equipo del inventario en la cadena activa. Si la otra pieza de la cadena es solo de
  // ejemplo (no está en el inventario), pasa a ser una del inventario. La cadena se guarda en el
  // setup activo (o en uno nuevo) cuando todas sus piezas son del usuario.
  const ponerEnCadena = async (item: CatalogItem, propios: string[]) => {
    const delTipo = (tipo: CatalogItem['type']) => propios.map(x => catalog.find(c => c.id === x)).find(c => c?.type === tipo)?.id;
    let hpId = selectedHpId;
    let srcId = selectedSrcId;
    if (item.type === 'headphone') {
      hpId = item.id;
      if (!propios.includes(srcId)) srcId = delTipo('source') || srcId;
    } else {
      srcId = item.id;
      if (!propios.includes(hpId)) hpId = delTipo('headphone') || hpId;
    }
    setSelectedHpId(hpId);
    setSelectedSrcId(srcId);
    if (item.type === 'source' && !usaFuente(hpId)) {
      const hp = catalog.find(c => c.id === hpId);
      toast.info(`${hp?.name || 'El auricular'} suena solo, con su DAC integrado. ${item.name} queda lista para cuando lo uses por cable.`);
    }
    const todoPropio = propios.includes(hpId) && (!usaFuente(hpId) || propios.includes(srcId));
    if (todoPropio && cadenaCompleta(hpId, srcId)) await guardarSetup(hpId, srcId);
  };

  // Un clic en un equipo del inventario lo usa en la cadena activa
  const usarEnCadena = (id: string) => {
    const item = catalog.find(c => c.id === id);
    if (item && inventory.includes(id)) ponerEnCadena(item, inventory);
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
    catalog, isLoadingCatalog, inventory, toggleInventory, usarEnCadena, inventarioCargado,
    // Equipos que suenan en la cadena (la fuente y el amplificador no, si el DAC integrado suena solo)
    enCadena: [selectedHpId, ...(usaFuente(selectedHpId) ? [selectedSrcId, selectedAmpId] : [])].filter(Boolean),
    // Sin equipos cargados, la cadena que se muestra es de ejemplo
    cadenaDeEjemplo: Boolean(usuario) && inventarioCargado && inventory.length === 0,
    selectedHpId, setSelectedHpId, selectedSrcId, setSelectedSrcId, selectedAmpId, setSelectedAmpId,
    // Con DAC integrado: si el auricular elegido suena solo (sin fuente) y cómo cambiarlo
    cadenaSinFuente: !usaFuente(selectedHpId),
    eqActivo,
    usarFuenteAparte: (usar: boolean) => elegirFuenteAparte(selectedHpId, usar),
    // Setups
    setups, activeSetup, activarSetup, crearSetupNombrado, editarSetup, guardarCadenaEnSetup, eliminarSetup,
    // La cadena cambió y no está guardada en el setup activo; guardarla ahí
    cadenaSinGuardar, guardarCadenaActiva: () => (activeSetup ? guardarCadenaEnSetup(activeSetup).catch(() => {}) : undefined),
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
