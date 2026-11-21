// =========================================================================
// MIXXMATCH ESCRITORIO - ACTUALIZACIONES
// Busca, descarga e instala versiones nuevas con electron-updater (o, en las pruebas, con uno
// simulado que se porta igual). Reglas:
//  - Nada se descarga sin verificar antes la firma del manifiesto (firmaActualizaciones.js).
//  - Canal estable o beta, según las preferencias; nunca vuelve a una versión anterior.
//  - Con las actualizaciones automáticas, busca al rato de abrir y cada 6 horas, y descarga sola lo
//    que esté bien firmado. Lo descargado se instala al reiniciar desde Configuración o al salir.
//  - Sin servidor de actualizaciones o sin la clave pública, queda inactiva con el motivo.
// Avisa cada cambio con alCambiar (main.js lo suma al estado de la app). Sin Electron, para poder testearlo.
// =========================================================================

const { verificar, notasEnTexto } = require('./firmaActualizaciones');

const ESPERA_INICIAL_MS = 20 * 1000;
const INTERVALO_MS = 6 * 60 * 60 * 1000;

// Mensaje para mostrar a partir de un error de electron-updater
function textoDelError(error) {
  const texto = String(error && (error.message || error) || '');
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|net::/i.test(texto)) return 'No se pudo conectar con el servidor de actualizaciones.';
  if (/sha512 checksum mismatch|checksum/i.test(texto)) return 'Lo descargado no coincide con la versión publicada: se descartó.';
  if (/HttpError: 404|status 404|Cannot find (latest|beta)/i.test(texto)) return 'El servidor de actualizaciones todavía no tiene ninguna versión publicada.';
  return 'No se pudo completar la actualización.';
}

/**
 * Crea el control de las actualizaciones.
 *  actualizador:   autoUpdater de electron-updater (o el simulado); null si no hay
 *  motivo:         por qué no hay actualizador (para mostrar)
 *  clavePublica:   clave Ed25519 (PEM) con la que se verifican los manifiestos
 *  versionActual:  versión de la app
 *  canal, automaticas: () => preferencias actualizaciones.canal ('estable' | 'beta') y .automaticas
 *  alCambiar:      () => avisa que cambió el estado
 *  anotar:         (nivel, mensaje, detalle) => registro local
 *  antesDeInstalar: () => se llama justo antes de cerrar la app para instalar
 *  programar, cancelar, ahora: para los tests
 */
