// =========================================================================
// MIXXMATCH ESCRITORIO - ARGUMENTOS CON LOS QUE SE ABRE LA APP
// Lee la línea de comandos de la app (al arrancar o cuando se la abre de nuevo y ya está andando).
// Lista cerrada; lo demás (los argumentos de Chromium, la carpeta de la app en desarrollo) se ignora:
//   --oculta             arranca sin ventana (arranque con Windows)
//   --alternar           enciende o apaga el EQ (lista de saltos de la barra de tareas)
//   --perfil=<id>        hace sonar un perfil guardado; "ninguno" = sin EQ (lista de saltos)
//   mixxmatch://…        un enlace (enlaces.js)
//   <ruta>.mixxeq/.txt   un archivo de EQ abierto con la app ("Abrir con" o doble clic)
// El perfil se valida acá por su forma y en main.js contra los perfiles guardados. Del archivo solo
// se toma la ruta; lo lee archivos.js. Sin Electron, para poder testearlo.
// =========================================================================

const path = require('node:path');
const { leerEnlace, esEnlace, UUID } = require('./enlaces');
const { EXTENSIONES } = require('./archivos');

const ARG_OCULTA = '--oculta';
const ARG_ALTERNAR = '--alternar';
const PREFIJO_PERFIL = '--perfil=';
const SIN_PERFIL = 'ninguno';
const LARGO_RUTA = 1024;

/**
 * Lee los argumentos (sin el primero, que es el programa). Devuelve:
 *  oculta, alternar: booleanos
 *  perfil:  id del perfil guardado, null (= sin EQ) o undefined si no se pidió
 *  enlace:  { tipo, valor } del primer enlace válido, o null
 *  archivo: ruta absoluta del primer archivo de EQ, o null
 *  descartados: cuántos enlaces o perfiles se descartaron por no tener la forma esperada
 */
function leerArgumentos(argv, { esAbsoluta = path.isAbsolute } = {}) {
  const lista = Array.isArray(argv) ? argv.slice(1) : [];
  const leidos = { oculta: false, alternar: false, perfil: undefined, enlace: null, archivo: null, descartados: 0 };
  for (const arg of lista) {
    if (typeof arg !== 'string') continue;
    if (arg === ARG_OCULTA) leidos.oculta = true;
    else if (arg === ARG_ALTERNAR) leidos.alternar = true;
    else if (arg.startsWith(PREFIJO_PERFIL)) {
      const id = arg.slice(PREFIJO_PERFIL.length);
      if (id === SIN_PERFIL) leidos.perfil = null;
      else if (UUID.test(id)) leidos.perfil = id.toLowerCase();
      else leidos.descartados += 1;
    } else if (esEnlace(arg)) {
      const enlace = leerEnlace(arg);
      if (!enlace) leidos.descartados += 1;
      else if (!leidos.enlace) leidos.enlace = enlace;
    } else if (!leidos.archivo && !arg.startsWith('-') && arg.length <= LARGO_RUTA && esAbsoluta(arg)
      && EXTENSIONES.includes(path.extname(arg).toLowerCase())) {
      leidos.archivo = arg;
    }
  }
  return leidos;
}

// ¿Los argumentos piden algo que se hace sin mostrar la ventana? (lista de saltos)
const soloAcciones = leidos => (leidos.alternar || leidos.perfil !== undefined) && !leidos.enlace && !leidos.archivo;

module.exports = { ARG_OCULTA, ARG_ALTERNAR, PREFIJO_PERFIL, SIN_PERFIL, leerArgumentos, soloAcciones };
