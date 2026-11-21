// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - DATOS DE LAS SALIDAS DE AUDIO
// Hooks para lo que no viene en el estado de la app y hay que preguntarle al audio de Windows:
// los formatos que acepta cada salida (se guardan mientras la app está abierta, porque no cambian)
// y si otro programa tiene la salida en modo exclusivo (se vuelve a preguntar cada 5 s, solo
// mientras la ventana se ve).
// =========================================================================

import { useEffect, useState } from 'react';
import { puenteEscritorio, type OpcionFormato } from '../plataforma/plataforma';

const INTERVALO_EXCLUSIVO_MS = 5000;
// Formatos ya leídos, por salida
const formatosLeidos = new Map<string, OpcionFormato[]>();

// Olvida los formatos leídos (al volver a escanear)
export function olvidarFormatos() {
  formatosLeidos.clear();
}

// Formatos que acepta una salida: null mientras se leen, [] si no se pudieron leer
export function useFormatos(salidaId: string | null, habilitado: boolean): OpcionFormato[] | null {
  const [formatos, setFormatos] = useState<OpcionFormato[] | null>(() => (salidaId ? formatosLeidos.get(salidaId) ?? null : null));

  useEffect(() => {
    const puente = puenteEscritorio();
    if (!puente || !salidaId || !habilitado) {
      setFormatos(null);
      return;
    }
    const guardados = formatosLeidos.get(salidaId);
    if (guardados) {
      setFormatos(guardados);
      return;
    }
    setFormatos(null);
    let vigente = true;
    puente.audio.formatos(salidaId).then(
      lista => {
        formatosLeidos.set(salidaId, lista);
        if (vigente) setFormatos(lista);
      },
      () => { if (vigente) setFormatos([]); }
    );
    return () => { vigente = false; };
  }, [salidaId, habilitado]);

  return formatos;
}

// Si otro programa tiene la salida en modo exclusivo (null = no se sabe)
export function useExclusivo(salidaId: string | null, habilitado: boolean): boolean | null {
  const [exclusivo, setExclusivo] = useState<boolean | null>(null);

  useEffect(() => {
    setExclusivo(null);
    const puente = puenteEscritorio();
    if (!puente || !salidaId || !habilitado) return;
    let vigente = true;
    const preguntar = () => {
      if (document.visibilityState !== 'visible') return;
      puente.audio.exclusivo(salidaId).then(
        valor => { if (vigente) setExclusivo(valor); },
        () => { if (vigente) setExclusivo(null); }
      );
    };
    preguntar();
    const intervalo = window.setInterval(preguntar, INTERVALO_EXCLUSIVO_MS);
    document.addEventListener('visibilitychange', preguntar);
    return () => {
      vigente = false;
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', preguntar);
    };
  }, [salidaId, habilitado]);

  return exclusivo;
}
