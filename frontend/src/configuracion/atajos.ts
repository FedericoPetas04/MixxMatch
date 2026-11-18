// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: ATAJOS GLOBALES
// La misma regla que escritorio/atajos.js, para avisar mientras se elige un atajo sin esperar la
// respuesta de la app (que lo valida de nuevo), y la lectura del atajo a partir de las teclas
// apretadas. Un test prueba las dos copias de la regla con los mismos casos.
// =========================================================================

const MODIFICADORES = ['Ctrl', 'Alt', 'Shift'];
const TECLAS_CON_NOMBRE = ['Space', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete'];
const RESERVADOS = ['Alt+F4', 'Ctrl+Alt+Delete', 'Alt+Space', 'Ctrl+Shift+Escape', 'Ctrl+F4', 'Alt+F10', 'Shift+F10'];
const LARGO_MAXIMO = 40;

const esFuncion = (tecla: string) => /^F([1-9]|1\d|2[0-4])$/.test(tecla);
const esCaracter = (tecla: string) => /^[A-Z0-9]$/.test(tecla);

// Revisa un atajo: { atajo } ya ordenado, o { motivo } con la explicación
export function revisarAtajo(texto: unknown): { atajo?: string; motivo?: string } {
  if (typeof texto !== 'string' || texto.length === 0 || texto.length > LARGO_MAXIMO) return { motivo: 'Ese atajo no tiene la forma esperada.' };
  const modificadores = new Set<string>();
  let tecla: string | null = null;
  for (const parte of texto.split('+').map(p => p.trim())) {
    const modificador = MODIFICADORES.find(m => m.toLowerCase() === parte.toLowerCase());
    if (modificador) {
      if (modificadores.has(modificador)) return { motivo: 'Ese atajo no tiene la forma esperada.' };
      modificadores.add(modificador);
      continue;
    }
    if (tecla !== null) return { motivo: 'El atajo lleva una sola tecla además de Ctrl, Alt o Shift.' };
    const conNombre = TECLAS_CON_NOMBRE.find(t => t.toLowerCase() === parte.toLowerCase());
    const normal = parte.length === 1 ? parte.toUpperCase() : /^f\d+$/i.test(parte) ? parte.toUpperCase() : conNombre;
    if (!normal || !(esCaracter(normal) || esFuncion(normal) || conNombre)) return { motivo: 'Esa tecla no se puede usar en un atajo.' };
    tecla = normal;
  }
  if (tecla === null) return { motivo: 'Falta la tecla: mantené Ctrl, Alt o Shift y apretá otra tecla.' };
  if (modificadores.size === 0) return { motivo: 'El atajo tiene que llevar Ctrl, Alt o Shift: funciona desde cualquier programa y una tecla sola dejaría de escribir.' };

  const atajo = [...MODIFICADORES.filter(m => modificadores.has(m)), tecla].join('+');
  if (RESERVADOS.includes(atajo)) return { motivo: 'Windows ya usa esa combinación.' };
  if (!esFuncion(tecla)) {
    if (modificadores.has('Ctrl') && modificadores.has('Alt')) {
      return { motivo: 'Ctrl+Alt con una letra o un número equivale a AltGr en muchos teclados y taparía caracteres como @ o €. Probá con una tecla de función.' };
    }
    if (modificadores.size < 2) {
      return { motivo: 'Con una letra, un número o una tecla de navegación usá dos modificadores (por ejemplo, Ctrl+Shift): con uno solo taparía atajos de casi todos los programas.' };
    }
  }
  return { atajo };
}

// Nombre de las teclas de navegación según el código físico de la tecla
const TECLAS_POR_CODIGO: Record<string, string> = {
  Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete'
};

// Lo que hace falta de un evento de teclado
export interface TeclaApretada {
  code: string;
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * Atajo que corresponde a las teclas apretadas, con el formato "Ctrl+Shift+F9".
 * Devuelve null mientras solo hay modificadores apretados (todavía falta la tecla).
 * Usa la tecla física (code), así no depende de la distribución ni de lo que escribiría con Shift.
 */
export function atajoDeEvento(e: TeclaApretada): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return null;
  let tecla: string;
  if (/^Key[A-Z]$/.test(e.code)) tecla = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) tecla = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) tecla = e.code;
  else tecla = TECLAS_POR_CODIGO[e.code] ?? e.key;
  return [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', tecla].filter(Boolean).join('+');
}
