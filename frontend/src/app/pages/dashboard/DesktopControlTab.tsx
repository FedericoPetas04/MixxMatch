// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA PANEL DAC
// Panel de configuración de salida (modo, frecuencia de muestreo, bit-perfect y buffer).
// Es una simulación: los controles muestran el cambio pero no tocan el sistema.
// =========================================================================

import React, { useState, useMemo } from 'react';
import { Activity, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';

// 2. PANEL DAC: SOLO MUESTRA LOS DACS AGREGADOS AL SETUP / INVENTARIO
interface DesktopControlTabProps {
  catalog: CatalogItem[];
  inventory: string[];
  selectedSrcId: string;
  setSelectedSrcId: (id: string) => void;
}
// Panel DAC simulado
export function DesktopControlTab({ catalog, inventory, selectedSrcId, setSelectedSrcId }: DesktopControlTabProps) {
  // Filtrar ÚNICAMENTE las fuentes que están en el inventario del usuario
  const dacsEnSetup = useMemo(() => {
    return catalog.filter(c => c.type === 'source' && inventory.includes(c.id));
  }, [catalog, inventory]);

  // Si no hay ninguno en inventario, muestra la fuente seleccionada por defecto
  const dacActivo = catalog.find(c => c.id === selectedSrcId) || dacsEnSetup[0];

  const [bitPerfect, setBitPerfect] = useState(true);
  const [bufferSize, setBufferSize] = useState('64');
  const [outputMode, setOutputMode] = useState('ASIO Exclusive');
  const [sampleRate, setSampleRate] = useState('192.0 kHz / 24-bit');

  const handleModeChange = (mode: string) => {
    setOutputMode(mode);
    toast.success(`Modo de salida (simulado): ${mode}`);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-3">
            Panel de Control de Hardware
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Simulación</span>
          </h1>
          <p className="text-[var(--c-text-muted)] text-sm">Vista previa de los ajustes de driver (ASIO/WASAPI) para tu Setup. Todavía no se comunica con el hardware.</p>
        </div>

        {/* Selector restringido a los DACs del Setup */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">DAC en Setup:</label>
          {dacsEnSetup.length === 0 ? (
            <span className="text-xs text-amber-600 font-bold bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
              Sin DAC en Setup (Añade uno desde Catálogo)
            </span>
          ) : (
            <select
              value={dacActivo?.id || ''}
              onChange={(e) => setSelectedSrcId(e.target.value)}
              className="p-2.5 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer"
            >
              {dacsEnSetup.map(src => (
                <option key={src.id} value={src.id}>{src.name} ({src.typeLabel})</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--c-border)] pb-4">
            <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)]">
              <Activity className="w-5 h-5 text-[var(--c-primary)]" /> Dispositivo Vinculado
            </h3>
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" /> {dacActivo?.name || 'DAC Conectado'}
            </span>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
              <p className="text-[10px] font-bold text-[var(--c-text-muted)] uppercase tracking-wider mb-1">Muestreo del DAC Activo</p>
              <p className="text-xl font-black text-[var(--c-primary)]">{sampleRate}</p>
            </div>
            <div className="p-5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
              <p className="text-[10px] font-bold text-[var(--c-text-muted)] uppercase tracking-wider mb-1">Potencia Declarada</p>
              <p className="text-xl font-black text-emerald-600">{dacActivo?.power || "Sin dato de potencia"}</p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <label className="block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              Modo de Ruteo / Driver del Sistema Operativo
            </label>
            <div className="grid grid-cols-3 gap-3">
              {['WASAPI Shared', 'WASAPI Exclusive', 'ASIO Exclusive'].map(mode => (
                <button
                  key={mode}
                  onClick={() => handleModeChange(mode)}
                  className={cn(
                    "p-3.5 rounded-2xl text-xs font-bold border transition-all text-center",
                    outputMode === mode 
                      ? "border-[var(--c-primary)] bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] shadow-sm"
                      : "border-[var(--c-border)] bg-[var(--c-bg)] text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)]"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              Frecuencia de Muestreo Objetivo
            </label>
            <div className="grid grid-cols-4 gap-2 text-xs font-bold">
              {['44.1 kHz', '88.2 kHz', '96.0 kHz', '192.0 kHz / 24-bit'].map(rate => (
                <button
                  key={rate}
                  onClick={() => { setSampleRate(rate); toast.success(`Frecuencia fijada en ${rate}`); }}
                  className={cn(
                    "p-2.5 rounded-xl border transition-all",
                    sampleRate === rate 
                      ? "bg-[var(--c-primary)] text-white border-[var(--c-primary)]"
                      : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {rate}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)]">
              <Volume2 className="w-5 h-5 text-[var(--c-secondary)]" /> Ajustes de Salida
            </h3>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
              <div>
                <p className="text-sm font-bold text-[var(--c-text)]">Modo Bit-Perfect</p>
                <p className="text-xs text-[var(--c-text-muted)] font-medium">Bypass directo al mezclador</p>
              </div>
              <button 
                onClick={() => {
                  const next = !bitPerfect;
                  setBitPerfect(next);
                  toast(next ? 'Bit-Perfect Activado ✨' : 'Bit-Perfect Desactivado');
                }}
                className={cn(
                  "w-12 h-6 rounded-full transition-colors relative border border-black/10 shadow-inner shrink-0",
                  bitPerfect ? "bg-[var(--c-primary)]" : "bg-neutral-300"
                )}
              >
                <div className={cn(
                  "w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all shadow-md",
                  bitPerfect ? "right-0.5" : "left-0.5"
                )} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
                Buffer ASIO (Latencia)
              </label>
              <select
                value={bufferSize}
                onChange={(e) => { setBufferSize(e.target.value); toast.info(`Buffer: ${e.target.value} samples`); }}
                className="w-full p-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)]"
              >
                <option value="32">32 samples (0.7ms • Ultra-low)</option>
                <option value="64">64 samples (1.4ms • Recomendado)</option>
                <option value="128">128 samples (2.9ms • Equilibrado)</option>
                <option value="256">256 samples (5.8ms • Anti-Pops)</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold leading-relaxed">
            💡 Mostrando únicamente DACs añadidos a tu setup activo ({dacsEnSetup.length} disponibles).
          </div>
        </div>
      </div>
    </div>
  );
}
