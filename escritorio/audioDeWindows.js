// =========================================================================
// MIXXMATCH ESCRITORIO - AUDIO DE WINDOWS (AYUDANTE NATIVO)
// Abre en segundo plano nativo/MixxMatchAudio.exe (ver nativo/MixxMatchAudio.cs), que usa la API
// Core Audio de Windows, y avisa cada estado que informa: la salida predeterminada y las
// conectadas, con su ID fijo, su tipo, si tienen Equalizer APO, su formato y su volumen. Windows
// avisa los cambios al momento, así que no hace falta preguntar.
// También le hace pedidos (formatos, volumen, silencio, salida predeterminada, formato): cada uno
// va con un número y espera la respuesta con ese número, con tiempo de espera. Solo se mandan
// pedidos de una lista cerrada, con datos sin espacios ni caracteres de control.
// Si el ayudante se cierra, se vuelve a abrir unas veces; si sigue fallando, avisa para que
// main.js pase a la detección por Chromium.
// =========================================================================

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { leerLineaAyudante } = require('./salidaDeAudio');

const EJECUTABLE = 'MixxMatchAudio.exe';
// Reintentos si el ayudante se cierra solo; si anduvo un rato, se vuelve a contar desde cero
const REINTENTOS = 3;
const ESPERA_REINTENTO_MS = 2000;
const TIEMPO_ESTABLE_MS = 60 * 1000;
// Una línea más larga que esto no es del ayudante
const LARGO_MAXIMO_LINEA = 256 * 1024;
// Pedidos que entiende el ayudante y cuánto se espera cada respuesta
const PEDIDOS = new Set(['estado', 'formatos', 'exclusivo', 'volumen', 'silenciar', 'predeterminar', 'formato']);
const TIEMPO_PEDIDO_MS = 8000;
// Cada dato de un pedido: caracteres visibles, sin espacios (los ID de Windows tienen esa forma)
const DATO_VALIDO = /^[\x21-\x7e]{1,200}$/;
const NUMERO_MAXIMO = 2 ** 31 - 1;

// Dónde está el ayudante: en la app empaquetada, en resources/nativo; en desarrollo, en nativo/bin
function rutaAyudante(empaquetada, carpetaRecursos) {
  return empaquetada
    ? path.join(carpetaRecursos, 'nativo', EJECUTABLE)
    : path.join(__dirname, 'nativo', 'bin', EJECUTABLE);
}

// true si el ayudante se puede usar en esta PC (Windows y el ejecutable presente)
function ayudanteDisponible(ruta) {
  return process.platform === 'win32' && fs.existsSync(ruta);
}

/**
 * Abre el ayudante y lo mantiene andando.
 *  ruta:         ejecutable del ayudante (argumentos y entorno: solo para el ayudante simulado)
 *  alEstado:     ({ actual, conectadas, cambios, motivoCambios }) => cada vez que cambia algo
 *  alError:      (mensaje) => errores que informa el ayudante
 *  alRendirse:   () => el ayudante falló varias veces seguidas; no se vuelve a abrir
 *  tiempoPedido: cuánto se espera la respuesta de un pedido (ms)
 * Devuelve { pedir(pedido, ...datos), pedirEstado(), detener() }.
 */
