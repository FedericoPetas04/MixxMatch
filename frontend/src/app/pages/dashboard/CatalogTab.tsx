// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA CATÁLOGO
// Auriculares y fuentes del catálogo (y los equipos propios del usuario) con búsqueda, filtros, orden,
// ficha, comparador, agregar al inventario y cargar, editar o borrar equipos propios.
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { Headphones, Search, Plus, CheckCircle2, Zap, Loader2, LineChart, AlertTriangle, Info, Scale, SlidersHorizontal, PackagePlus, Pencil, Trash2, UserRound, Cpu } from 'lucide-react';
import {
  catalogService,
  potenciaEnCarga,
  ETIQUETA_TIPO_FUENTE,
  ETIQUETA_DISENO,
  ETIQUETA_FIRMA,
  ETIQUETA_FORMA,
  normalizarTexto,
  ETIQUETA_TRANSDUCTOR,
  SENSIBILIDAD_DUDOSA,
  type CatalogItem,
  type FormaAuricular,
  type FuenteDatos
} from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { FichaEquipo, ComparadorEquipos } from './FichaEquipo';

// El catálogo tiene cientos de equipos: se muestran de a bloques
const TAMANO_PAGINA = 30;

const MAX_COMPARAR = 3;

type Orden = 'nombre' | 'impedancia' | 'sensibilidad' | 'potencia32' | 'zsalida' | 'ruido';
const ORDENES: { id: Orden; label: string; para: 'all' | 'headphone' | 'source' }[] = [
  { id: 'nombre', label: 'Nombre (A-Z)', para: 'all' },
  { id: 'impedancia', label: 'Impedancia (menor a mayor)', para: 'headphone' },
  { id: 'sensibilidad', label: 'Sensibilidad (mayor a menor)', para: 'headphone' },
  { id: 'potencia32', label: 'Potencia a 32 Ω (mayor a menor)', para: 'source' },
  { id: 'zsalida', label: 'Impedancia de salida (menor a mayor)', para: 'source' },
  { id: 'ruido', label: 'Ruido de salida (menor a mayor)', para: 'source' }
];

const CLASE_SELECT = 'py-2.5 px-3 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer';

// Valor numérico para ordenar; los que no tienen dato van al final
const valorOrden = (item: CatalogItem, orden: Orden): number | null => {
  switch (orden) {
    case 'impedancia': return item.type === 'headphone' ? item.impedance ?? null : null;
    case 'sensibilidad': return item.type === 'headphone' && item.sensitivity != null ? -item.sensitivity : null;
    case 'potencia32': { const p = item.type === 'source' ? potenciaEnCarga(item.powerOutput, 32) : null; return p !== null ? -p : null; }
    case 'zsalida': return item.type === 'source' ? item.outputImpedance ?? null : null;
    case 'ruido': { const r = item.rawSource?.output_noise_uv; return item.type === 'source' && r != null ? Number(r) : null; }
    default: return null;
  }
};

