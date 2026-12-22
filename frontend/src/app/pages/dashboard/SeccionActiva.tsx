// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: CONTENIDO DE LA SECCIÓN ACTIVA
// Muestra la sección elegida (Catálogo, Sinergia, Ajustar sonido, Fuentes Hi-Res y Panel DAC en la
// web o Dispositivos en la app de escritorio, que suma Inicio) con los datos de useDashboard. Cada
// sección se descarga recién cuando se abre; si una falla, se muestra el aviso en su lugar y el
// resto de la pantalla sigue andando.
// =========================================================================

import React, { lazy, Suspense } from 'react';
import { funcionDisponible } from '../../../plataforma/funciones';
import { SoloEn } from '../../../plataforma/SoloEn';
import { LimiteDeError } from '../../components/ErrorPantalla';
import { EsqueletoSeccion } from '../../components/Estados';
import { type DatosDashboard } from './useDashboard';

// Cada pestaña se carga bajo demanda para achicar el bundle inicial
const SynergyTab = lazy(() => import('./SynergyTab').then(m => ({ default: m.SynergyTab })));
const CatalogTab = lazy(() => import('./CatalogTab').then(m => ({ default: m.CatalogTab })));
const AjustarSonidoTab = lazy(() => import('./AjustarSonidoTab').then(m => ({ default: m.AjustarSonidoTab })));
const SourcesTab = lazy(() => import('./SourcesTab').then(m => ({ default: m.SourcesTab })));
const PanelDacTab = lazy(() => import('./PanelDacTab').then(m => ({ default: m.PanelDacTab })));
const InicioEscritorio = lazy(() => import('../../../escritorio/InicioEscritorio').then(m => ({ default: m.InicioEscritorio })));
const DispositivosTab = lazy(() => import('../../../escritorio/DispositivosTab').then(m => ({ default: m.DispositivosTab })));

interface Props {
  d: DatosDashboard;
  // true cuando las vistas de Ajustar sonido se eligen desde la navegación (app de escritorio)
  vistasEnNavegacion?: boolean;
}

// La sección activa del dashboard
export function SeccionActiva({ d, vistasEnNavegacion = false }: Props) {
  const { activeTab, usuario, catalog, inventory } = d;

  return (
    <LimiteDeError reiniciarCon={`${activeTab}:${d.vistaAjuste}`}>
      <Suspense fallback={<EsqueletoSeccion />}>
        {activeTab === 'inicio' && (
          <SoloEn funcion="inicioEscritorio">
            <InicioEscritorio d={d} />
          </SoloEn>
        )}

        {activeTab === 'synergy' && (
          <SynergyTab
            catalog={catalog}
            eqActivo={d.eqActivo}
            inventory={inventory}
            selectedHpId={d.selectedHpId} setSelectedHpId={d.setSelectedHpId}
            selectedSrcId={d.selectedSrcId} setSelectedSrcId={d.setSelectedSrcId}
            selectedAmpId={d.selectedAmpId} setSelectedAmpId={d.setSelectedAmpId}
            sinFuente={d.cadenaSinFuente} usarFuenteAparte={d.usarFuenteAparte}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogTab
            catalog={catalog}
            isLoading={d.isLoadingCatalog}
            inventory={inventory}
            toggleInventory={d.toggleInventory}
            selectedSrcId={d.selectedSrcId}
            onCargarPropio={usuario && funcionDisponible('equiposPropios') ? () => d.setEquipoPropio({ abierto: true, equipo: null }) : undefined}
            onEditarPropio={(item) => d.setEquipoPropio({ abierto: true, equipo: item })}
            onBorrarPropio={d.borrarEquipoPropio}
          />
        )}

        {activeTab === 'ajustar' && (
          <AjustarSonidoTab
            vista={d.vistaAjuste}
            setVista={d.setVistaAjuste}
            usuario={usuario}
            catalog={catalog}
            inventory={inventory}
            selectedHpId={d.selectedHpId}
            setSelectedHpId={d.setSelectedHpId}
            selectedSrcId={d.selectedSrcId}
            conSelector={!vistasEnNavegacion}
          />
        )}

        {activeTab === 'sources' && (
          <SourcesTab />
        )}

        {activeTab === 'desktop' && (funcionDisponible('dispositivos') ? (
          <DispositivosTab />
        ) : (
          <SoloEn funcion="panelDac">
            <PanelDacTab
              catalog={catalog}
              inventory={inventory}
              selectedSrcId={d.selectedSrcId}
              setSelectedSrcId={d.setSelectedSrcId}
            />
          </SoloEn>
        ))}
      </Suspense>
    </LimiteDeError>
  );
}