function crearActualizaciones({
  actualizador, motivo = null, clavePublica, versionActual, canal = () => 'estable', automaticas = () => true,
  alCambiar = () => {}, anotar = () => {}, antesDeInstalar = () => {},
  programar = (f, ms) => setTimeout(f, ms), cancelar = t => clearTimeout(t), ahora = () => Date.now()
}) {
  const disponible = Boolean(actualizador);
  let fase = 'inactiva';
  let version = null;
  let notas = null;
  let progreso = null;
  let error = null;
  let ultimaBusqueda = null;
  // Manifiesto verificado que se puede descargar (o que ya se descargó)
  let verificado = null;
  let temporizador = null;

  const avisar = () => { try { alCambiar(); } catch { /* el aviso no puede romper la actualización */ } };

  function pasarA(nueva, cambios = {}) {
    fase = nueva;
    if ('version' in cambios) version = cambios.version;
    if ('notas' in cambios) notas = cambios.notas;
    if ('progreso' in cambios) progreso = cambios.progreso;
    error = 'error' in cambios ? cambios.error : null;
    avisar();
  }

  // Canal y comportamiento de electron-updater según las preferencias
  function configurar() {
    if (!disponible) return;
    const beta = canal() === 'beta';
    actualizador.autoDownload = false;
    actualizador.autoInstallOnAppQuit = true;
    actualizador.allowDowngrade = false;
    actualizador.allowPrerelease = beta;
    actualizador.channel = beta ? 'beta' : 'latest';
  }

  // Un manifiesto recién leído: se descarga solo si la firma es de MixxMatch
  function alHaberVersion(info) {
    const { valida, motivo: porQue } = verificar(info, clavePublica);
    if (!valida) {
      verificado = null;
      anotar('error', `Se rechazó la versión ${info && info.version}: ${porQue}`);
      pasarA('error', { version: info && typeof info.version === 'string' ? info.version : null, notas: null, progreso: null, error: `${porQue} No se descargó.` });
      return;
    }
    verificado = info;
    pasarA('disponible', { version: info.version, notas: notasEnTexto(info.releaseNotes), progreso: null });
    if (automaticas()) descargar().catch(() => {});
  }

  if (disponible) {
    configurar();
    actualizador.on('checking-for-update', () => { if (fase !== 'descargando' && fase !== 'lista') pasarA('buscando'); });
    actualizador.on('update-not-available', () => { ultimaBusqueda = ahora(); pasarA('al-dia', { version: null, notas: null, progreso: null }); });
    actualizador.on('update-available', info => { ultimaBusqueda = ahora(); alHaberVersion(info); });
    actualizador.on('download-progress', datos => {
      const porcentaje = Math.max(0, Math.min(100, Math.floor(Number(datos && datos.percent) || 0)));
      if (fase !== 'descargando' || porcentaje !== progreso) pasarA('descargando', { progreso: porcentaje });
    });
    actualizador.on('update-downloaded', info => {
      // Lo descargado tiene que ser lo que se verificó
      if (!verificado || !info || info.version !== verificado.version) {
        anotar('error', 'Se descargó una versión distinta de la verificada: no se instala.');
        verificado = null;
        pasarA('error', { progreso: null, error: 'Lo descargado no coincide con la versión verificada: no se instala.' });
        return;
      }
      pasarA('lista', { progreso: 100 });
    });
    actualizador.on('error', falla => {
      anotar('aviso', textoDelError(falla), String(falla && (falla.stack || falla.message) || falla));
      pasarA('error', { progreso: null, error: textoDelError(falla) });
    });
  }

  // Busca una versión nueva (si ya hay una bajando o lista, no hace nada)
  async function buscar() {
    if (!disponible) throw new Error(motivo || 'Esta copia de MixxMatch no busca actualizaciones.');
    if (fase === 'descargando' || fase === 'lista' || fase === 'buscando') return;
    pasarA('buscando');
    try {
      await actualizador.checkForUpdates();
    } catch (falla) {
      // electron-updater también lo avisa con el evento 'error'; si no lo hizo, queda acá
      if (fase === 'buscando') pasarA('error', { error: textoDelError(falla) });
    }
  }

  // Descarga la versión verificada
  async function descargar() {
    if (!disponible || !verificado) throw new Error('No hay ninguna versión verificada para descargar.');
    if (fase === 'descargando' || fase === 'lista') return;
    pasarA('descargando', { progreso: 0 });
    try {
      await actualizador.downloadUpdate();
    } catch (falla) {
      if (fase === 'descargando') pasarA('error', { progreso: null, error: textoDelError(falla) });
    }
  }

  // Cierra la app e instala lo descargado; la app vuelve a abrir sola
  function instalar() {
    if (fase !== 'lista' || !verificado) throw new Error('Todavía no hay una versión descargada para instalar.');
    anotar('info', `Se instala la versión ${verificado.version}.`);
    antesDeInstalar();
    actualizador.quitAndInstall(true, true);
  }

  // Búsqueda automática: al rato de abrir y después cada tanto
  function programarBusqueda(espera) {
    if (temporizador) cancelar(temporizador);
    temporizador = null;
    if (!disponible || !automaticas()) return;
    temporizador = programar(() => {
      temporizador = null;
      buscar().catch(() => {}).finally(() => programarBusqueda(INTERVALO_MS));
    }, espera);
  }

  return {
    estado: () => ({
      disponible,
      motivo: disponible ? null : motivo,
      versionActual,
      canal: canal(),
      automaticas: automaticas(),
      fase,
      version,
      notas,
      progreso,
      error,
      ultimaBusqueda
    }),
    buscar,
    descargar,
    instalar,
    iniciar: () => programarBusqueda(ESPERA_INICIAL_MS),

    // Cambió una preferencia de actualizaciones: con otro canal se vuelve a buscar
    alCambiarPreferencias(rutas) {
      if (!disponible) return;
      configurar();
      if (rutas.includes('actualizaciones.canal') && fase !== 'descargando' && fase !== 'lista') {
        verificado = null;
        pasarA('inactiva', { version: null, notas: null, progreso: null });
        buscar().catch(() => {});
      }
      if (rutas.includes('actualizaciones.automaticas')) programarBusqueda(automaticas() ? 0 : null);
      avisar();
    },

    detener() {
      if (temporizador) cancelar(temporizador);
      temporizador = null;
    }
  };
}

module.exports = { crearActualizaciones, textoDelError, ESPERA_INICIAL_MS, INTERVALO_MS };
