// =========================================================================
// MIXXMATCH FRONTEND - VISTA ECUALIZAR
// Perfiles de EQ propios y oficiales: crear, importar, clonar, activar y borrar; editar bandas con
// faders, AutoEQ, resultado previsto contra el target, escuchar el EQ y exportarlo.
// =========================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Plus, Download, Sparkles, FolderHeart, X, FileInput } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { peqService, type CustomConfigDB, type DSPProfileDB, type PEQBand } from '../../../services/peqService';
import { DynamicPEQGraph, ProfileList, LiveDpsMonitor, ExportPeqPanel } from './PeqComponents';
import { ResultadoEqGraph } from './ResultadoEqGraph';
import { AutoEqPanel } from './AutoEqPanel';
import { EscuchaEq } from './EscuchaEq';
import { importarTextoEq } from './peq';
import { funcionDisponible } from '../../../plataforma/funciones';
import { cn } from '../../components/ui/utils';
import { confirmar } from '../../components/Confirmar';

interface ProfilesTabProps {
  usuario: Usuario | null;
  catalog: CatalogItem[];
  selectedHpId: string | '';
  setSelectedHpId: (id: string) => void;
  selectedSrcId: string | '';
}

// Vista Ecualizar completa
export function ProfilesTab({ usuario, catalog, selectedHpId, setSelectedHpId, selectedSrcId }: ProfilesTabProps) {
  const headphones = useMemo(() => catalog.filter(c => c.type === 'headphone'), [catalog]);
  const [configs, setConfigs] = useState<CustomConfigDB[]>([]);
  const [officialProfiles, setOfficialProfiles] = useState<DSPProfileDB[]>([]);
  const [selectedConfig, setSelectedConfig] = useState<CustomConfigDB | null>(null);
  const [isBypassActive, setIsBypassActive] = useState(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'custom' | 'official'>('custom');
  // IDs de perfiles con faders modificados que todavía no se guardaron
  const [idsConCambios, setIdsConCambios] = useState<Set<string>>(new Set());

  // Avisa antes de cerrar la pestaña si quedan cambios sin guardar
  useEffect(() => {
    if (idsConCambios.size === 0) return;
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [idsConCambios]);

  // Perfil pedido en la URL (?perfil=): un enlace a la app o un archivo recién guardado en la cuenta
  const [params] = useSearchParams();
  const perfilPedido = params.get('perfil');

  const cargarConfigs = async (pedido: string | null = null) => {
    if (!usuario?.id) return;
    try {
      setIsLoading(true);
      const data = await peqService.getCustomConfigs(String(usuario.id));
      setConfigs(data);

      const elegida = pedido ? data.find(c => c.id === pedido) : undefined;
      if (pedido && !elegida) toast.error('Ese perfil no está en tu cuenta.');
      const activa = elegida || data.find(c => c.is_active) || data[0] || null;
      setSelectedConfig(activa);
      if (elegida) setViewMode('custom');
    } catch {
      toast.error('No se pudieron cargar tus perfiles PEQ');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    cargarConfigs(perfilPedido);
  }, [usuario, perfilPedido]);

  // Cargar oficiales del auricular seleccionado
  useEffect(() => {
    // Se limpia la lista para no mostrar oficiales del auricular anterior si la carga falla
    setOfficialProfiles([]);
    if (!selectedHpId) return;

    const cargarOficiales = async () => {
      try {
        const perfiles = await peqService.getOfficialProfiles(selectedHpId);
        setOfficialProfiles(perfiles);
      } catch {
        console.warn('Sin perfiles oficiales para este auricular.');
      }
    };

    cargarOficiales();
  }, [selectedHpId]);

  const handleClonarOficial = async (perfilId: string) => {
    if (!usuario?.id) {
      toast.error('Debes iniciar sesión para clonar perfiles');
      return;
    }
    if (!selectedHpId) {
      toast.error('Selecciona un auricular primero');
      return;
    }

    try {
      const nuevaConfig = await peqService.clonarOficial(selectedHpId, perfilId);
      toast.success('¡Perfil oficial clonado a tu biblioteca!');
      // El backend deja activo el clon y desactiva los demás perfiles de ese auricular
      setConfigs(prev => [
        nuevaConfig,
        ...prev.map(c => c.headphone_id === nuevaConfig.headphone_id ? { ...c, is_active: false } : c)
      ]);
      setSelectedConfig(nuevaConfig);
      setViewMode('custom');
    } catch (err: any) {
      toast.error(err.message || 'Error al clonar perfil oficial');
    }
  };

  const handleBandChange = (bandNumber: number, field: 'gain' | 'frequency' | 'q_factor', value: number) => {
    if (!selectedConfig) return;

    const updatedSettings = selectedConfig.peq_settings.map(b => 
      b.band === bandNumber ? { ...b, [field]: value } : b
    );
    const updatedConfig = { ...selectedConfig, peq_settings: updatedSettings };

    setSelectedConfig(updatedConfig);
    setConfigs(prev => prev.map(c => c.id === updatedConfig.id ? updatedConfig : c));
    setIdsConCambios(prev => new Set(prev).add(updatedConfig.id));
  };

  // AutoEQ: reemplaza las bandas del perfil seleccionado (quedan sin guardar, para escucharlas antes)
  const handleAplicarAutoEq = (bandas: PEQBand[]) => {
    if (!selectedConfig) return;
    const actualizado = { ...selectedConfig, peq_settings: bandas };
    setSelectedConfig(actualizado);
    setConfigs(prev => prev.map(c => c.id === actualizado.id ? actualizado : c));
    setIdsConCambios(prev => new Set(prev).add(actualizado.id));
    toast.success('EQ generado aplicado: escuchalo y guardá los cambios si te convence');
  };

  const handleGuardarCambios = async () => {
    if (!usuario?.id || !selectedConfig) return;
    try {
      await peqService.actualizarConfig(String(usuario.id), selectedConfig.id, {
        peq_settings: selectedConfig.peq_settings
      });
      setIdsConCambios(prev => {
        const next = new Set(prev);
        next.delete(selectedConfig.id);
        return next;
      });
      toast.success('Curva PEQ guardada');
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar cambios');
    }
  };

  const handleActivateProfile = async (id: string) => {
    if (!usuario?.id) return;
    try {
      await peqService.actualizarConfig(String(usuario.id), id, { is_active: true });
      // El backend solo desactiva los perfiles del mismo auricular
      const activado = configs.find(c => c.id === id);
      setConfigs(prev => prev.map(c =>
        c.id === id ? { ...c, is_active: true }
          : c.headphone_id === activado?.headphone_id ? { ...c, is_active: false }
          : c
      ));
      toast.success('Perfil aplicado');
    } catch {
      toast.error('Error al activar perfil');
    }
  };

  const handleEliminarConfig = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!usuario?.id) return;
    const nombre = configs.find(c => c.id === id)?.config_name;
    const acepto = await confirmar({
      titulo: nombre ? `¿Borrar el perfil «${nombre}»?` : '¿Borrar este perfil?',
      detalle: 'Se borra de tu cuenta y no se puede deshacer.',
      confirmar: 'Borrar',
      peligro: true
    });
    if (!acepto) return;

    try {
      await peqService.eliminarConfig(String(usuario.id), id);
      toast.success('Perfil eliminado');
      const rest = configs.filter(c => c.id !== id);
      setConfigs(rest);
      if (selectedConfig?.id === id) setSelectedConfig(rest[0] || null);
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar');
    }
  };

  const handleCreateNewConfig = async (name: string, hpId: string, bandasImportadas?: PEQBand[]) => {
    if (!usuario?.id) {
      toast.error('Debes iniciar sesión para crear perfiles');
      return;
    }

    const defaultBands: PEQBand[] = bandasImportadas && bandasImportadas.length > 0 ? bandasImportadas : [
      { band: 1, type: 'LowShelf', frequency: 105, gain: 0, q_factor: 0.71 },
      { band: 2, type: 'Peak', frequency: 1000, gain: 0, q_factor: 1.0 },
      { band: 3, type: 'HighShelf', frequency: 8000, gain: 0, q_factor: 0.71 }
    ];

    try {
      const nueva = await peqService.crearConfig(String(usuario.id), {
        headphone_id: hpId || selectedHpId || headphones[0]?.id || '',
        source_id: selectedSrcId || null,
        config_name: name,
        peq_settings: defaultBands,
        is_active: false
      });

      setConfigs(prev => [nueva, ...prev]);
      setSelectedConfig(nueva);
      toast.success(`Perfil '${name}' creado`);
    } catch (err: any) {
      toast.error(err.message || 'Error al crear perfil');
    }
  };

  const hpSeleccionadoNombre = catalog.find(c => c.id === selectedHpId)?.name || 'Auricular';
  // AutoEQ trabaja sobre el auricular del perfil abierto o, si no hay ninguno, sobre el de la cadena
  const hpAutoEq = catalog.find(c => c.id === (selectedConfig?.headphone_id || selectedHpId));

  return (
    <div className="space-y-8 relative">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-[var(--c-text)] tracking-tight mb-1 flex items-center gap-2">
            <FolderHeart className="w-7 h-7 text-[var(--c-primary)]" /> Laboratorio DSP & Perfiles
          </h1>
          <p className="text-[var(--c-text-muted)] text-sm">
            Personaliza tus ecualizaciones o clona presets de la comunidad (AutoEQ, oratory1990, Rtings) vía OPRA.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)]">
            <button
              onClick={() => setViewMode('custom')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all",
                viewMode === 'custom' ? "bg-[var(--c-primary)] text-white shadow-sm" : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
              )}
            >
              Mis Perfiles ({configs.length})
            </button>
            <button
              onClick={() => setViewMode('official')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5",
                viewMode === 'official' ? "bg-[var(--c-primary)] text-white shadow-sm" : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
              )}
            >
              <Sparkles className="w-3.5 h-3.5" /> Oficiales ({officialProfiles.length})
            </button>
          </div>

          <button 
            onClick={() => setIsNewModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary)] hover:text-white transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" /> Nuevo Perfil
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-4">
          {viewMode === 'custom' ? (
            <>
              <p className="text-xs font-black uppercase tracking-widest text-[var(--c-text-muted)] px-1">
                Tus Configuraciones ({configs.length})
              </p>
              <ProfileList 
                configs={configs} 
                catalog={catalog}
                selectedId={selectedConfig?.id || ''} 
                onSelect={setSelectedConfig} 
                onActivate={handleActivateProfile} 
                onDelete={handleEliminarConfig}
              />
            </>
          ) : (
            <>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)] block">
                  Filtrar Oficiales por Auricular:
                </label>
                <select
                  value={selectedHpId}
                  onChange={(e) => setSelectedHpId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer"
                >
                  {headphones.map(hp => (
                    <option key={hp.id} value={hp.id}>
                      {hp.name}{hp.officialProfiles ? ` (${hp.officialProfiles} ${hp.officialProfiles === 1 ? 'perfil' : 'perfiles'})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3 pt-2">
                {officialProfiles.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-[var(--c-border)] text-center text-xs text-[var(--c-text-muted)]">
                    No hay perfiles oficiales registrados para {hpSeleccionadoNombre}.
                  </div>
                ) : (
                  officialProfiles.map(prof => (
                    <div
                      key={prof.id}
                      className="p-5 rounded-[2rem] border border-[var(--c-border)] bg-[var(--c-card-bg)] shadow-sm space-y-3"
                    >
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-[var(--c-primary)] bg-[var(--c-primary-light)] px-2.5 py-0.5 rounded-full">
                          {prof.author || 'Oficial'}
                        </span>
                        <h4 className="font-extrabold text-sm text-[var(--c-text)] mt-1.5">
                          {prof.target_name || prof.details || 'Perfil sin curva objetivo'}
                        </h4>
                        <p className="text-[10px] text-[var(--c-text-muted)]">
                          {prof.target_name && prof.details ? `${prof.details} • ` : ''}
                          {prof.bandas ?? '?'} bandas{prof.preamp_db !== null && prof.preamp_db !== undefined ? ` • preamp ${Number(prof.preamp_db).toFixed(1)} dB` : ''}
                        </p>
                      </div>

                      <button
                        onClick={() => handleClonarOficial(prof.id)}
                        className="w-full py-2.5 rounded-xl text-xs font-bold bg-[var(--c-secondary)] text-white hover:opacity-90 flex items-center justify-center gap-2 shadow-sm transition-opacity"
                      >
                        <Download className="w-3.5 h-3.5" /> Clonar para Modificar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-2 space-y-8">
          {funcionDisponible('autoEq') && (
            <AutoEqPanel
              hp={hpAutoEq}
              catalog={catalog}
              nombrePerfil={selectedConfig?.config_name}
              onAplicar={selectedConfig ? handleAplicarAutoEq : undefined}
              onCrear={(nombre, bandas) => handleCreateNewConfig(nombre, hpAutoEq?.id || '', bandas)}
            />
          )}
          {selectedConfig ? (
            <>
              <ResultadoEqGraph
                hp={catalog.find(c => c.id === selectedConfig.headphone_id)}
                bandas={selectedConfig.peq_settings}
                isBypass={isBypassActive}
              />
              <DynamicPEQGraph peqSettings={selectedConfig.peq_settings} isBypass={isBypassActive} />
              <LiveDpsMonitor 
                activeConfig={selectedConfig} 
                onBandChange={handleBandChange}
                onSave={handleGuardarCambios}
                hayCambios={idsConCambios.has(selectedConfig.id)}
                isBypass={isBypassActive}
                setIsBypass={setIsBypassActive}
              />
              {funcionDisponible('escuchaEq') && (
                <EscuchaEq
                  bandas={isBypassActive ? [] : selectedConfig.peq_settings}
                  descripcion={`Escuchá «${selectedConfig.config_name}» tal como está ahora, aunque no hayas guardado los cambios.`}
                />
              )}
              <ExportPeqPanel
                nombre={selectedConfig.config_name}
                bandas={selectedConfig.peq_settings}
                perfilId={selectedConfig.id}
                auricular={(hp => (hp ? { id: hp.id, nombre: hp.name } : null))(headphones.find(h => h.id === selectedConfig.headphone_id))}
              />
            </>
          ) : (
            <div className="p-12 text-center rounded-[2rem] border border-[var(--c-border)] text-[var(--c-text-muted)] font-medium bg-[var(--c-card-bg)]">
              {isLoading ? 'Cargando curvas de audio...' : 'Selecciona o clona un perfil para comenzar a calibrar faders.'}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isNewModalOpen && (
          <NewPresetModal
            catalog={catalog}
            hpInicial={selectedHpId}
            onClose={() => setIsNewModalOpen(false)} 
            onCreate={handleCreateNewConfig} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}


// =========================================================================
// MÓDULO 8: MODALES
// =========================================================================
function NewPresetModal({ catalog, hpInicial, onClose, onCreate }: {
  catalog: CatalogItem[];
  hpInicial: string;
  onClose: () => void;
  onCreate: (name: string, hpId: string, bandas?: PEQBand[]) => void;
}) {
  const headphones = catalog.filter(c => c.type === 'headphone');
  const [presetName, setPresetName] = useState('');
  const [selectedHpId, setSelectedHpId] = useState(hpInicial || headphones[0]?.id || '');
  const [importar, setImportar] = useState(false);
  const [textoEq, setTextoEq] = useState('');
  const importado = useMemo(() => (textoEq.trim() ? importarTextoEq(textoEq) : null), [textoEq]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    if (importar) {
      if (!importado || importado.bandas.length === 0) {
        toast.error('No se encontraron filtros válidos en el texto pegado');
        return;
      }
      if (importado.descartadas > 0) toast.info(`Se descartaron ${importado.descartadas} filtro(s) no compatibles o fuera de rango`);
    }
    onCreate(presetName, selectedHpId, importar ? importado?.bandas : undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        role="dialog"
        aria-modal="true"
        aria-label="Nuevo perfil PEQ"
        className="w-full max-w-md max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6"
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] flex items-center justify-center text-[var(--c-primary-dark)]">
            <Plus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black">Nuevo Perfil PEQ</h2>
            <p className="text-xs text-[var(--c-text-muted)] font-medium">Asigna un nombre y auricular asociado</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">Nombre del Perfil</label>
            <input 
              type="text"
              required
              placeholder="Ej. Realce de Voces / Graves"
              maxLength={100}
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-semibold outline-none focus:border-[var(--c-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">Auricular</label>
            <select
              value={selectedHpId}
              onChange={(e) => setSelectedHpId(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-semibold outline-none focus:border-[var(--c-primary)] cursor-pointer"
            >
              {headphones.map(hp => (
                <option key={hp.id} value={hp.id}>{hp.name}</option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
            <input type="checkbox" checked={importar} onChange={(e) => setImportar(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
            <FileInput className="w-4 h-4 text-[var(--c-primary)]" /> Importar un EQ existente (Equalizer APO, AutoEQ, squig.link)
          </label>

          {importar && (
            <div className="space-y-1.5">
              <textarea
                aria-label="Texto del EQ a importar"
                rows={6}
                placeholder={'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain 5.5 dB Q 0.70\nFilter 2: ON LSC Fc 105 Hz Gain 3.0 dB Q 0.71'}
                value={textoEq}
                onChange={(e) => setTextoEq(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-mono outline-none focus:border-[var(--c-primary)]"
              />
              <p className="text-[11px] font-medium text-[var(--c-text-muted)]">¿Lo tenés en un archivo? Arrastrá el .txt o el .mixxeq a la ventana.</p>
              {importado && (
                <p className={cn("text-[11px] font-bold", importado.bandas.length > 0 ? 'text-emerald-600' : 'text-rose-600')}>
                  {importado.bandas.length} filtro(s) reconocido(s){importado.descartadas > 0 ? ` • ${importado.descartadas} descartado(s)` : ''}
                  {importado.preampDb !== null ? ` • el preamp (${importado.preampDb} dB) se recalcula al exportar` : ''}
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl font-extrabold text-sm text-white bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] shadow-md hover:scale-[1.02] transition-all mt-4"
          >
            Guardar Configuración
          </button>
        </form>
      </motion.div>
    </div>
  );
}
