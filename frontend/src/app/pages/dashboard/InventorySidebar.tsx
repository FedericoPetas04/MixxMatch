// =========================================================================
// MIXXMATCH FRONTEND - BARRA LATERAL DEL DASHBOARD
// Cadena de sonido activa (DAC → amplificador → auricular) con su diagnóstico, selector y acceso
// a "Mis setups", e inventario del usuario. Las dos piezas (CadenaActiva y ListaInventario) también
// las usa el panel "Mi cadena" de la app de escritorio (escritorio/PanelCadena.tsx).
// =========================================================================

import React from 'react';
import { Headphones, Activity, CheckCircle2, Zap, ArrowLeft, Laptop, Cpu, Cable, Layers } from 'lucide-react';
import { Link } from 'react-router';
import { type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { type SetupUsuario } from '../../../services/setupsService';
import { calcularSinergia, resumirSinergia } from './sinergia';

interface CadenaProps {
  catalog: CatalogItem[];
  selectedHpId: string | '';
  selectedSrcId: string | '';
  selectedAmpId?: string | '';
  // Setups con nombre (solo con sesión)
  setups?: SetupUsuario[];
  activeSetupId?: string;
  onCambiarSetup?: (id: string) => void;
  onGestionarSetups?: () => void;
}

interface SidebarProps extends CadenaProps {
  inventory: string[];
}

// Cadena activa: selector de setup, equipos en orden y diagnóstico de sinergia
export function CadenaActiva({ catalog, selectedHpId, selectedSrcId, selectedAmpId, setups = [], activeSetupId, onCambiarSetup, onGestionarSetups }: CadenaProps) {
  const hp = catalog.find(c => c.id === selectedHpId);
  const src = catalog.find(c => c.id === selectedSrcId);
  const amp = selectedAmpId ? catalog.find(c => c.id === selectedAmpId) : undefined;

  // Diagnóstico según el nivel real de sinergia (incluye la relación de impedancias)
  const getBottleneck = () => {
    if (!hp || !src) return { level: 'ok', msg: 'Selecciona tus equipos para evaluar la cadena.' };
    const { nivel, mensaje } = resumirSinergia(calcularSinergia(hp, src, { amplificador: amp }));
    return { level: nivel, msg: mensaje };
  };

  const bn = getBottleneck();

  // Cómo llega la señal a la fuente: depende del tipo de equipo
  const tipoFuente = src?.rawSource?.type;
  const origen = tipoFuente === 'DAP'
    ? { host: 'Reproductor portátil (DAP)', enlace: '↓ Reproducción interna' }
    : tipoFuente === 'receptor_bluetooth'
      ? { host: 'Teléfono / PC', enlace: '↓ Bluetooth (con compresión según el códec)' }
      : { host: 'PC / Teléfono', enlace: '↓ USB digital' };

  return (
    <div>
      <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--c-text-muted)] mb-4 flex items-center gap-2">
        <Cpu className="w-4 h-4" /> Cadena de Sonido Activa
      </h2>

      {onGestionarSetups && (
        <div className="flex items-center gap-2 mb-3">
          {setups.length > 0 && onCambiarSetup ? (
            <select
              aria-label="Setup activo"
              value={activeSetupId || ''}
              onChange={(e) => onCambiarSetup(e.target.value)}
              className="flex-1 min-w-0 p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer"
            >
              {!activeSetupId && <option value="">Sin setup activo</option>}
              {setups.map(s => <option key={s.id} value={s.id}>{s.setup_name}</option>)}
            </select>
          ) : (
            <span className="flex-1 text-[11px] font-semibold text-[var(--c-text-muted)]">Sin setups guardados</span>
          )}
          <button
            onClick={onGestionarSetups}
            aria-label="Gestionar setups"
            title="Mis setups"
            className="p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] text-[var(--c-primary)] transition-colors"
          >
            <Layers className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-3 text-xs font-bold">
        <div className="flex items-center gap-3">
          <Laptop className="w-4 h-4 text-[var(--c-secondary)]" />
          <span className="truncate">{origen.host}</span>
        </div>
        <div className="pl-2 text-[var(--c-text-muted)] text-[10px]">{origen.enlace}</div>
        <div className="flex items-center gap-3">
          <Zap className="w-4 h-4 text-[var(--c-accent)]" />
          <span className="truncate">{src ? src.name : 'Sin DAC Activo'}</span>
        </div>
        <div className="pl-2 text-[var(--c-text-muted)] text-[10px]">↓ Salida Analógica</div>
        {amp && (
          <>
            <div className="flex items-center gap-3">
              <Cable className="w-4 h-4 text-[var(--c-secondary)]" />
              <span className="truncate">{amp.name}</span>
            </div>
            <div className="pl-2 text-[var(--c-text-muted)] text-[10px]">↓ Amplificación</div>
          </>
        )}
        <div className="flex items-center gap-3">
          <Headphones className="w-4 h-4 text-[var(--c-primary)]" />
          <span className="truncate">{hp ? hp.name : 'Sin Auricular'}</span>
        </div>
      </div>

      <div className={cn(
        "mt-3 p-3 rounded-xl text-xs font-semibold leading-relaxed border",
        bn.level === 'warning' ? "bg-amber-50 text-amber-800 border-amber-200" :
        bn.level === 'good' ? "bg-emerald-50 text-emerald-800 border-emerald-200" :
        "bg-[var(--c-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]"
      )}>
        {bn.msg}
      </div>
    </div>
  );
}

// Equipos del inventario del usuario
export function ListaInventario({ catalog, inventory }: { catalog: CatalogItem[]; inventory: string[] }) {
  return (
    <div>
      <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--c-text-muted)] mb-4 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4" /> Mi Inventario ({inventory.length})
      </h2>

      <div className="space-y-3">
        {inventory.length === 0 ? (
          <p className="text-xs text-[var(--c-text-muted)] text-center py-6">Inventario vacío.</p>
        ) : (
          inventory.map(id => {
            const item = catalog.find(c => c.id === id);
            if (!item) return null;
            return (
              <div 
                key={item.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] shadow-sm"
              >
                <div className="w-9 h-9 rounded-lg bg-[var(--c-card-bg-hover)] flex items-center justify-center text-[var(--c-primary)] shrink-0">
                  {item.type === 'headphone' ? <Headphones className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold truncate">{item.name}</p>
                  <p className="text-[10px] text-[var(--c-text-muted)]">{item.type === 'headphone' ? 'Auricular' : 'Fuente'}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// Barra lateral completa
export function InventorySidebar({ catalog, inventory, selectedHpId, selectedSrcId, selectedAmpId, setups = [], activeSetupId, onCambiarSetup, onGestionarSetups }: SidebarProps) {
  return (
    <aside className="w-full md:w-80 border-r border-[var(--c-border)] bg-[var(--c-card-bg)] flex flex-col h-screen sticky top-0 shrink-0">
      <div className="p-6 border-b border-[var(--c-border)] flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group hover:opacity-80 transition-opacity">
          <Activity className="w-6 h-6 text-[var(--c-primary)]" />
          <span className="font-extrabold text-xl tracking-tight text-[var(--c-primary)]">MixxMatch</span>
        </Link>
      </div>
      
      <div className="p-6 flex-1 overflow-y-auto space-y-6">
        <CadenaActiva
          catalog={catalog}
          selectedHpId={selectedHpId}
          selectedSrcId={selectedSrcId}
          selectedAmpId={selectedAmpId}
          setups={setups}
          activeSetupId={activeSetupId}
          onCambiarSetup={onCambiarSetup}
          onGestionarSetups={onGestionarSetups}
        />
        <ListaInventario catalog={catalog} inventory={inventory} />
      </div>
      
      <div className="p-6 border-t border-[var(--c-border)]">
        <Link to="/" className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold bg-[var(--c-bg)] text-[var(--c-text)] border border-[var(--c-border)] hover:bg-[var(--c-card-bg-hover)] transition-colors">
          <ArrowLeft className="w-4 h-4" /> Volver al Inicio
        </Link>
      </div>
    </aside>
  );
}