function iniciarAudioDeWindows({
  ruta, argumentos = [], entorno = null, alEstado, alError = () => {}, alRendirse = () => {}, tiempoPedido = TIEMPO_PEDIDO_MS
}) {
  let proceso = null;
  let detenido = false;
  let fallas = 0;
  let ultimoNumero = 0;
  // Pedidos esperando respuesta, por su número
  const pendientes = new Map();

  // Rechaza todos los pedidos que esperaban respuesta
  function rechazarPendientes(motivo) {
    for (const { rechazar, espera } of pendientes.values()) {
      clearTimeout(espera);
      rechazar(new Error(motivo));
    }
    pendientes.clear();
  }

  // Atiende una línea del ayudante
  function atender(linea) {
    const mensaje = leerLineaAyudante(linea);
    if (!mensaje) return;
    if (mensaje.tipo === 'estado') {
      alEstado({ actual: mensaje.actual, conectadas: mensaje.conectadas, cambios: mensaje.cambios, motivoCambios: mensaje.motivoCambios });
    } else if (mensaje.tipo === 'error') {
      alError(mensaje.mensaje);
    } else if (mensaje.tipo === 'respuesta') {
      const pedido = pendientes.get(mensaje.n);
      if (!pedido) return;
      pendientes.delete(mensaje.n);
      clearTimeout(pedido.espera);
      if (mensaje.ok) pedido.resolver(mensaje.datos);
      else pedido.rechazar(new Error(mensaje.error));
    }
  }

  function abrir() {
    const inicio = Date.now();
    let pendiente = '';
    try {
      proceso = spawn(ruta, argumentos, {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
        ...(entorno ? { env: { ...process.env, ...entorno } } : {})
      });
    } catch (error) {
      return terminar(error);
    }

    proceso.stdout.setEncoding('utf8');
    proceso.stdout.on('data', trozo => {
      pendiente += trozo;
      if (pendiente.length > LARGO_MAXIMO_LINEA) pendiente = '';
      let fin;
      while ((fin = pendiente.indexOf('\n')) >= 0) {
        const linea = pendiente.slice(0, fin).trim();
        pendiente = pendiente.slice(fin + 1);
        if (linea) atender(linea);
      }
    });
    proceso.stdin.on('error', () => {});
    proceso.on('error', terminar);
    proceso.on('exit', () => terminar(null, Date.now() - inicio));
  }

  // El ayudante se cerró: lo que esperaba respuesta falla, y se reabre unas veces antes de avisar
  function terminar(error, duracion = 0) {
    if (!proceso && !error) return;
    proceso = null;
    rechazarPendientes('El ayudante de audio de Windows se cerró antes de contestar.');
    if (detenido) return;
    if (error) alError(`No se pudo abrir el ayudante de audio: ${error.message}`);
    fallas = duracion > TIEMPO_ESTABLE_MS ? 1 : fallas + 1;
    if (fallas > REINTENTOS) {
      detenido = true;
      alRendirse();
      return;
    }
    setTimeout(() => { if (!detenido) abrir(); }, ESPERA_REINTENTO_MS);
  }

  abrir();

  return {
    // Manda un pedido y devuelve sus datos (o falla con el motivo que da el ayudante)
    pedir(pedido, ...datos) {
      if (!PEDIDOS.has(pedido)) return Promise.reject(new Error('Ese pedido no existe.'));
      const textos = datos.map(String);
      if (textos.some(t => !DATO_VALIDO.test(t))) return Promise.reject(new Error('El pedido trae datos que no sirven.'));
      if (!proceso || !proceso.stdin.writable) return Promise.reject(new Error('El ayudante de audio de Windows no está andando.'));
      ultimoNumero = ultimoNumero >= NUMERO_MAXIMO ? 1 : ultimoNumero + 1;
      const n = ultimoNumero;
      return new Promise((resolver, rechazar) => {
        const espera = setTimeout(() => {
          pendientes.delete(n);
          rechazar(new Error('El audio de Windows no contestó a tiempo.'));
        }, tiempoPedido);
        pendientes.set(n, { resolver, rechazar, espera });
        proceso.stdin.write(`${[n, pedido, ...textos].join(' ')}\n`);
      });
    },
    // Pide el estado de nuevo (el ayudante contesta aunque no haya cambios)
    pedirEstado() {
      if (proceso && proceso.stdin.writable) proceso.stdin.write('estado\n');
    },
    // Cierra el ayudante (al cerrar su entrada termina solo, después de atender lo que ya recibió)
    detener() {
      detenido = true;
      if (proceso) {
        proceso.stdin.end();
        const actual = proceso;
        setTimeout(() => { if (actual.exitCode === null) actual.kill(); }, 1000).unref();
      }
    }
  };
}

module.exports = { rutaAyudante, ayudanteDisponible, iniciarAudioDeWindows };
