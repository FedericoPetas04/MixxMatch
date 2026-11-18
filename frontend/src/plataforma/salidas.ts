// =========================================================================
// MIXXMATCH FRONTEND - SALIDAS DE AUDIO (APP DE ESCRITORIO)
// Nombres de los tipos de salida que informa Windows, cómo se reconoce de qué salida es un perfil
// asociado y el hook para ejecutar una acción del puente nativo avisando si falla.
// =========================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { type AsignacionSalida, type SalidaAudio, type TipoSalida } from './plataforma';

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
