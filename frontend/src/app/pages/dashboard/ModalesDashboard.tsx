// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: MODALES
// Recomendador, Mis setups, equipo propio y Mi cuenta. Se abren y cierran con el estado de
// useDashboard y cada uno se descarga recién cuando se abre. También va acá la apertura de archivos
// de EQ (arrastrar a la ventana) y, en la app de escritorio, de enlaces y archivos del sistema.
// =========================================================================

import React, { lazy, Suspense } from 'react';
import { AnimatePresence } from 'motion/react';
import { type DatosDashboard } from './useDashboard';
import { AperturaEq } from './AperturaEq';

// Los modales solo se abren con un clic: se cargan aparte
const WizardModal = lazy(() => import('./WizardModal').then(m => ({ default: m.WizardModal })));
const AccountModal = lazy(() => import('./AccountModal').then(m => ({ default: m.AccountModal })));
const SetupsModal = lazy(() => import('./SetupsModal').then(m => ({ default: m.SetupsModal })));
const EquipoPropioModal = lazy(() => import('./EquipoPropioModal').then(m => ({ default: m.EquipoPropioModal })));

// Los modales del dashboard que estén abiertos
export function ModalesDashboard({ d }: { d: DatosDashboard }) {
  const { usuario, catalog } = d;

  return (
    <>
      <AnimatePresence>
        {d.isWizardOpen && (
          <Suspense fallback={null}>
            <WizardModal
              usuario={usuario}
              catalog={catalog}
              onClose={() => d.setIsWizardOpen(false)}
              onApply={d.handleApplyRecommendation}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {d.isSetupsOpen && usuario && (
          <Suspense fallback={null}>
            <SetupsModal
              setups={d.setups}
              catalog={catalog}
              cadenaActual={{ hpId: d.selectedHpId, srcId: d.selectedSrcId, ampId: d.selectedAmpId, sinFuente: d.cadenaSinFuente }}
              onClose={() => d.setIsSetupsOpen(false)}
              onCrear={d.crearSetupNombrado}
              onActivar={d.activarSetup}
              onEditar={d.editarSetup}
              onGuardarCadena={d.guardarCadenaEnSetup}
              onEliminar={d.eliminarSetup}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {d.equipoPropio.abierto && usuario && (
          <Suspense fallback={null}>
            <EquipoPropioModal
              equipo={d.equipoPropio.equipo}
              onClose={() => d.setEquipoPropio({ abierto: false, equipo: null })}
              onGuardar={d.guardarEquipoPropio}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {d.isProfileModalOpen && usuario && (
          <Suspense fallback={null}>
            <AccountModal
              usuario={usuario}
              onClose={() => d.setIsProfileModalOpen(false)}
              onLogout={d.handleLogout}
              onCuentaEliminada={() => d.navigate('/')}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AperturaEq d={d} />
    </>
  );
}
