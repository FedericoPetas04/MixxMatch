// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - DISPOSICIÓN DE LA APP
// La pantalla principal de la app de escritorio (/dashboard y /configuracion): barra lateral con las
// secciones, la sección activa (o Configuración) en el medio y el panel "Mi cadena" a la derecha.
// Usa los mismos datos, secciones y modales que el dashboard web (useDashboard, SeccionActiva y
// ModalesDashboard); solo cambia la disposición. Funciona sin cuenta: lo que vive en la nube pide
// iniciar sesión. La primera vez (sin perfiles guardados) lleva a los primeros pasos (/bienvenida).
// Con la ventana angosta el contenido conserva su lugar: la barra lateral queda en solo íconos y
// "Mi cadena" se abre por encima del contenido en lugar de correrlo.
// Si hay un formato de audio sin confirmar, el "¿se escucha bien?" queda arriba de cualquier sección.
// =========================================================================

import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { motion } from 'motion/react';
import { Toaster } from 'sonner';
import { useDashboard } from '../app/pages/dashboard/useDashboard';
import { SeccionActiva } from '../app/pages/dashboard/SeccionActiva';
import { ModalesDashboard } from '../app/pages/dashboard/ModalesDashboard';
import { LimiteDeError } from '../app/components/ErrorPantalla';
import { EsqueletoSeccion } from '../app/components/Estados';
import { BarraLateral } from './BarraLateral';
import { AvisoFormatoPendiente } from './ControlesAudio';
import { PanelCadena } from './PanelCadena';
import { itemsDeNavegacion } from './navegacion';
import { useConsulta, useGuardado } from './useGuardado';
import { usePreferencia } from '../configuracion/usePreferencias';

// Clave de lo que se recuerda de la disposición (la barra plegada es un ajuste: apariencia.barraPlegada)
const CLAVE_CADENA_ABIERTA = 'mixxmatch_cadena_abierta';
// Desde qué ancho de ventana entran los nombres de las secciones y el panel "Mi cadena" fijo
const ANCHO_CON_NOMBRES = '(min-width: 1240px)';
const ANCHO_CON_CADENA = '(min-width: 1400px)';

const Configuracion = lazy(() => import('../configuracion/Configuracion').then(m => ({ default: m.Configuracion })));

// Los primeros pasos se ofrecen una sola vez por arranque de la ventana
let primerosPasosOfrecidos = false;

interface Props {
  // Pantalla que va en el medio en lugar de la sección activa del dashboard
  pantalla?: 'configuracion';
}

// Disposición de la app de escritorio
export function ShellEscritorio({ pantalla }: Props) {
  const d = useDashboard();
  const items = useMemo(() => itemsDeNavegacion(), []);
  const [plegada, setPlegada] = usePreferencia<boolean>('apariencia.barraPlegada');
  const [cadenaFija, setCadenaFija] = useGuardado(CLAVE_CADENA_ABIERTA, true);
  // Con la ventana angosta "Mi cadena" flota sobre el contenido y arranca cerrada
  const [cadenaFlotante, setCadenaFlotante] = useState(false);
  const entranNombres = useConsulta(ANCHO_CON_NOMBRES);
  const entraCadena = useConsulta(ANCHO_CON_CADENA);

  // La primera vez, los primeros pasos
  const estado = useEstadoApp();
  const navigate = useNavigate();
  useEffect(() => {
    if (!estado || primerosPasosOfrecidos) return;
    primerosPasosOfrecidos = true;
    if (estado.primerArranquePendiente) navigate('/bienvenida', { replace: true });
  }, [estado, navigate]);

  return (
    <div className="h-full flex bg-[var(--c-bg)] relative" data-testid="shell-escritorio">
      <Toaster position="bottom-right" richColors />
      <BarraLateral d={d} items={items} enConfiguracion={pantalla === 'configuracion'} plegada={plegada || !entranNombres} onPlegar={entranNombres ? valor => { setPlegada(valor).catch(() => {}); } : undefined} />

      <main className="flex-1 min-w-0 h-full overflow-y-auto">
        <div className="p-6 xl:p-8">
          <div className="max-w-6xl mx-auto sticky top-0 z-20">
            <AvisoFormatoPendiente />
          </div>
          <motion.div
            key={pantalla ?? `${d.activeTab}:${d.vistaAjuste}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="max-w-6xl mx-auto"
          >
            {pantalla === 'configuracion' ? (
              <LimiteDeError>
                <Suspense fallback={<EsqueletoSeccion />}>
                  <Configuracion usuario={d.usuario} onAbrirCuenta={() => d.setIsProfileModalOpen(true)} />
                </Suspense>
              </LimiteDeError>
            ) : (
              <SeccionActiva d={d} vistasEnNavegacion />
            )}
          </motion.div>
        </div>
      </main>

      <PanelCadena
        d={d}
        flotante={!entraCadena}
        abierto={entraCadena ? cadenaFija : cadenaFlotante}
        onAbrir={entraCadena ? setCadenaFija : setCadenaFlotante}
      />
      <ModalesDashboard d={d} />
    </div>
  );
}
