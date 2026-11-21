// =========================================================================
// MIXXMATCH ESCRITORIO - ACTUALIZADOR SIMULADO (SOLO PRUEBAS)
// Se porta como el autoUpdater de electron-updater (mismas propiedades, métodos y eventos) pero lee
// el manifiesto (latest.yml o beta.yml) y el instalador de una carpeta, así los tests prueban todo
// el camino de las actualizaciones (firma, canal, descarga, instalar) sin servidor ni instalador real.
// "Instalar" anota la versión en instalada.txt y cierra la app. No va en la app empaquetada.
// =========================================================================

const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const semver = require('semver');

/**
 * carpeta:       donde están los manifiestos y los instaladores
 * versionActual: versión de la app
 * alInstalar:    () => cierra la app
 */
function crearActualizadorSimulado({ carpeta, versionActual, alInstalar = () => {} }) {
  const actualizador = new EventEmitter();
  Object.assign(actualizador, { autoDownload: true, autoInstallOnAppQuit: true, allowDowngrade: false, allowPrerelease: false, channel: null });
  let pendiente = null;

  // Falla como electron-updater: avisa con el evento y rechaza la promesa
  function fallar(mensaje) {
    const error = new Error(mensaje);
    actualizador.emit('error', error);
    throw error;
  }

  actualizador.checkForUpdates = async () => {
    actualizador.emit('checking-for-update');
    const nombre = `${actualizador.channel || 'latest'}.yml`;
    let texto;
    try {
      texto = await fs.promises.readFile(path.join(carpeta, nombre), 'utf8');
    } catch {
      return fallar(`HttpError: 404 Cannot find ${nombre}`);
    }
    const info = yaml.load(texto);
    const esNueva = semver.gt(info.version, versionActual) && (actualizador.allowPrerelease || !semver.prerelease(info.version));
    if (!esNueva) {
      actualizador.emit('update-not-available', info);
      return { updateInfo: info };
    }
    pendiente = info;
    actualizador.emit('update-available', info);
    return { updateInfo: info };
  };

  actualizador.downloadUpdate = async () => {
    if (!pendiente) return fallar('Please check update first');
    const archivo = path.join(carpeta, pendiente.files[0].url);
    const bytes = await fs.promises.readFile(archivo);
    if (crypto.createHash('sha512').update(bytes).digest('base64') !== pendiente.files[0].sha512) return fallar('sha512 checksum mismatch');
    actualizador.emit('download-progress', { percent: 40 });
    await new Promise(resolver => setTimeout(resolver, 150));
    actualizador.emit('download-progress', { percent: 100 });
    actualizador.emit('update-downloaded', pendiente);
    return [archivo];
  };

  actualizador.quitAndInstall = () => {
    fs.writeFileSync(path.join(carpeta, 'instalada.txt'), pendiente ? pendiente.version : '');
    alInstalar();
  };

  return actualizador;
}

module.exports = { crearActualizadorSimulado };
