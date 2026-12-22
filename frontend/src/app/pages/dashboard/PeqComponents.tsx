// =========================================================================
// MIXXMATCH FRONTEND - PIEZAS DEL ECUALIZADOR
// Gráfico de la curva del EQ, lista de perfiles, monitor con faders por banda y el panel de
// exportación (por app de destino y, en la app de escritorio, aplicar a todo el sistema).
// =========================================================================

import React, { useMemo, useState } from 'react';
import { BarChart2, SlidersHorizontal, Check, Download, FileDown, Share2, Sparkles, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { type CatalogItem } from '../../../services/catalogService';
import { type CustomConfigDB, type PEQBand } from '../../../services/peqService';
import { cn } from '../../components/ui/utils';
import { frecuenciasLog, gananciaTotal, SLIDER_MAX, sliderAFrecuencia, frecuenciaASlider, DESTINOS_EXPORTACION, textoExportacion, type DestinoExportacion } from './peq';
import { SoloEn } from '../../../plataforma/SoloEn';
import { enlaceApp } from '../../../plataforma/enlaces';
import { AbrirEnLaApp } from '../../components/AbrirEnLaApp';
import { armarMixxeq, nombreDeArchivo, type AuricularDelPerfil } from './mixxeq';
import { EqSistemaPanel } from './EqSistemaPanel';
import { useGraficos } from '../../../configuracion/useApariencia';
import { leerPreferencia } from '../../../configuracion/usePreferencias';

// Props del gráfico del EQ
export interface DynamicPEQGraphProps {
  peqSettings: PEQBand[];
  isBypass: boolean;
  // Sin la pastilla "EQ aplicado" / "Bypass" (por ejemplo, en una vista previa, donde nada se aplicó)
  sinEstado?: boolean;
}
// Curva de respuesta del EQ (plana si está en bypass)
export function DynamicPEQGraph({ peqSettings, isBypass, sinEstado = false }: DynamicPEQGraphProps) {
  const graficos = useGraficos();
  const chartData = useMemo(() => {
    return frecuenciasLog(60).map(f => {
      const freq = Math.round(f);
      const totalGain = isBypass ? 0 : gananciaTotal(peqSettings, f);

      return {
        freq: freq >= 1000 ? `${(freq / 1000).toFixed(1)}k` : `${freq}`,
        db: Number(totalGain.toFixed(2))
      };
    });
  }, [peqSettings, isBypass]);

  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold flex items-center gap-2">
          <BarChart2 className="w-5 h-5 text-[var(--c-primary)]" /> Curva Resultante del Filtro (dB)
        </h3>
        {!sinEstado && (
          <span className={cn("text-xs font-extrabold px-3 py-1 rounded-full border", isBypass ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30" : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30")}>
            {isBypass ? "Bypass activo (plano)" : "EQ aplicado"}
          </span>
        )}
      </div>

      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            {graficos.rejilla && <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" vertical={false} />}
            <XAxis dataKey="freq" tick={{ fill: 'var(--c-text-muted)', fontSize: 10 }} axisLine={false} />
            <YAxis domain={[-10, 10]} tick={{ fill: 'var(--c-text-muted)', fontSize: 10 }} axisLine={false} />
            <Tooltip contentStyle={{ backgroundColor: 'var(--c-card-bg)', borderColor: 'var(--c-border)', borderRadius: '1rem', fontSize: 12 }} />
            <Area type="monotone" dataKey="db" stroke={isBypass ? "var(--c-text-muted)" : "var(--c-primary)"} fill={isBypass ? "transparent" : "var(--c-primary-light)"} strokeWidth={3 * graficos.grosor} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// Props de la lista de perfiles
export interface ProfileListProps {
  configs: CustomConfigDB[];
  catalog: CatalogItem[];
  selectedId: string;
  onSelect: (cfg: CustomConfigDB) => void;
  onActivate: (id: string) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}
// Lista de perfiles del usuario: elegir, activar y borrar
export function ProfileList({ configs, catalog, selectedId, onSelect, onActivate, onDelete }: ProfileListProps) {
  return (
    <div className="space-y-3">
      {configs.map(cfg => {
        const hpNombre = catalog.find(c => c.id === cfg.headphone_id)?.name || 'Auricular';
        return (
          <div
            key={cfg.id}
            onClick={() => onSelect(cfg)}
            className={cn(
              "p-5 rounded-[2rem] border transition-all duration-300 cursor-pointer group relative flex flex-col justify-between bg-[var(--c-card-bg)]",
              selectedId === cfg.id ? "border-[var(--c-primary)] shadow-md" : "border-[var(--c-border)] hover:bg-[var(--c-card-bg-hover)] shadow-sm"
            )}
          >
            <div className="flex items-start justify-between mb-4 gap-2">
              {/* El nombre es el botón que elige el perfil (con el mouse sirve toda la tarjeta) */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelect(cfg); }}
                aria-pressed={selectedId === cfg.id}
                className="min-w-0 text-left rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
              >
                <span className="block font-extrabold text-sm truncate group-hover:text-[var(--c-primary)] transition-colors">
                  {cfg.config_name}
                </span>
                <span className="block text-xs font-semibold text-[var(--c-text-muted)] mt-0.5 truncate">
                  {hpNombre}
                </span>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={(e) => { e.stopPropagation(); onActivate(cfg.id); }}
                  className={cn(
                    "p-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5",
                    cfg.is_active ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" : "bg-[var(--c-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]"
                  )}
                >
                  {cfg.is_active ? <><Check className="w-3.5 h-3.5" /> Activo</> : "Aplicar"}
                </button>
                <button
                  onClick={(e) => onDelete(cfg.id, e)}
                  title="Eliminar perfil"
                  aria-label={`Eliminar el perfil ${cfg.config_name}`}
                  className="p-2 rounded-xl text-xs font-bold text-rose-500 border border-transparent hover:border-rose-200 dark:hover:border-rose-500/30 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--c-text-muted)] border-t border-[var(--c-border)] pt-3 mt-1">
              <span>{cfg.peq_settings.length} bandas PEQ</span>
              <span>{new Date(cfg.created_at).toLocaleDateString('es-AR')}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Props del monitor de bandas
export interface LiveMonitorProps {
  activeConfig: CustomConfigDB;
  onBandChange: (bandNumber: number, field: 'gain' | 'frequency' | 'q_factor', value: number) => void;
  onSave?: () => void;
  hayCambios?: boolean;
  isBypass: boolean;
  setIsBypass: (v: boolean) => void;
}
// Faders de cada banda, bypass y guardar cambios
export function LiveDpsMonitor({ activeConfig, onBandChange, onSave, hayCambios, isBypass, setIsBypass }: LiveMonitorProps) {
  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--c-border)] pb-4">
        <h3 className="text-base font-black tracking-tight flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-[var(--c-secondary)]" /> Ecualizador Paramétrico (PEQ)
        </h3>
        <div className="flex items-center gap-2">
          {hayCambios && (
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
              Cambios sin guardar
            </span>
          )}
          {onSave && (
            <button
              onClick={onSave}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] hover:opacity-90 shadow-sm transition-all"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar</span>
            </button>
          )}
          <button 
            onClick={() => {
              const next = !isBypass;
              setIsBypass(next);
              toast(next ? 'Vista previa en bypass: respuesta plana' : 'Vista previa con la ecualización aplicada');
            }}
            className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-xl font-extrabold text-xs transition-all border shadow-sm",
              isBypass ? "bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-500/40" : "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-[var(--c-primary-light)]"
            )}
          >
            <span>{isBypass ? "Bypass (plano)" : "EQ aplicado"}</span>
          </button>
        </div>
      </div>

      <div className={cn("space-y-4 transition-opacity duration-300", isBypass && "opacity-40 pointer-events-none")}>
        {activeConfig.peq_settings.map(band => (
          <div 
            key={band.band} 
            className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-3"
          >
            <div className="flex items-center justify-between font-bold text-xs">
              <div className="flex items-center gap-2 text-[var(--c-text)]">
                <span className="w-6 h-6 rounded-lg bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] flex items-center justify-center font-black">
                  B{band.band}
                </span>
                <span>Tipo: {band.type}</span>
              </div>
              <span className={cn("font-black px-2.5 py-0.5 rounded-lg bg-[var(--c-card-bg)] border border-[var(--c-border)]", band.gain >= 0 ? "text-emerald-500" : "text-rose-500")}>
                {band.gain >= 0 ? `+${band.gain}` : band.gain} dB
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-[var(--c-text-muted)]">
                  <span>Ganancia</span>
                  <span>{band.gain} dB</span>
                </div>
                <input
                  type="range"
                  aria-label={`Ganancia de la banda ${band.band}`}
                  min={Math.min(-12, Math.floor(band.gain))}
                  max={Math.max(12, Math.ceil(band.gain))}
                  step="0.5"
                  value={band.gain}
                  onChange={(e) => onBandChange(band.band, 'gain', parseFloat(e.target.value))}
                  className="w-full accent-[var(--c-primary)] cursor-pointer h-1.5 bg-[var(--c-card-bg)] rounded-lg appearance-none border border-[var(--c-border)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-[var(--c-text-muted)]">
                  <span>Frecuencia</span>
                  <span className="text-[var(--c-text)] font-extrabold">{band.frequency} Hz</span>
                </div>
                <input
                  type="range"
                  aria-label={`Frecuencia de la banda ${band.band}`}
                  min="0"
                  max={SLIDER_MAX}
                  step="1"
                  value={frecuenciaASlider(band.frequency)}
                  onChange={(e) => onBandChange(band.band, 'frequency', sliderAFrecuencia(parseInt(e.target.value)))}
                  className="w-full accent-[var(--c-secondary)] cursor-pointer h-1.5 bg-[var(--c-card-bg)] rounded-lg appearance-none border border-[var(--c-border)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-[var(--c-text-muted)]">
                  <span>Factor Q</span>
                  <span className="text-[var(--c-text)] font-mono">{band.q_factor}</span>
                </div>
                <input
                  type="range"
                  aria-label={`Factor Q de la banda ${band.band}`}
                  min="0.1"
                  max={Math.max(5, Math.ceil(band.q_factor))}
                  step="0.1"
                  value={band.q_factor}
                  onChange={(e) => onBandChange(band.band, 'q_factor', parseFloat(e.target.value))}
                  className="w-full accent-[var(--c-accent)] cursor-pointer h-1.5 bg-[var(--c-card-bg)] rounded-lg appearance-none border border-[var(--c-border)]"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Props del panel de exportación
export interface ExportPanelProps {
  nombre: string;
  bandas: PEQBand[];
  // Auricular del perfil (va en el .mixxeq) e ID del perfil en la cuenta (para "Abrir en la app")
  auricular?: AuricularDelPerfil | null;
  perfilId?: string;
}

// Un archivo por app de destino: cada una importa el paramétrico de AutoEQ/Equalizer APO o el GraphicEQ
// (ver peq.ts), más el perfil completo de MixxMatch (.mixxeq) y, en la web, "Abrir en la app"
export function ExportPeqPanel({ nombre, bandas, auricular = null, perfilId }: ExportPanelProps) {
  const [destino, setDestino] = useState<DestinoExportacion>(() => leerPreferencia<DestinoExportacion>('audio.formatoExportacion'));
  const textoAPO = useMemo(() => textoExportacion(bandas, destino), [bandas, destino]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textoAPO);
      toast.success('Configuración PEQ copiada');
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  // Descarga un texto como archivo
  const descargar = (texto: string, archivo: string, tipo: string) => {
    const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
    const a = document.createElement('a');
    a.href = url;
    a.download = archivo;
    a.click();
    URL.revokeObjectURL(url);
  };
  const handleDescargar = () => descargar(`${textoAPO}\n`, nombreDeArchivo(`${nombre}${DESTINOS_EXPORTACION[destino].sufijo}`, '.txt'), 'text/plain');
  // Perfil completo de MixxMatch: se abre con doble clic en la app o arrastrándolo a la ventana
  const handleDescargarMixxeq = () => descargar(armarMixxeq({ nombre, auricular, bandas }), nombreDeArchivo(nombre, '.mixxeq'), 'application/json');

  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
      <div>
        <h3 className="text-base font-black tracking-tight mb-1 flex items-center gap-2">
          <Download className="w-5 h-5 text-[var(--c-primary)]" /> Exportación de Configuración PEQ
        </h3>
        <p className="text-xs text-[var(--c-text-muted)]">{DESTINOS_EXPORTACION[destino].instrucciones}</p>
      </div>

      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="App de destino">
        {(Object.keys(DESTINOS_EXPORTACION) as DestinoExportacion[]).map(d => (
          <button
            key={d}
            role="radio"
            aria-checked={destino === d}
            onClick={() => setDestino(d)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-bold border transition-all",
              destino === d ? "bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] border-[var(--c-primary-solid)] shadow-md" : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
            )}
          >
            {DESTINOS_EXPORTACION[d].label}
          </button>
        ))}
      </div>

      <textarea
        readOnly
        aria-label="Texto para exportar"
        value={textoAPO}
        className="w-full h-24 p-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-mono font-bold leading-relaxed text-[var(--c-text-muted)] resize-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]"
      />

      <div className="flex gap-4">
        <button 
          onClick={handleCopy}
          className="flex-1 py-3 rounded-xl text-xs font-extrabold border border-[var(--c-border)] bg-[var(--c-bg)] text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4" /> Copiar Texto
        </button>
        <button
          onClick={handleDescargar}
          className="flex-1 py-3 rounded-xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4" /> Descargar .txt
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        <button
          type="button"
          onClick={handleDescargarMixxeq}
          className="px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--c-border)] bg-[var(--c-bg)] text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors inline-flex items-center gap-1.5"
          title="Perfil completo de MixxMatch (nombre, auricular y bandas)"
        >
          <FileDown className="w-3.5 h-3.5" aria-hidden="true" /> Descargar .mixxeq
        </button>
        {perfilId && <AbrirEnLaApp enlace={enlaceApp('perfil', perfilId)} />}
      </div>

      <SoloEn funcion="aplicarEqSistema" alternativa={null}>
        <EqSistemaPanel nombre={nombre} bandas={bandas} />
      </SoloEn>
    </div>
  );
}