interface CatalogTabProps {
  catalog: CatalogItem[];
  isLoading: boolean;
  inventory: string[];
  toggleInventory: (id: string) => void;
  selectedSrcId: string | '';
  // Equipos propios (solo con sesión): cargar, editar y borrar
  onCargarPropio?: () => void;
  onEditarPropio?: (item: CatalogItem) => void;
  onBorrarPropio?: (item: CatalogItem) => void;
}
// Grilla del catálogo con sus filtros
export function CatalogTab({ catalog, isLoading, inventory, toggleInventory, onCargarPropio, onEditarPropio, onBorrarPropio }: CatalogTabProps) {
  // La búsqueda puede venir en la URL (?buscar=, por ejemplo desde la paleta de comandos)
  const [params] = useSearchParams();
  const buscarEnUrl = params.get('buscar') ?? '';
  const [searchTerm, setSearchTerm] = useState(buscarEnUrl);
  useEffect(() => { if (buscarEnUrl) setSearchTerm(buscarEnUrl); }, [buscarEnUrl]);
  const [filterType, setFilterType] = useState<'all' | 'headphone' | 'source'>('all');
  const [filterForma, setFilterForma] = useState<FormaAuricular | ''>('');
  const [visibles, setVisibles] = useState(TAMANO_PAGINA);
  const [fuentesDatos, setFuentesDatos] = useState<FuenteDatos[]>([]);
  const [marca, setMarca] = useState('');
  const [firma, setFirma] = useState('');
  const [tipoFuente, setTipoFuente] = useState('');
  const [formaFuente, setFormaFuente] = useState('');
  const [soloMedidos, setSoloMedidos] = useState(false);
  const [soloConPerfil, setSoloConPerfil] = useState(false);
  const [soloPropios, setSoloPropios] = useState(false);
  const [orden, setOrden] = useState<Orden>('nombre');
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [ficha, setFicha] = useState<CatalogItem | null>(null);
  // Ficha pedida en la URL (?equipo=, por ejemplo con un enlace a la app): se abre cuando está el catálogo
  const equipoEnUrl = params.get('equipo');
  const [fichaPedida, setFichaPedida] = useState<string | null>(null);
  useEffect(() => {
    if (!equipoEnUrl || equipoEnUrl === fichaPedida || isLoading || catalog.length === 0) return;
    setFichaPedida(equipoEnUrl);
    const item = catalog.find(c => c.id === equipoEnUrl);
    if (item) setFicha(item);
    else toast.error('Ese equipo no está en el catálogo.');
  }, [equipoEnUrl, fichaPedida, isLoading, catalog]);
  const [aComparar, setAComparar] = useState<string[]>([]);
  const [comparando, setComparando] = useState(false);

  const marcas = useMemo(
    () => [...new Set(catalog.filter(c => filterType === 'all' || c.type === filterType).map(c => c.brand))].sort((a, b) => a.localeCompare(b)),
    [catalog, filterType]
  );
  const ordenesDisponibles = ORDENES.filter(o => o.para === 'all' || filterType === 'all' || o.para === filterType);

  useEffect(() => {
    catalogService.getFuentesDatos().then(setFuentesDatos).catch(() => setFuentesDatos([]));
  }, []);

  const filtered = useMemo(() => {
    // Sin tildes ni mayúsculas: "cálido" encuentra la firma calido y "analitico" la analítica
    const termino = normalizarTexto(searchTerm.trim());
    const lista = catalog.filter(item => {
      const textoBuscable = normalizarTexto(`${item.name} ${item.signature || ''} ${ETIQUETA_FIRMA[item.signature || ''] || ''}`);
      const matchesSearch = !termino || textoBuscable.includes(termino);
      const matchesType = filterType === 'all' ? true : item.type === filterType;
      const matchesForma = !filterForma || (item.type === 'headphone' && item.headphoneForm === filterForma);
      const matchesMarca = !marca || item.brand === marca;
      const matchesFirma = !firma || (item.type === 'headphone' && item.signature === firma);
      const matchesTipoFuente = !tipoFuente || (item.type === 'source' && item.rawSource?.type === tipoFuente);
      const matchesFormaFuente = !formaFuente || (item.type === 'source' && item.formFactor === formaFuente);
      const matchesMedido = !soloMedidos || (item.type === 'headphone' && item.hasMeasurement);
      const matchesPerfil = !soloConPerfil || (item.type === 'headphone' && (item.officialProfiles ?? 0) > 0);
      const matchesPropio = !soloPropios || !!item.propio;
      return matchesSearch && matchesType && matchesForma && matchesMarca && matchesFirma
        && matchesTipoFuente && matchesFormaFuente && matchesMedido && matchesPerfil && matchesPropio;
    });
    if (orden === 'nombre') return [...lista].sort((a, b) => a.name.localeCompare(b.name));
    return [...lista].sort((a, b) => {
      const va = valorOrden(a, orden);
      const vb = valorOrden(b, orden);
      if (va === null && vb === null) return a.name.localeCompare(b.name);
      if (va === null) return 1;
      if (vb === null) return -1;
      return va - vb;
    });
  }, [catalog, searchTerm, filterType, filterForma, marca, firma, tipoFuente, formaFuente, soloMedidos, soloConPerfil, soloPropios, orden]);

  const filtrosActivos = [marca, firma, tipoFuente, formaFuente].filter(Boolean).length + (soloMedidos ? 1 : 0) + (soloConPerfil ? 1 : 0) + (soloPropios ? 1 : 0);
  const limpiarFiltros = () => {
    setMarca(''); setFirma(''); setTipoFuente(''); setFormaFuente(''); setSoloMedidos(false); setSoloConPerfil(false); setSoloPropios(false); setFilterForma('');
  };
  const cantidadPropios = catalog.filter(c => c.propio).length;
  const publicos = catalog.filter(c => !c.propio);

  // Al cambiar los filtros se vuelve a la primera página
  useEffect(() => setVisibles(TAMANO_PAGINA), [searchTerm, filterType, filterForma, marca, firma, tipoFuente, formaFuente, soloMedidos, soloConPerfil, soloPropios, orden]);
  // El orden elegido tiene que tener sentido para el tipo filtrado
  useEffect(() => { if (!ordenesDisponibles.some(o => o.id === orden)) setOrden('nombre'); }, [filterType]);

  const toggleComparar = (item: CatalogItem) => {
    setAComparar(prev => {
      if (prev.includes(item.id)) return prev.filter(id => id !== item.id);
      const tipoActual = catalog.find(c => c.id === prev[0])?.type;
      // Solo se comparan equipos del mismo tipo
      if (tipoActual && tipoActual !== item.type) return [item.id];
      return prev.length >= MAX_COMPARAR ? [...prev.slice(1), item.id] : [...prev, item.id];
    });
  };
  const itemsAComparar = aComparar.map(id => catalog.find(c => c.id === id)).filter((c): c is CatalogItem => !!c);

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1">Catálogo de equipos</h1>
          <p className="text-[var(--c-text-muted)] text-sm">
            {publicos.filter(c => c.type === 'headphone').length} auriculares y {publicos.filter(c => c.type === 'source').length} fuentes con specs del fabricante y mediciones independientes
            {cantidadPropios > 0 ? `, más ${cantidadPropios} ${cantidadPropios === 1 ? 'equipo propio' : 'equipos propios'}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex p-1 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold">
            {([['all', 'Todos'], ['headphone', 'Auriculares'], ['source', 'Fuentes / DACs']] as const).map(([valor, etiqueta]) => (
              <button
                key={valor}
                onClick={() => { setFilterType(valor); setMarca(''); if (valor === 'source') { setFilterForma(''); setFirma(''); setSoloMedidos(false); setSoloConPerfil(false); } if (valor === 'headphone') { setTipoFuente(''); setFormaFuente(''); } }}
                aria-pressed={filterType === valor}
                className={cn("px-3 py-1.5 rounded-xl transition-all", filterType === valor && "bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-sm")}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          {filterType !== 'source' && (
            <select
              aria-label="Forma del auricular"
              value={filterForma}
              onChange={(e) => setFilterForma(e.target.value as FormaAuricular | '')}
              className={CLASE_SELECT}
            >
              <option value="">Todas las formas</option>
              {(Object.keys(ETIQUETA_FORMA) as FormaAuricular[]).map(f => (
                <option key={f} value={f}>{ETIQUETA_FORMA[f]}</option>
              ))}
            </select>
          )}

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
            <input
              type="search"
              aria-label="Buscar en el catálogo"
              placeholder="Filtrar por modelo o firma..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2.5 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-medium outline-none focus:border-[var(--c-primary)] w-full sm:w-56 shadow-sm"
            />
          </div>

          <button
            onClick={() => setMostrarFiltros(v => !v)}
            aria-expanded={mostrarFiltros}
            className={cn(
              "flex items-center gap-2 py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all",
              mostrarFiltros || filtrosActivos > 0 ? "bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]" : "bg-[var(--c-card-bg)] border-[var(--c-border)]"
            )}
          >
            <SlidersHorizontal className="w-4 h-4" /> Filtros{filtrosActivos > 0 ? ` (${filtrosActivos})` : ''}
          </button>

          {onCargarPropio && (
            <button
              onClick={onCargarPropio}
              title="Para equipos que no están en el catálogo"
              className="flex items-center gap-2 py-2.5 px-3 rounded-2xl text-xs font-bold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary-solid)] hover:text-[var(--c-on-primary)] transition-all shadow-sm"
            >
              <PackagePlus className="w-4 h-4" /> Cargar equipo propio
            </button>
          )}
        </div>
      </div>

      {mostrarFiltros && (
        <div className="p-5 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm flex flex-wrap items-center gap-3">
          <select aria-label="Marca" value={marca} onChange={(e) => setMarca(e.target.value)} className={CLASE_SELECT}>
            <option value="">Todas las marcas</option>
            {marcas.map(m => <option key={m} value={m}>{m}</option>)}
          </select>

          {filterType !== 'source' && (
            <>
              <select aria-label="Firma sonora" value={firma} onChange={(e) => setFirma(e.target.value)} className={CLASE_SELECT}>
                <option value="">Todas las firmas</option>
                {Object.entries(ETIQUETA_FIRMA).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                <input type="checkbox" checked={soloMedidos} onChange={(e) => setSoloMedidos(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
                Con medición FR
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                <input type="checkbox" checked={soloConPerfil} onChange={(e) => setSoloConPerfil(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
                Con perfil de EQ
              </label>
            </>
          )}

          {filterType !== 'headphone' && (
            <>
              <select aria-label="Tipo de fuente" value={tipoFuente} onChange={(e) => setTipoFuente(e.target.value)} className={CLASE_SELECT}>
                <option value="">Todos los tipos de fuente</option>
                {Object.entries(ETIQUETA_TIPO_FUENTE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select aria-label="Formato de la fuente" value={formaFuente} onChange={(e) => setFormaFuente(e.target.value)} className={CLASE_SELECT}>
                <option value="">Cualquier formato</option>
                <option value="dongle">Dongle</option>
                <option value="portable">Portátil</option>
                <option value="desktop">De escritorio</option>
              </select>
            </>
          )}

          {cantidadPropios > 0 && (
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
              <input type="checkbox" checked={soloPropios} onChange={(e) => setSoloPropios(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
              Solo mis equipos propios
            </label>
          )}

          <select aria-label="Ordenar por" value={orden} onChange={(e) => setOrden(e.target.value as Orden)} className={CLASE_SELECT}>
            {ordenesDisponibles.map(o => <option key={o.id} value={o.id}>Ordenar: {o.label}</option>)}
          </select>

          {filtrosActivos > 0 && (
            <button onClick={limpiarFiltros} className="text-xs font-extrabold text-[var(--c-primary)] hover:underline">Limpiar filtros</button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--c-text-muted)]">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--c-primary)]" />
          <p className="text-sm font-semibold">Cargando catálogo...</p>
        </div>
      ) : (
        <>
          <p className="text-xs font-semibold text-[var(--c-text-muted)]">
            Mostrando {Math.min(visibles, filtered.length)} de {filtered.length} equipos
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 min-[1400px]:grid-cols-3 gap-6">
            {filtered.slice(0, visibles).map(item => {
              const inInventory = inventory.includes(item.id);
              const isHp = item.type === 'headphone';
              const sensDudosa = isHp && SENSIBILIDAD_DUDOSA.has(item.sensitivityBasis || '');
              const etiquetaTipo = isHp
                ? [item.headphoneForm && ETIQUETA_FORMA[item.headphoneForm], item.acousticDesign && ETIQUETA_DISENO[item.acousticDesign], item.driverType && ETIQUETA_TRANSDUCTOR[item.driverType]]
                    .filter(Boolean).join(' • ') || 'Auricular'
                : [item.typeLabel, item.formFactor].filter(Boolean).join(' • ');

              return (
                <div
                  key={item.id}
                  data-testid="tarjeta-equipo"
                  className="rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] flex items-center justify-center shrink-0">
                          {isHp ? <Headphones className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)] block truncate">
                            {etiquetaTipo}
                          </span>
                          <h2 className="text-base font-extrabold text-[var(--c-text)] leading-tight">{item.name}</h2>
                        </div>
                      </div>

                      {item.propio && (
                        <span title="Equipo que cargaste vos: solo lo ves en tu cuenta" className="px-2.5 py-1 rounded-full text-[10px] font-black bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border border-[var(--c-primary)] shrink-0 flex items-center gap-1">
                          <UserRound className="w-3 h-3" /> Propio
                        </span>
                      )}
                      {isHp && item.dacIntegrado && (
                        <span title="Trae su propio DAC y amplificador: suena conectado directo a la PC o al teléfono" data-testid="pastilla-dac-integrado" className="px-2.5 py-1 rounded-full text-[10px] font-black bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border border-[var(--c-primary)] shrink-0 flex items-center gap-1">
                          <Cpu className="w-3 h-3" /> DAC
                        </span>
                      )}
                      {isHp && item.hasMeasurement && (
                        <span title="Tiene medición de respuesta en frecuencia" className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 shrink-0 flex items-center gap-1">
                          <LineChart className="w-3 h-3" /> FR
                        </span>
                      )}
                    </div>

                    {/* Ficha técnica compacta */}
                    {isHp ? (
                      <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-center text-xs">
                        <div>
                          <p className="text-[10px] text-[var(--c-text-muted)] font-bold">Impedancia</p>
                          <p className="font-black text-[var(--c-text)]">{item.impedance}Ω</p>
                        </div>
                        <div title={
                          item.needsEnergizer ? `Electrostático: el fabricante la expresa por 100 V (${item.sensitivityPublished || 's/d'})`
                            : sensDudosa ? 'El fabricante no aclara la unidad o no publica el dato: puede variar ±10-15 dB'
                            : 'Sensibilidad normalizada a dB SPL/mW'
                        }>
                          <p className="text-[10px] text-[var(--c-text-muted)] font-bold">Sensibilidad</p>
                          {item.needsEnergizer ? (
                            <p className="font-black text-[var(--c-text)]">por 100 V</p>
                          ) : (
                            <p className={cn("font-black flex items-center justify-center gap-1", sensDudosa ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--c-text)]')}>
                              {item.sensitivity ?? 's/d'}{item.sensitivity !== null && item.sensitivity !== undefined && ' dB/mW'}
                              {sensDudosa && <AlertTriangle className="w-3 h-3" />}
                            </p>
                          )}
                        </div>
                        <div title={item.signatureOrigin === 'heuristica_fr' ? 'Estimada a partir de la medición de respuesta en frecuencia' : undefined}>
                          <p className="text-[10px] text-[var(--c-text-muted)] font-bold">Firma</p>
                          <p className="font-black text-[var(--c-primary)]">{ETIQUETA_FIRMA[item.signature || ''] || 's/d'}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-center text-xs">
                        <div className="col-span-2">
                          <p className="text-[10px] text-[var(--c-text-muted)] font-bold">Potencia</p>
                          <p className="font-black text-emerald-600 dark:text-emerald-400 truncate" title={item.power}>{item.power}</p>
                        </div>
                        <div title="Impedancia de salida: conviene que sea al menos 8 veces menor que la del auricular">
                          <p className="text-[10px] text-[var(--c-text-muted)] font-bold">Z salida</p>
                          <p className="font-black text-[var(--c-text)]">{item.outputImpedance != null ? `${item.outputImpedance}Ω` : 's/d'}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={() => setFicha(item)}
                        className="flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors"
                      >
                        <Info className="w-3.5 h-3.5" /> Ver ficha
                      </button>
                      <button
                        onClick={() => toggleComparar(item)}
                        aria-pressed={aComparar.includes(item.id)}
                        className={cn(
                          "flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border transition-colors",
                          aComparar.includes(item.id)
                            ? "bg-[var(--c-secondary-light)] border-[var(--c-secondary)] text-[var(--c-secondary-dark)]"
                            : "bg-[var(--c-bg)] border-[var(--c-border)] hover:border-[var(--c-secondary)]"
                        )}
                      >
                        <Scale className="w-3.5 h-3.5" /> {aComparar.includes(item.id) ? 'Comparando' : 'Comparar'}
                      </button>
                    </div>
                    {item.propio && onEditarPropio && onBorrarPropio && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => onEditarPropio(item)}
                          className="flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Editar
                        </button>
                        <button
                          onClick={() => onBorrarPropio(item)}
                          className="flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 bg-[var(--c-bg)] border border-[var(--c-border)] text-rose-600 dark:text-rose-400 hover:border-rose-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Borrar
                        </button>
                      </div>
                    )}
                    <button
                      onClick={() => toggleInventory(item.id)}
                      className={cn(
                        "w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-xs",
                        inInventory
                          ? "bg-[var(--c-bg)] text-[var(--c-text-muted)] border border-[var(--c-border)]"
                          : "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary-solid)] hover:text-[var(--c-on-primary)]"
                      )}
                    >
                      {inInventory ? <><CheckCircle2 className="w-4 h-4 text-emerald-500"/> En mi inventario</> : <><Plus className="w-4 h-4"/> Agregar al inventario</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {visibles < filtered.length && (
            <div className="flex justify-center">
              <button
                onClick={() => setVisibles(v => v + TAMANO_PAGINA)}
                className="px-6 py-3 rounded-2xl text-xs font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors"
              >
                Mostrar {Math.min(TAMANO_PAGINA, filtered.length - visibles)} más
              </button>
            </div>
          )}
        </>
      )}

      {itemsAComparar.length > 0 && (
        <div className="sticky bottom-4 z-10 flex justify-center">
          <div className="flex items-center gap-3 px-4 py-3 rounded-full bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-xl text-xs font-bold">
            <Scale className="w-4 h-4 text-[var(--c-secondary)]" />
            <span>{itemsAComparar.length} de {MAX_COMPARAR} para comparar</span>
            <button
              onClick={() => setComparando(true)}
              disabled={itemsAComparar.length < 2}
              className="px-4 py-1.5 rounded-full text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] disabled:opacity-40"
            >
              Comparar
            </button>
            <button onClick={() => setAComparar([])} className="text-[var(--c-text-muted)] hover:text-[var(--c-text)]">Vaciar</button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {ficha && <FichaEquipo item={ficha} onClose={() => setFicha(null)} />}
        {comparando && itemsAComparar.length >= 2 && <ComparadorEquipos items={itemsAComparar} onClose={() => setComparando(false)} />}
      </AnimatePresence>

      {/* Atribución obligatoria por las licencias de los datasets (CC BY / CC BY-SA) */}
      {fuentesDatos.length > 0 && (
        <footer className="pt-6 border-t border-[var(--c-border)] space-y-1">
          <p className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">Fuentes de datos</p>
          {fuentesDatos.map(f => (
            <p key={f.id} className="text-[11px] text-[var(--c-text-muted)]">
              {f.atribucion}{' '}
              {f.url ? (
                <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--c-primary)]">
                  {f.licencia}
                </a>
              ) : f.licencia}
            </p>
          ))}
        </footer>
      )}
    </div>
  );
}
