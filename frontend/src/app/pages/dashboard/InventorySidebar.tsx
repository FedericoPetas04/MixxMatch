// =========================================================================
// MIXXMATCH FRONTEND - BARRA LATERAL DEL DASHBOARD
// Cadena de sonido activa (DAC → amplificador → auricular) con su diagnóstico, selector y acceso
// a "Mis setups" (y un aviso para guardarla si cambió), e inventario del usuario: un clic en un equipo
// lo usa en la cadena. Un auricular con DAC integrado (USB o inalámbrico) va directo de la PC o el
// teléfono, sin fuente. Sin equipos en el inventario, la cadena es de ejemplo y se invita a cargar
// los propios. Las dos piezas (CadenaActiva y ListaInventario) también las usa el panel "Mi cadena"
// de la app de escritorio (escritorio/PanelCadena.tsx).
// =========================================================================

import React from 'react';
import { Headphones, Activity, CheckCircle2, Zap, ArrowLeft, Laptop, Cpu, Cable, Layers, Save, Search, Wand2 } from 'lucide-react';
import { Link } from 'react-router';
import { type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { type SetupUsuario } from '../../../services/setupsService';
import { calcularSinergia, mensajeDacIntegrado, resumirSinergia } from './sinergia';
import { type EqActivo } from './useEqActivo';
import { usePreferencia } from '../../../configuracion/usePreferencias';

interface CadenaProps {
  catalog: CatalogItem[];
  selectedHpId: string | '';
  selectedSrcId: string | '';
  selectedAmpId?: string | '';
  // Con un auricular con DAC integrado: true si suena solo (sin fuente), false si va por cable con la fuente
  sinFuente?: boolean;
  // EQ activo de la cuenta para el auricular de la cadena: su preamp cuenta en el diagnóstico
  eqActivo?: EqActivo | null;
  // Setups con nombre (solo con sesión)
  setups?: SetupUsuario[];
  activeSetupId?: string;
  onCambiarSetup?: (id: string) => void;
  onGestionarSetups?: () => void;
  // La cadena cambió y no está guardada en el setup activo, y cómo guardarla
  sinGuardar?: boolean;
  onGuardarCadena?: () => void;
  // Cadena de ejemplo (el usuario todavía no cargó equipos)
  deEjemplo?: boolean;
}

interface InventarioProps {
  catalog: CatalogItem[];
  inventory: string[];
  // Equipos que suenan en la cadena activa
  enCadena?: string[];
  // true mientras llega el inventario (no se muestra como vacío)
  cargando?: boolean;
  onUsar?: (id: string) => void;
  // Accesos para cargar los primeros equipos
  onIrAlCatalogo?: () => void;
  onAbrirRecomendador?: () => void;
}

type SidebarProps = CadenaProps & InventarioProps;

// Cadena activa: selector de setup, equipos en orden y diagnóstico de sinergia
export function CadenaActiva({ catalog, selectedHpId, selectedSrcId, selectedAmpId, sinFuente = true, eqActivo = null, setups = [], activeSetupId, onCambiarSetup, onGestionarSetups, sinGuardar, onGuardarCadena, deEjemplo }: CadenaProps) {
  const hp = catalog.find(c => c.id === selectedHpId);
  const src = catalog.find(c => c.id === selectedSrcId);
  const amp = selectedAmpId ? catalog.find(c => c.id === selectedAmpId) : undefined;
  // Auricular con DAC y amplificador propios: suena solo (PC/teléfono → auricular) o, si se eligió,
  // por cable con la fuente de la cadena, como un auricular común
  const integrado = Boolean(hp?.dacIntegrado) && sinFuente;
  const porCable = Boolean(hp?.dacIntegrado) && !sinFuente;

  // Diagnóstico con las mismas condiciones con las que arranca la calculadora de Sinergia (volumen
  // objetivo de Configuración y EQ activo), para que las dos digan lo mismo de la cadena
  const [splObjetivo] = usePreferencia<number>('audio.splObjetivo');
  const getBottleneck = () => {
    if (integrado) return { level: 'good', msg: mensajeDacIntegrado(false) };
    if (!hp || !src) return { level: 'ok', msg: 'Elegí tus equipos para evaluar la cadena.' };
    const { nivel, mensaje } = resumirSinergia(calcularSinergia(hp, src, { amplificador: amp, porCable, splObjetivo, preampDb: eqActivo?.preampDb }));
    return { level: nivel, msg: mensaje };
  };

  const bn = getBottleneck();

  // Cómo llega la señal a la fuente: depende del tipo de equipo
  const tipoFuente = src?.rawSource?.type;
  const origen = integrado
    ? { host: 'PC / Teléfono', enlace: '↓ Digital (USB o inalámbrico)' }
    : tipoFuente === 'DAP'
    ? { host: 'Reproductor portátil (DAP)', enlace: '↓ Reproducción interna' }
    : tipoFuente === 'receptor_bluetooth'
      ? { host: 'Teléfono / PC', enlace: '↓ Bluetooth (con compresión según el códec)' }
      : { host: 'PC / Teléfono', enlace: '↓ USB digital' };

  return (
    <div>
      <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--c-text-muted)] mb-4 flex items-center gap-2">
        <Cpu className="w-4 h-4" aria-hidden="true" /> Cadena de sonido activa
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
          ) : deEjemplo ? (
            // Sin equipos propios la cadena muestra equipos de ejemplo del catálogo
            <span className="flex-1 min-w-0 flex items-center gap-2 text-[11px] font-semibold text-[var(--c-text-muted)]">
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider whitespace-nowrap bg-[var(--c-accent-light)] text-[var(--c-text)]">De ejemplo</span>
              Hasta que cargues tus equipos
            </span>
          ) : (
            <span className="flex-1 text-[11px] font-semibold text-[var(--c-text-muted)]">Sin setups guardados</span>
          )}
          <button
            onClick={onGestionarSetups}
            aria-label="Gestionar setups"
            title="Mis setups"
            className="p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] text-[var(--c-primary)] transition-colors"
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {sinGuardar && onGuardarCadena && (
        <div className="flex items-center gap-2 mb-3 p-2 pl-3 rounded-xl border border-dashed border-[var(--c-primary)] text-[11px] font-semibold text-[var(--c-text-muted)]" role="status">
          <span className="flex-1 min-w-0">La cadena cambió y no está guardada en el setup.</span>
          <button
            type="button"
            onClick={onGuardarCadena}
            className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] flex items-center gap-1 shrink-0 hover:opacity-90 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)]"
          >
            <Save className="w-3 h-3" aria-hidden="true" /> Guardar
          </button>
        </div>
      )}

      <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-3 text-xs font-bold">
        <div className="flex items-center gap-3">
          <Laptop className="w-4 h-4 text-[var(--c-secondary)]" />
          <span className="truncate">{origen.host}</span>
        </div>
        <div className="pl-2 text-[var(--c-text-muted)] text-[10px]">{origen.enlace}</div>
        {!integrado && (
          <>
            <div className="flex items-center gap-3">
              <Zap className="w-4 h-4 text-[var(--c-accent)]" />
              <span className="truncate">{src ? src.name : 'Sin fuente'}</span>
            </div>
            <div className="pl-2 text-[var(--c-text-muted)] text-[10px]">↓ Salida analógica</div>
          </>
        )}
        {amp && !integrado && (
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
          <span className="truncate">{hp ? hp.name : 'Sin auricular'}</span>
        </div>
        {integrado && (
          <div className="pl-2 text-[var(--c-text-muted)] text-[10px]" data-testid="cadena-dac-integrado">↳ DAC y amplificador integrados</div>
        )}
        {porCable && (
          <div className="pl-2 text-[var(--c-text-muted)] text-[10px]" data-testid="cadena-por-cable">↳ Por cable, con una fuente aparte</div>
        )}
      </div>

      <div className={cn(
        "mt-3 p-3 rounded-xl text-xs font-semibold leading-relaxed border",
        bn.level === 'warning' ? "bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-500/30" :
        bn.level === 'good' ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" :
        "bg-[var(--c-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]"
      )}>
        {bn.msg}
      </div>
    </div>
  );
}

