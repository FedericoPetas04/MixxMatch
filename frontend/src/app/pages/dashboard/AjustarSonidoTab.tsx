// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: AJUSTAR SONIDO
// Reúne en una sola pestaña el trabajo de ver y corregir la respuesta de un auricular:
// Ecualizar (perfiles, AutoEQ, escucha y exportación), Comparar curvas, Probá antes de comprar y,
// solo en la app de escritorio, EQ del sistema (lo que suena en todo Windows).
// =========================================================================

import React, { lazy, Suspense } from 'react';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { EsqueletoSeccion } from '../../components/Estados';
import { VISTAS_VISIBLES, type VistaAjuste } from './secciones';
import { Pestanas, propsDePanel } from '../../components/Pestanas';

const ProfilesTab = lazy(() => import('./ProfilesTab').then(m => ({ default: m.ProfilesTab })));
const CurvesTab = lazy(() => import('./CurvesTab').then(m => ({ default: m.CurvesTab })));
const ProbarAntesTab = lazy(() => import('./ProbarAntesTab').then(m => ({ default: m.ProbarAntesTab })));
const EqSistemaTab = lazy(() => import('./EqSistemaTab').then(m => ({ default: m.EqSistemaTab })));

interface Props {
  vista: VistaAjuste;
  setVista: (v: VistaAjuste) => void;
  usuario: Usuario | null;
  catalog: CatalogItem[];
  inventory: string[];
  selectedHpId: string;
  setSelectedHpId: (id: string) => void;
  selectedSrcId: string;
  // false cuando las vistas ya se eligen desde la navegación (app de escritorio): no se repite el selector
  conSelector?: boolean;
}

// Selector de vista y la vista elegida (cada una se carga aparte)
export function AjustarSonidoTab({ vista, setVista, usuario, catalog, inventory, selectedHpId, setSelectedHpId, selectedSrcId, conSelector = true }: Props) {
  return (
    <div className="space-y-6">
      {conSelector && <div className="flex overflow-x-auto hide-scrollbar">
        <Pestanas
          prefijo="ajustar"
          etiqueta="Ajustar sonido"
          pestanas={VISTAS_VISIBLES}
          activa={vista}
          alElegir={setVista}
          className="flex p-1 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] shrink-0"
          claseIcono="w-3.5 h-3.5"
          clase={elegida => cn(
            'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap',
            elegida ? 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-sm' : 'text-[var(--c-text-muted)] hover:text-[var(--c-text)]'
          )}
        />
      </div>}

      <div {...(conSelector ? propsDePanel('ajustar', vista) : {})}>
        <Suspense fallback={<EsqueletoSeccion />}>
          {vista === 'ecualizar' && (
            <ProfilesTab
              usuario={usuario}
              catalog={catalog}
              inventory={inventory}
              selectedHpId={selectedHpId}
              setSelectedHpId={setSelectedHpId}
              selectedSrcId={selectedSrcId}
            />
          )}
          {vista === 'comparar' && <CurvesTab catalog={catalog} inventory={inventory} selectedHpId={selectedHpId} />}
          {vista === 'probar' && (
            <ProbarAntesTab
              usuario={usuario}
              catalog={catalog}
              inventory={inventory}
              selectedHpId={selectedHpId}
              selectedSrcId={selectedSrcId}
              onIrAEcualizar={() => setVista('ecualizar')}
            />
          )}
          {vista === 'sistema' && (
            <EqSistemaTab
              onIrAEcualizar={() => setVista('ecualizar')}
              usuario={usuario}
              catalog={catalog}
              inventory={inventory}
              selectedHpId={selectedHpId}
            />
          )}
        </Suspense>
      </div>
    </div>
  );
}
