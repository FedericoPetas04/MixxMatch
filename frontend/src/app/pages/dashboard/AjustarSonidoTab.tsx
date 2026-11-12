// =========================================================================
// MIXXMATCH - DASHBOARD: AJUSTAR SONIDO
// Reúne en una sola pestaña el trabajo de ver y corregir la respuesta de un auricular:
// Ecualizar (perfiles, AutoEQ, escucha y exportación), Comparar curvas y Probá antes de comprar.
// =========================================================================
import React, { lazy, Suspense } from 'react';
import { FolderHeart, BarChart2, ShoppingBag } from 'lucide-react';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { funcionDisponible, type IdFuncion } from '../../../plataforma/funciones';
import { cn } from '../../components/ui/utils';

const ProfilesTab = lazy(() => import('./ProfilesTab').then(m => ({ default: m.ProfilesTab })));
const CurvesTab = lazy(() => import('./CurvesTab').then(m => ({ default: m.CurvesTab })));
const ProbarAntesTab = lazy(() => import('./ProbarAntesTab').then(m => ({ default: m.ProbarAntesTab })));

export type VistaAjuste = 'ecualizar' | 'comparar' | 'probar';

export const VISTAS_AJUSTE: { id: VistaAjuste; label: string; icon: typeof FolderHeart; funcion: IdFuncion }[] = [
  { id: 'ecualizar', label: 'Ecualizar', icon: FolderHeart, funcion: 'perfiles' },
  { id: 'comparar', label: 'Comparar curvas', icon: BarChart2, funcion: 'curvas' },
  { id: 'probar', label: 'Probá antes de comprar', icon: ShoppingBag, funcion: 'probarAntes' }
];
export const VISTAS_VISIBLES = VISTAS_AJUSTE.filter(v => funcionDisponible(v.funcion));

interface Props {
  vista: VistaAjuste;
  setVista: (v: VistaAjuste) => void;
  usuario: Usuario | null;
  catalog: CatalogItem[];
  inventory: string[];
  selectedHpId: string;
  setSelectedHpId: (id: string) => void;
  selectedSrcId: string;
}

export function AjustarSonidoTab({ vista, setVista, usuario, catalog, inventory, selectedHpId, setSelectedHpId, selectedSrcId }: Props) {
  return (
    <div className="space-y-6">
      <div className="flex overflow-x-auto hide-scrollbar">
        <div className="flex p-1 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] shrink-0" role="tablist" aria-label="Ajustar sonido">
          {VISTAS_VISIBLES.map(v => (
            <button
              key={v.id}
              role="tab"
              aria-selected={vista === v.id}
              onClick={() => setVista(v.id)}
              className={cn(
                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap',
                vista === v.id ? 'bg-[var(--c-primary)] text-white shadow-sm' : 'text-[var(--c-text-muted)] hover:text-[var(--c-text)]'
              )}
            >
              <v.icon className="w-3.5 h-3.5" aria-hidden="true" /> {v.label}
            </button>
          ))}
        </div>
      </div>

      <Suspense fallback={<p className="text-sm font-semibold text-[var(--c-text-muted)]">Cargando módulo...</p>}>
        {vista === 'ecualizar' && (
          <ProfilesTab
            usuario={usuario}
            catalog={catalog}
            selectedHpId={selectedHpId}
            setSelectedHpId={setSelectedHpId}
            selectedSrcId={selectedSrcId}
          />
        )}
        {vista === 'comparar' && <CurvesTab catalog={catalog} selectedHpId={selectedHpId} />}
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
      </Suspense>
    </div>
  );
}