// Equipos del inventario del usuario: un clic usa el equipo en la cadena activa
export function ListaInventario({ catalog, inventory, enCadena = [], cargando, onUsar, onIrAlCatalogo, onAbrirRecomendador }: InventarioProps) {
  const claseAcceso = 'flex-1 py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';
  return (
    <div>
      <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--c-text-muted)] mb-4 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Mi inventario ({inventory.length})
      </h2>

      <div className="space-y-3">
        {inventory.length === 0 && cargando ? (
          <p className="text-xs text-[var(--c-text-muted)] text-center py-6">Cargando tu inventario…</p>
        ) : inventory.length === 0 ? (
          <div className="p-4 rounded-2xl border border-dashed border-[var(--c-border)] space-y-3" data-testid="inventario-vacio">
            <p className="text-xs font-semibold text-[var(--c-text-muted)] leading-relaxed text-center">
              Todavía no cargaste tus equipos. Buscalos en el catálogo o pedile una cadena al Recomendador.
            </p>
            {(onIrAlCatalogo || onAbrirRecomendador) && (
              <div className="flex gap-2">
                {onIrAlCatalogo && (
                  <button type="button" onClick={onIrAlCatalogo} className={cn(claseAcceso, 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] hover:opacity-90')}>
                    <Search className="w-3.5 h-3.5" aria-hidden="true" /> Catálogo
                  </button>
                )}
                {onAbrirRecomendador && (
                  <button type="button" onClick={onAbrirRecomendador} className={cn(claseAcceso, 'bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)] hover:border-[var(--c-primary)]')}>
                    <Wand2 className="w-3.5 h-3.5 text-[var(--c-primary)]" aria-hidden="true" /> Recomendador
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          inventory.map(id => {
            const item = catalog.find(c => c.id === id);
            if (!item) return null;
            const enUso = enCadena.includes(item.id);
            const contenido = (
              <>
                <div className="w-9 h-9 rounded-lg bg-[var(--c-card-bg-hover)] flex items-center justify-center text-[var(--c-primary)] shrink-0">
                  {item.type === 'headphone' ? <Headphones className="w-4 h-4" aria-hidden="true" /> : <Zap className="w-4 h-4" aria-hidden="true" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold truncate" title={item.name}>{item.name}</p>
                  <p className="text-[10px] text-[var(--c-text-muted)]">
                    {item.type === 'headphone' ? 'Auricular' : 'Fuente'}
                    {enUso && <span className="font-extrabold text-[var(--c-primary)]"> · En la cadena</span>}
                  </p>
                </div>
              </>
            );
            const clase = cn(
              'w-full text-left flex items-center gap-3 p-3 rounded-xl bg-[var(--c-bg)] border shadow-sm',
              enUso ? 'border-[var(--c-primary)]' : 'border-[var(--c-border)]'
            );
            // Sin acción para usarlo (o ya en uso), es solo una fila
            if (!onUsar || enUso) return <div key={item.id} className={clase} data-testid="item-inventario">{contenido}</div>;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onUsar(item.id)}
                title="Usar en la cadena"
                data-testid="item-inventario"
                className={cn(clase, 'hover:border-[var(--c-primary)] transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]')}
              >
                {contenido}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// Barra lateral completa
export function InventorySidebar({ inventory, enCadena, cargando, onUsar, onIrAlCatalogo, onAbrirRecomendador, ...cadena }: SidebarProps) {
  return (
    <aside className="w-full md:w-80 border-r border-[var(--c-border)] bg-[var(--c-card-bg)] flex flex-col h-screen sticky top-0 shrink-0">
      <div className="p-6 border-b border-[var(--c-border)] flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group hover:opacity-80 transition-opacity">
          <Activity className="w-6 h-6 text-[var(--c-primary)]" />
          <span className="font-extrabold text-xl tracking-tight text-[var(--c-primary)]">MixxMatch</span>
        </Link>
      </div>
      
      <div className="p-6 flex-1 overflow-y-auto space-y-6">
        <CadenaActiva {...cadena} />
        <ListaInventario
          catalog={cadena.catalog}
          inventory={inventory}
          enCadena={enCadena}
          cargando={cargando}
          onUsar={onUsar}
          onIrAlCatalogo={onIrAlCatalogo}
          onAbrirRecomendador={onAbrirRecomendador}
        />
      </div>
      
      <div className="p-6 border-t border-[var(--c-border)]">
        <Link to="/" className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold bg-[var(--c-bg)] text-[var(--c-text)] border border-[var(--c-border)] hover:bg-[var(--c-card-bg-hover)] transition-colors">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Volver al inicio
        </Link>
      </div>
    </aside>
  );
}
