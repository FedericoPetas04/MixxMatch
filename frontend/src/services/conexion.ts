// =========================================================================
// MIXXMATCH FRONTEND - CONEXIÓN CON EL SERVIDOR
// Sabe si el servidor de MixxMatch responde, para avisarlo en la app de escritorio (lo que es local
// sigue funcionando sin él). Un solo monitor compartido pregunta a /health cada tanto mientras
// alguna pantalla lo esté mirando, y de nuevo cuando el sistema avisa que volvió o se cortó la red
// o cuando la ventana vuelve a estar al frente.
// =========================================================================

import { useSyncExternalStore } from 'react';
import { API_URL } from './api';

// 'comprobando' hasta la primera respuesta
export type EstadoConexion = 'comprobando' | 'conectado' | 'sin-conexion';

const INTERVALO_MS = 30_000;
const ESPERA_MS = 5_000;

// true si el servidor responde
export async function servidorResponde(): Promise<boolean> {
  try {
    const respuesta = await fetch(`${API_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(ESPERA_MS) });
    return respuesta.ok;
  } catch {
    return false;
  }
}

interface OpcionesMonitor {
  // Pregunta si el servidor responde
  comprobar: () => Promise<boolean>;
  intervaloMs?: number;
  // Avisos del entorno que hacen volver a preguntar; devuelve cómo dejar de escucharlos
  alCambiarEntorno?: (avisar: () => void) => () => void;
}

/**
 * Monitor de la conexión: pregunta mientras tenga a alguien suscripto y se detiene cuando no queda
 * nadie. Devuelve { estado, suscribir, comprobar }.
 */
export function crearMonitorConexion({ comprobar, intervaloMs = INTERVALO_MS, alCambiarEntorno }: OpcionesMonitor) {
  let estado: EstadoConexion = 'comprobando';
  const suscriptos = new Set<() => void>();
  let reloj: ReturnType<typeof setInterval> | null = null;
  let dejarEntorno: (() => void) | null = null;
  // Solo cuenta la respuesta del último pedido: una respuesta vieja no pisa una más nueva
  let pedido = 0;

  const cambiar = (nuevo: EstadoConexion) => {
    if (nuevo === estado) return;
    estado = nuevo;
    for (const avisar of suscriptos) avisar();
  };

  const preguntar = async () => {
    const este = ++pedido;
    const responde = await comprobar().catch(() => false);
    if (este === pedido) cambiar(responde ? 'conectado' : 'sin-conexion');
  };

  return {
    estado: () => estado,
    comprobar: preguntar,
    suscribir(avisar: () => void) {
      suscriptos.add(avisar);
      if (suscriptos.size === 1) {
        preguntar();
        reloj = setInterval(preguntar, intervaloMs);
        dejarEntorno = alCambiarEntorno ? alCambiarEntorno(preguntar) : null;
      }
      return () => {
        suscriptos.delete(avisar);
        if (suscriptos.size === 0) {
          if (reloj) clearInterval(reloj);
          reloj = null;
          dejarEntorno?.();
          dejarEntorno = null;
        }
      };
    }
  };
}

// Avisos del navegador que hacen volver a preguntar: red que vuelve o se corta y ventana al frente
function avisosDelNavegador(avisar: () => void) {
  const eventos = ['online', 'offline', 'focus'] as const;
  for (const evento of eventos) window.addEventListener(evento, avisar);
  return () => { for (const evento of eventos) window.removeEventListener(evento, avisar); };
}

const monitor = crearMonitorConexion({ comprobar: servidorResponde, alCambiarEntorno: avisosDelNavegador });

// Estado de la conexión con el servidor y función para volver a preguntar ya
export function useConexion(): { conexion: EstadoConexion; comprobar: () => Promise<void> } {
  const conexion = useSyncExternalStore(monitor.suscribir, monitor.estado, monitor.estado);
  return { conexion, comprobar: monitor.comprobar };
}
