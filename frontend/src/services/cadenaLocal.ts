// =========================================================================
// MIXXMATCH FRONTEND - CADENA SIN CUENTA
// Sin sesión no hay setups donde guardar la cadena: la última elegida (auricular, fuente y
// amplificador) se recuerda en el almacenamiento local de este equipo. La usan el dashboard y los
// primeros pasos de la app de escritorio, que ya preguntan qué auricular se tiene.
// =========================================================================

const CLAVE_CADENA = 'mixxmatch_cadena';

// Equipos de la cadena recordada (ids del catálogo; lo que falta no se eligió)
export interface CadenaLocal {
  hpId?: string;
  srcId?: string;
  ampId?: string;
  // Un auricular con DAC integrado que se usa por cable, con la fuente de la cadena
  conFuente?: boolean;
}

// Lee la cadena recordada; vacía si no hay o si lo guardado no sirve
export function leerCadenaLocal(): CadenaLocal {
  try {
    const guardada: unknown = JSON.parse(localStorage.getItem(CLAVE_CADENA) || '{}');
    if (!guardada || typeof guardada !== 'object') return {};
    const { hpId, srcId, ampId, conFuente } = guardada as Record<string, unknown>;
    const id = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    return { hpId: id(hpId), srcId: id(srcId), ampId: id(ampId), conFuente: conFuente === true };
  } catch {
    return {};
  }
}

// Guarda los equipos indicados; los demás quedan como estaban
export function guardarCadenaLocal(cambios: CadenaLocal): void {
  try {
    localStorage.setItem(CLAVE_CADENA, JSON.stringify({ ...leerCadenaLocal(), ...cambios }));
  } catch {
    // Sin almacenamiento: dura lo que la ventana
  }
}
