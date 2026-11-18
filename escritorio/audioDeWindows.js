// =========================================================================
// MIXXMATCH ESCRITORIO - AUDIO DE WINDOWS (AYUDANTE NATIVO)
// Abre en segundo plano nativo/MixxMatchAudio.exe (ver nativo/MixxMatchAudio.cs), que usa la API
// Core Audio de Windows, y avisa cada estado que informa: la salida predeterminada y las
// conectadas, con su ID fijo, su tipo y si tienen Equalizer APO. Windows avisa los cambios al
// momento, así que no hace falta preguntar. Si el ayudante se cierra, se vuelve a abrir unas
// veces; si sigue fallando, avisa para que main.js pase a la detección por Chromium.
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
 *  ruta:      ejecutable del ayudante (argumentos: solo para los tests)
 *  alEstado:  ({ actual, conectadas }) => cada vez que cambia algo
 *  alError:   (mensaje) => errores que informa el ayudante
 *  alRendirse: () => el ayudante falló varias veces seguidas; no se vuelve a abrir
 * Devuelve { pedirEstado(), detener() }.
 */
function iniciarAudioDeWindows({ ruta, argumentos = [], alEstado, alError = () => {}, alRendirse = () => {} }) {
  let proceso = null;
  let detenido = false;
  let fallas = 0;

  function abrir() {
    const inicio = Date.now();
    let pendiente = '';
    try {
      proceso = spawn(ruta, argumentos, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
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
        const mensaje = linea ? leerLineaAyudante(linea) : null;
        if (mensaje && mensaje.tipo === 'estado') alEstado({ actual: mensaje.actual, conectadas: mensaje.conectadas });
        else if (mensaje && mensaje.tipo === 'error') alError(mensaje.mensaje);
      }
    });
    proceso.stdin.on('error', () => {});
    proceso.on('error', terminar);
    proceso.on('exit', () => terminar(null, Date.now() - inicio));
  }

  // El ayudante se cerró: se reabre unas veces y después se avisa
  function terminar(error, duracion = 0) {
    if (!proceso && !error) return;
    proceso = null;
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
    // Pide el estado de nuevo (el ayudante contesta aunque no haya cambios)
    pedirEstado() {
      if (proceso && proceso.stdin.writable) proceso.stdin.write('estado\n');
    },
    // Cierra el ayudante (al cerrar su entrada termina solo)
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
