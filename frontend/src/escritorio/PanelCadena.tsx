// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - PANEL "MI CADENA"
// La cadena de sonido activa y el inventario, en un panel a la derecha que se abre y se cierra
// (cerrado queda una franja angosta con el botón para abrirlo). Con la ventana ancha va fijo al lado
// del contenido; con la ventana angosta flota por encima y se cierra al hacer clic afuera o con
// Escape. Usa las mismas piezas que la barra lateral de la web (pages/dashboard/InventorySidebar.tsx).
// =========================================================================

import React, { useEffect } from 'react';
import { anotarPanel } from '../app/components/teclado';
import { ListMusic, PanelRightClose } from 'lucide-react';
import { cn } from '../app/components/ui/utils';
import { CadenaActiva, ListaInventario } from '../app/pages/dashboard/InventorySidebar';
import { type DatosDashboard } from '../app/pages/dashboard/useDashboard';

interface Props {
  d: DatosDashboard;
  abierto: boolean;
  onAbrir: (abierto: boolean) => void;
  // true cuando no entra al lado del contenido: se abre por encima
  flotante: boolean;
}

const CLASE_BOTON = 'p-2 rounded-xl text-[var(--c-text-muted)] hover:text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';

// Franja angosta con el botón para abrir el panel
function Franja({ abierto, onAbrir }: { abierto: boolean; onAbrir: () => void }) {
  return (
    <div className="shrink-0 h-full w-12 border-l border-[var(--c-border)] bg-[var(--c-card-bg)] flex flex-col items-center py-3 select-none">
      <button type="button" onClick={onAbrir} aria-label="Abrir Mi cadena" aria-expanded={abierto} title="Mi cadena" className={CLASE_BOTON}>
        <ListMusic className="w-4 h-4 text-[var(--c-primary)]" aria-hidden="true" />
      </button>
    </div>
  );
}

// Panel con la cadena activa y el inventario
export function PanelCadena({ d, abierto, onAbrir, flotante }: Props) {
  const { usuario } = d;

  // Flotando, Escape lo cierra (si no hay un diálogo abierto encima)
  useEffect(() => {
    if (!flotante || !abierto) return;
    const panel = anotarPanel();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !panel.arriba()) return;
      e.preventDefault();
      onAbrir(false);
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      panel.cerrar();
    };
  }, [flotante, abierto, onAbrir]);

  const panel = abierto && (
    <div
      className={cn(
        'h-full w-80 border-l border-[var(--c-border)] flex flex-col',
        flotante ? 'absolute right-0 top-0 z-40 bg-[var(--c-bg)] shadow-2xl' : 'shrink-0 bg-[var(--c-card-bg)]'
      )}
    >
      <div className="h-14 shrink-0 px-5 flex items-center justify-between border-b border-[var(--c-border)] select-none">
        <p className="text-sm font-extrabold text-[var(--c-text)] flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[var(--c-primary)]" aria-hidden="true" /> Mi cadena
        </p>
        <button type="button" onClick={() => onAbrir(false)} aria-label="Cerrar Mi cadena" aria-expanded title="Cerrar el panel" className={CLASE_BOTON}>
          <PanelRightClose className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5 flex-1 overflow-y-auto space-y-6">
        <CadenaActiva
          catalog={d.catalog}
          selectedHpId={d.selectedHpId}
          selectedSrcId={d.selectedSrcId}
          selectedAmpId={d.selectedAmpId}
          sinFuente={d.cadenaSinFuente}
          eqActivo={d.eqActivo}
          setups={d.setups}
          activeSetupId={d.activeSetup?.id}
          onCambiarSetup={usuario ? id => { const s = d.setups.find(x => x.id === id); if (s) d.activarSetup(s).catch(() => {}); } : undefined}
          onGestionarSetups={usuario ? () => d.setIsSetupsOpen(true) : undefined}
          sinGuardar={d.cadenaSinGuardar}
          onGuardarCadena={d.guardarCadenaActiva}
          deEjemplo={d.cadenaDeEjemplo}
        />
        {usuario
          ? (
            <ListaInventario
              catalog={d.catalog}
              inventory={d.inventory}
              enCadena={d.enCadena}
              cargando={!d.inventarioCargado}
              onUsar={d.usarEnCadena}
              onIrAlCatalogo={() => d.setActiveTab('catalog')}
              onAbrirRecomendador={() => d.setIsWizardOpen(true)}
            />
          )
          : (
            <p className="p-3 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
              Elegí tus equipos en Sinergia: la cadena queda guardada en esta PC. Con una cuenta sumás tu inventario y tus setups.
            </p>
          )}
      </div>
    </div>
  );

  return (
    <aside aria-label="Mi cadena" data-testid="panel-cadena" data-abierto={abierto} data-flotante={flotante} className="shrink-0 h-full flex">
      {/* Flotando, la franja conserva su lugar y un clic fuera del panel lo cierra */}
      {(flotante || !abierto) && <Franja abierto={abierto} onAbrir={() => onAbrir(true)} />}
      {flotante && abierto && <div aria-hidden="true" className="fixed inset-0 z-30" onMouseDown={() => onAbrir(false)} />}
      {panel}
    </aside>
  );
}
