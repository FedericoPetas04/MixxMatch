// =========================================================================
// MIXXMATCH FRONTEND - ABRIR LA PALETA Y ATAJOS COMUNES
// Escucha el teclado en todas las pantallas: Ctrl+K abre o cierra la paleta de comandos y Ctrl+,
// va a Configuración (en macOS, con Cmd). Devuelve la paleta para dibujar cuando está abierta; su
// código se descarga recién la primera vez. Lo usa el envoltorio común de las rutas (routes.tsx).
// =========================================================================

import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { plataformaActual } from '../plataforma/plataforma';
import { atajoLocal } from './atajosLocales';

const PaletaComandos = lazy(() => import('./PaletaComandos'));

// Evento para abrir la paleta desde un botón (por ejemplo, el buscador de la barra de título)
export const EVENTO_ABRIR_PALETA = 'mixxmatch:abrir-paleta';

// Atajos comunes y la paleta (null mientras está cerrada)
export function usePaleta(): React.ReactNode {
  const [abierta, setAbierta] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const atajo = atajoLocal(e, plataformaActual());
      if (atajo?.tipo === 'paleta') {
        e.preventDefault();
        setAbierta(v => !v);
      } else if (atajo?.tipo === 'configuracion') {
        e.preventDefault();
        setAbierta(false);
        navigate('/configuracion');
      }
    };
    const abrir = () => setAbierta(true);
    window.addEventListener('keydown', alTeclear);
    window.addEventListener(EVENTO_ABRIR_PALETA, abrir);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      window.removeEventListener(EVENTO_ABRIR_PALETA, abrir);
    };
  }, [navigate]);

  if (!abierta) return null;
  return (
    <Suspense fallback={null}>
      <PaletaComandos onCerrar={() => setAbierta(false)} />
    </Suspense>
  );
}
