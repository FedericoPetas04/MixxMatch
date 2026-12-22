// =========================================================================
// MIXXMATCH FRONTEND - TEXTOS PARA LOS ERRORES DE PANTALLA
// Traduce un error de render, de carga de una sección o de ruta al aviso que ve el usuario, y arma
// el resumen acotado que se guarda en el registro local de la app de escritorio.
// =========================================================================

// Aviso que se muestra cuando una pantalla falla
export interface AvisoError {
  titulo: string;
  detalle: string;
  // true si falló la descarga de la sección (sin conexión o versión vieja abierta)
  esDeCarga: boolean;
}

const LARGO_MENSAJE = 500;
const LARGO_PILA = 4000;
// Mensajes de Chromium, Firefox y Safari cuando no se puede bajar un módulo diferido
const FALLA_DE_CARGA = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

// Texto de cualquier valor lanzado como error
function mensajeDe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'statusText' in error) return String((error as { statusText: unknown }).statusText);
  return 'Error desconocido';
}

// true si es el aviso del router de una ruta que no existe (no es una falla de la app)
export function esRutaInexistente(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { status?: unknown }).status === 404);
}

// Aviso para el usuario según el tipo de error
export function describirError(error: unknown): AvisoError {
  if (esRutaInexistente(error)) {
    return { titulo: 'Esa página no existe', detalle: 'El enlace puede estar mal escrito o ser de una versión anterior.', esDeCarga: false };
  }
  if (FALLA_DE_CARGA.test(mensajeDe(error))) {
    return { titulo: 'No se pudo cargar esta sección', detalle: 'Revisá la conexión y probá de nuevo.', esDeCarga: true };
  }
  return {
    titulo: 'Algo salió mal en esta pantalla',
    detalle: 'El resto de la app sigue funcionando. Probá de nuevo; si se repite, recargá.',
    esDeCarga: false
  };
}

// Mensaje y pila acotados para el registro local (nunca incluye datos del usuario: solo el error)
export function resumirError(error: unknown): { mensaje: string; pila?: string } {
  const mensaje = mensajeDe(error).slice(0, LARGO_MENSAJE) || 'Error desconocido';
  const pila = error instanceof Error && typeof error.stack === 'string' ? error.stack.slice(0, LARGO_PILA) : undefined;
  return pila ? { mensaje, pila } : { mensaje };
}
