// =========================================================================
// MIXXMATCH ESCRITORIO - VALIDACIÓN DE LO QUE LLEGA DESDE LA VENTANA
// Piezas para revisar cada dato que manda el frontend por el puente (ver puente.js): textos con
// largo máximo, números en rango, opciones de una lista y objetos solo con claves conocidas.
// Cada función devuelve el valor limpio o lanza un ErrorDeValidacion con un mensaje para mostrar.
// =========================================================================

// Error de un dato que no tiene la forma esperada
class ErrorDeValidacion extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorDeValidacion';
  }
}

// Lanza un ErrorDeValidacion
function rechazar(mensaje) {
  throw new ErrorDeValidacion(mensaje);
}

// Texto de hasta "max" caracteres (por defecto, no vacío)
function texto(valor, { nombre = 'El texto', max, permitirVacio = false } = {}) {
  if (typeof valor !== 'string') rechazar(`${nombre} tiene que ser texto.`);
  if (!permitirVacio && valor.trim() === '') rechazar(`${nombre} no puede estar vacío.`);
  if (typeof max === 'number' && valor.length > max) rechazar(`${nombre} es demasiado largo (máximo ${max} caracteres).`);
  return valor;
}

// Texto que puede faltar (undefined o null → undefined)
function textoOpcional(valor, opciones) {
  return valor === undefined || valor === null ? undefined : texto(valor, opciones);
}

// Identificador que puede ser null (null o undefined → null)
function idOpcional(valor, opciones) {
  return valor === undefined || valor === null ? null : texto(valor, opciones);
}

// true o false
function booleano(valor, nombre = 'El valor') {
  if (typeof valor !== 'boolean') rechazar(`${nombre} tiene que ser verdadero o falso.`);
  return valor;
}

// Número finito dentro del rango
function numero(valor, { nombre = 'El número', min = -Infinity, max = Infinity } = {}) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) rechazar(`${nombre} tiene que ser un número.`);
  if (valor < min || valor > max) rechazar(`${nombre} tiene que estar entre ${min} y ${max}.`);
  return valor;
}

// Número entero dentro del rango
function entero(valor, opciones = {}) {
  const limpio = numero(valor, opciones);
  if (!Number.isInteger(limpio)) rechazar(`${opciones.nombre || 'El número'} tiene que ser entero.`);
  return limpio;
}

// Uno de los valores de la lista
function opcion(valor, lista, nombre = 'El valor') {
  if (!lista.includes(valor)) rechazar(`${nombre} no está entre las opciones disponibles.`);
  return valor;
}

// Objeto simple (ni arreglo, ni null, ni instancia de una clase) solo con las claves permitidas
function objeto(valor, clavesPermitidas, nombre = 'El dato') {
  const prototipo = valor === null || typeof valor !== 'object' ? undefined : Object.getPrototypeOf(valor);
  if (Array.isArray(valor) || (prototipo !== Object.prototype && prototipo !== null)) rechazar(`${nombre} tiene que ser un objeto.`);
  const desconocida = Object.keys(valor).find(clave => !clavesPermitidas.includes(clave));
  if (desconocida !== undefined) rechazar(`${nombre} tiene un campo que no se reconoce: "${String(desconocida).slice(0, 40)}".`);
  return valor;
}

module.exports = { ErrorDeValidacion, texto, textoOpcional, idOpcional, booleano, numero, entero, opcion, objeto };
