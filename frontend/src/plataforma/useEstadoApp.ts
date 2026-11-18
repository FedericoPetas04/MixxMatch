// =========================================================================
// MIXXMATCH FRONTEND - ESTADO DEL EQ DEL SISTEMA (APP DE ESCRITORIO)
// Hook que pide el estado al puente nativo y se actualiza solo cada vez que cambia
// (desde la ventana, el ícono de la bandeja, el atajo o un cambio de salida de audio).
// El último estado conocido se comparte: una pantalla o la paleta que se abre después arranca con él,
// sin esperar. En la web devuelve null.
// =========================================================================

import { useEffect, useState } from 'react';
import { puenteEscritorio, type EstadoAppEscritorio } from './plataforma';

// Último estado recibido en esta ventana
let ultimo: EstadoAppEscritorio | null = null;

// Estado del EQ del sistema, o null en la web y mientras carga por primera vez
export function useEstadoApp(): EstadoAppEscritorio | null {
  const [estado, setEstado] = useState<EstadoAppEscritorio | null>(() => ultimo);

  useEffect(() => {
    const puente = puenteEscritorio();
    if (!puente) return;
    let vigente = true;
    let recibioAviso = false;
    const dejarDeEscuchar = puente.alCambiarEstadoApp(nuevo => {
      ultimo = nuevo;
      recibioAviso = true;
      if (vigente) setEstado(nuevo);
    });
    puente.estadoApp()
      .then(inicial => {
        // Un aviso que llegó mientras tanto es más nuevo que esta respuesta
        if (recibioAviso) return;
        ultimo = inicial;
        if (vigente) setEstado(inicial);
      })
      .catch(() => {});
    return () => {
      vigente = false;
      dejarDeEscuchar();
    };
  }, []);

  return estado;
}
