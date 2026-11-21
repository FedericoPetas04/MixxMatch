// =========================================================================
// MIXXMATCH FRONTEND - SALIDAS DE AUDIO
// Nombres de los tipos de salida que informa Windows, cómo se reconoce de qué salida es un perfil
// asociado, los textos de frecuencias y formatos (también los usa el Panel DAC de la web) y el
// hook para ejecutar una acción del puente nativo avisando si falla.
// =========================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { type AsignacionSalida, type FormatoAudio, type OpcionFormato, type SalidaAudio, type TipoSalida } from './plataforma';

// Frecuencia en kHz con coma decimal: 44100 → "44,1 kHz", 48000 → "48 kHz"
export function textoFrecuencia(hz: number): string {
  return `${(Math.round(hz / 100) / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 })} kHz`;
}

// Formato de una salida: "24 bits · 48 kHz" (con "coma flotante" si corresponde)
export function textoFormato(formato: OpcionFormato | FormatoAudio): string {
  const flotante = 'flotante' in formato && formato.flotante ? ' (coma flotante)' : '';
  return `${formato.bits} bits${flotante} · ${textoFrecuencia(formato.hz)}`;
}

// Nombre de cada tipo de salida que informa Windows
export const TIPOS_SALIDA: Record<TipoSalida, string> = {
  auriculares: 'Auriculares',
  auricularConMicrofono: 'Auricular con micrófono',
  parlantes: 'Parlantes',
  linea: 'Salida de línea',
  digital: 'Digital',
  hdmi: 'HDMI',
  red: 'Red',
  telefono: 'Teléfono'
};

// ¿La asignación es de esa salida? Por el ID, o por el nombre si se guardó sin ID fijo (igual que la app)
export const esDeSalida = (a: AsignacionSalida, s: SalidaAudio) =>
  a.salidaId === s.id || a.salidaId === s.nombre || (s.id === s.nombre && a.nombre === s.nombre);

// Ejecuta acciones del puente nativo de a una: mientras corre, "ocupado" es true; si falla, muestra
// el motivo en un aviso
export function useAccionNativa(errorPorDefecto = 'No se pudo cambiar el EQ del sistema') {
  const [ocupado, setOcupado] = useState(false);

  const ejecutar = async (accion: () => Promise<unknown>, exito?: string) => {
    setOcupado(true);
    try {
      await accion();
      if (exito) toast.success(exito);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : errorPorDefecto);
    } finally {
      setOcupado(false);
    }
  };

  return { ocupado, ejecutar };
}
