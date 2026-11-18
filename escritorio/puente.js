// =========================================================================
// MIXXMATCH ESCRITORIO - PUENTE: PEDIDOS DE LA VENTANA AL PROCESO PRINCIPAL
// Registro central de los canales que atiende el proceso principal. Cada canal se llama
// "dominio:accion" (eq-sistema, app, preferencias, diagnostico, salida...) y declara cómo se validan
// sus datos: sin validador no se puede registrar. Antes de atender se comprueba que el pedido venga
// del frontend propio, que no traiga datos de más y que cada dato pase su validación (validar.js).
// No depende de Electron: main.js le pasa cómo registrar los canales, así se puede testear.
// =========================================================================

const { ErrorDeValidacion } = require('./validar');

const FORMA_CANAL = /^[a-z]+(-[a-z]+)*:[a-z]+(-[a-z]+)*$/;

// Validador de un pedido que no lleva datos
function sinArgumentos(args) {
  if (args.length > 0) throw new ErrorDeValidacion('Este pedido no lleva datos.');
  return [];
}

// Validador de un pedido con datos: un validador por dato, en orden. Rechaza los datos de más.
function argumentos(...validadores) {
  return args => {
    if (args.length > validadores.length) throw new ErrorDeValidacion('El pedido trae datos de más.');
    return validadores.map((validar, i) => validar(args[i]));
  };
}

/**
 * Crea el puente.
 *  registrar:    (canal, manejador) => registra un pedido con respuesta (ipcMain.handle)
 *  escuchar:     (canal, manejador) => registra un aviso sin respuesta (ipcMain.on)
 *  origenValido: (evento) => true si el pedido viene del frontend propio
 *  alError:      (canal, error) => errores de los avisos (no tienen a quién contestarle)
 */
function crearPuente({ registrar, escuchar, origenValido, alError = () => {} }) {
  const canales = new Set();

  // Anota el canal; no se puede repetir ni registrar sin validador
  function declarar(canal, validar, funcion) {
    if (typeof canal !== 'string' || !FORMA_CANAL.test(canal)) throw new Error(`Nombre de canal inválido: ${canal}`);
    if (canales.has(canal)) throw new Error(`El canal ${canal} ya está registrado.`);
    if (typeof validar !== 'function') throw new Error(`El canal ${canal} no declara cómo validar sus datos.`);
    if (typeof funcion !== 'function') throw new Error(`El canal ${canal} no tiene quién lo atienda.`);
    canales.add(canal);
  }

  return {
    // Pedido con respuesta: el error de validación o de la función llega al frontend
    atender(canal, validar, funcion) {
      declarar(canal, validar, funcion);
      registrar(canal, async (evento, ...args) => {
        if (!origenValido(evento)) throw new Error('Origen no permitido');
        return funcion(...validar(args));
      });
    },

    // Aviso sin respuesta: lo que no pasa la validación se descarta
    alAviso(canal, validar, funcion) {
      declarar(canal, validar, funcion);
      escuchar(canal, (evento, ...args) => {
        if (!origenValido(evento)) return;
        Promise.resolve()
          .then(() => funcion(...validar(args)))
          .catch(error => alError(canal, error));
      });
    },

    // Canales registrados
    canales: () => [...canales]
  };
}

module.exports = { crearPuente, sinArgumentos, argumentos };
