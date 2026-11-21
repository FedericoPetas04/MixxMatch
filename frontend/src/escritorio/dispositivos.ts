// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - DISPOSITIVOS: QUÉ MOSTRAR
// A partir del estado que manda la app de escritorio, decide lo que muestra la sección Dispositivos:
// el orden de las salidas, qué perfil tiene asociada cada una, por qué no se puede cambiar algo
// (salida predeterminada o formato) y cuántos segundos le quedan a un formato sin confirmar.
// Sin React, para poder testearlo.
// =========================================================================

import { type EstadoAppEscritorio, type OpcionFormato, type SalidaAudio } from '../plataforma/plataforma';
import { esDeSalida } from '../plataforma/salidas';

// Las salidas con la predeterminada primero y el resto por nombre
export function ordenarSalidas(salidas: SalidaAudio[], actualId: string | null): SalidaAudio[] {
  return [...salidas].sort((a, b) => Number(b.id === actualId) - Number(a.id === actualId) || a.nombre.localeCompare(b.nombre, 'es'));
}

// Nombre del perfil que suena con esa salida (EQ automático), o null
export function perfilDeLaSalida(estado: EstadoAppEscritorio, salida: SalidaAudio): string | null {
  const asignacion = estado.asignaciones.find(a => esDeSalida(a, salida));
  return asignacion ? estado.perfiles.find(p => p.id === asignacion.perfilId)?.nombre ?? null : null;
}

// Por qué no se puede cambiar la salida predeterminada (null = se puede)
export function motivoSinPredeterminar(estado: EstadoAppEscritorio): string | null {
  if (!estado.audio.control) return 'Hace falta el ayudante de audio de Windows.';
  if (estado.audio.cambios === false) return estado.audio.motivoCambios ?? 'Windows no deja cambiar la salida predeterminada desde MixxMatch.';
  if (estado.audio.cambios === null) return 'Todavía se está comprobando si Windows deja hacer el cambio.';
  return null;
}

// Por qué no se puede cambiar el formato de esa salida (null = se puede)
export function motivoSinFormato(estado: EstadoAppEscritorio, salida: SalidaAudio): string | null {
  const general = motivoSinPredeterminar(estado);
  if (general) return general;
  if (estado.audio.formatoPendiente) return 'Primero confirmá o deshacé el cambio de formato anterior.';
  if (!salida.formato) return 'Windows no informa el formato actual de esta salida.';
  if (salida.formato.flotante) return 'El formato actual está en coma flotante y MixxMatch no podría volver a él: cambialo desde la configuración de sonido de Windows.';
  return null;
}

// Clave de un formato para un <select>: "48000:24"
export const claveFormato = (formato: OpcionFormato) => `${formato.hz}:${formato.bits}`;

// Formato a partir de su clave (null si no tiene la forma esperada)
export function formatoDeClave(clave: string): OpcionFormato | null {
  const partes = /^(\d+):(\d+)$/.exec(clave);
  return partes ? { hz: Number(partes[1]), bits: Number(partes[2]) } : null;
}

// ¿La lista de formatos incluye el actual de la salida?
export const incluyeActual = (formatos: OpcionFormato[], salida: SalidaAudio) =>
  Boolean(salida.formato) && formatos.some(f => f.hz === salida.formato!.hz && f.bits === salida.formato!.bits);

// Segundos que faltan para que un formato sin confirmar vuelva al anterior
export function segundosRestantes(vence: number, ahora: number): number {
  return Math.max(0, Math.ceil((vence - ahora) / 1000));
}
