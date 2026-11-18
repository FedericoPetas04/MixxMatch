// =========================================================================
// MIXXMATCH ESCRITORIO - ATAJOS DE TECLADO GLOBALES
// Revisa que un atajo elegido por el usuario se pueda usar como atajo global (funciona desde
// cualquier programa) sin romper nada: tiene que llevar modificadores, no puede tapar caracteres
// (Ctrl+Alt+letra equivale a AltGr+letra en muchos teclados) ni combinaciones que ya usa Windows
// o casi todos los programas (Ctrl+C, Alt+F4...). El formato es el de los aceleradores de Electron:
// "Ctrl+Shift+F9". La misma regla está en frontend/src/configuracion/atajos.ts, para avisar
// mientras se elige; un test compara las dos.
// =========================================================================

const { ErrorDeValidacion } = require('./validar');

// Modificadores en el orden en que se escriben
const MODIFICADORES = ['Ctrl', 'Alt', 'Shift'];
// Teclas con nombre que se aceptan, además de letras, números y F1 a F24
const TECLAS_CON_NOMBRE = ['Space', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete'];
// Combinaciones que usa Windows
const RESERVADOS = ['Alt+F4', 'Ctrl+Alt+Delete', 'Alt+Space', 'Ctrl+Shift+Escape', 'Ctrl+F4', 'Alt+F10', 'Shift+F10'];
const LARGO_MAXIMO = 40;

const esFuncion = tecla => /^F([1-9]|1\d|2[0-4])$/.test(tecla);
const esCaracter = tecla => /^[A-Z0-9]$/.test(tecla);

/**
 * Revisa un atajo. Devuelve { atajo } ya ordenado ("Shift+Ctrl+f9" → "Ctrl+Shift+F9") o
 * { motivo } con la explicación para el usuario.
 */
function revisarAtajo(texto) {
  if (typeof texto !== 'string' || texto.length === 0 || texto.length > LARGO_MAXIMO) return { motivo: 'Ese atajo no tiene la forma esperada.' };
  const partes = texto.split('+').map(p => p.trim());
  const modificadores = new Set();
  let tecla = null;
  for (const parte of partes) {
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

// El atajo ordenado, o lanza un ErrorDeValidacion con el motivo
function validarAtajo(texto) {
  const { atajo, motivo } = revisarAtajo(texto);
  if (!atajo) throw new ErrorDeValidacion(motivo);
  return atajo;
}

module.exports = { MODIFICADORES, TECLAS_CON_NOMBRE, RESERVADOS, revisarAtajo, validarAtajo };
