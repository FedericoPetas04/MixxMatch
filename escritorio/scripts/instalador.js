// =========================================================================
// MIXXMATCH ESCRITORIO - INSTALADOR PARA WINDOWS Y FIRMA DE LA VERSIÓN
// Arma con electron-builder el instalador (NSIS, por usuario, sin administrador) y el zip portable,
// y firma los manifiestos de actualización (latest.yml, beta.yml…) con la clave privada.
//  - MIXXMATCH_ACTUALIZACIONES_URL: dirección del servidor de actualizaciones (https, o de la misma
//    PC para probar). Sin ella, la app armada no busca actualizaciones.
//  - MIXXMATCH_CLAVE_PRIVADA: clave para firmar (por defecto ~/.mixxmatch/clave-actualizaciones.pem).
//    Se comprueba que corresponda a la pública que va dentro de la app.
// Opciones: --version <x.y.z[-beta.n]> (versión de esta build), --notas "<texto>" (notas de la
// versión) y --solo-instalador (sin el zip).
// En Linux y WSL, electron-builder necesita Wine solo para sacar el desinstalador del instalador;
// se usa su lector en JavaScript (el mismo que usa en macOS), que hace lo mismo sin Wine.
// Uso: node scripts/instalador.js [opciones]  (npm run dist:win arma antes el frontend y el ayudante)
// =========================================================================

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { CAMPO_FIRMA, firmar, verificar } = require('../firmaActualizaciones');
const { PUBLICA, PRIVADA_POR_DEFECTO } = require('./clavesActualizacion');

const RAIZ = path.join(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');

// Valor de "--nombre valor" en la línea de comandos (null si no está)
function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

// La dirección del servidor tiene que ser https, salvo que sea de la misma PC (pruebas)
function urlDeActualizaciones(valor) {
  if (!valor) return null;
  const url = new URL(valor);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('MIXXMATCH_ACTUALIZACIONES_URL tiene que ser https (o http de la misma PC, para probar).');
  return url.toString().endsWith('/') ? url.toString() : `${url}/`;
}

// Agrega la firma a cada manifiesto de actualización que dejó electron-builder
function firmarManifiestos(clavePrivada, clavePublica) {
  const manifiestos = fs.readdirSync(DIST).filter(n => /^(latest|beta|alpha)\.yml$/.test(n));
  if (manifiestos.length === 0) throw new Error('electron-builder no dejó ningún manifiesto de actualización.');
  for (const nombre of manifiestos) {
    const ruta = path.join(DIST, nombre);
    const texto = fs.readFileSync(ruta, 'utf8');
    const info = yaml.load(texto);
    if (CAMPO_FIRMA in info) throw new Error(`${nombre} ya estaba firmado.`);
    const firma = firmar(info, clavePrivada);
    fs.writeFileSync(ruta, `${texto.trimEnd()}\n${CAMPO_FIRMA}: ${firma}\n`);
    // Se lee de nuevo, como lo va a leer la app, y se verifica con la pública
    const { valida, motivo } = verificar(yaml.load(fs.readFileSync(ruta, 'utf8')), clavePublica);
    if (!valida) throw new Error(`La firma de ${nombre} no se pudo verificar: ${motivo}`);
    console.log(`Firmado: ${nombre} (${info.version})`);
  }
}

async function main() {
  const url = urlDeActualizaciones(process.env.MIXXMATCH_ACTUALIZACIONES_URL);
  const version = argumento('--version');
  const notas = argumento('--notas');
  let clavePrivada = null;
  let clavePublica = null;
  if (url) {
    if (!fs.existsSync(PUBLICA)) throw new Error('Falta la clave pública (recursos/clave-actualizaciones.pub.pem): creala con npm run actualizaciones:claves.');
    const rutaPrivada = process.env.MIXXMATCH_CLAVE_PRIVADA || PRIVADA_POR_DEFECTO;
    if (!fs.existsSync(rutaPrivada)) throw new Error(`Falta la clave privada para firmar (${rutaPrivada}).`);
    clavePrivada = fs.readFileSync(rutaPrivada, 'utf8');
    clavePublica = fs.readFileSync(PUBLICA, 'utf8');
    const prueba = Buffer.from('MixxMatch');
    if (!crypto.verify(null, prueba, clavePublica, crypto.sign(null, prueba, clavePrivada))) throw new Error('La clave privada no corresponde a la pública que va dentro de la app.');
  }

  if (process.platform !== 'win32') require('app-builder-lib/out/util/macosVersion').isMacOsCatalina = () => true;
  const { build, Platform, Arch } = require('electron-builder');
  for (const viejo of fs.existsSync(DIST) ? fs.readdirSync(DIST).filter(n => /\.(yml|exe|blockmap)$/.test(n)) : []) fs.rmSync(path.join(DIST, viejo));

  await build({
    projectDir: RAIZ,
    targets: Platform.WINDOWS.createTarget(process.argv.includes('--solo-instalador') ? ['nsis'] : ['nsis', 'zip'], Arch.x64),
    publish: 'never',
    config: {
      ...(url ? { publish: [{ provider: 'generic', url }] } : {}),
      ...(version ? { extraMetadata: { version } } : {}),
      ...(notas ? { releaseInfo: { releaseNotes: notas } } : {})
    }
  });
  if (url) firmarManifiestos(clavePrivada, clavePublica);
  else console.log('Sin MIXXMATCH_ACTUALIZACIONES_URL: esta build no busca actualizaciones.');
}

main().catch(error => {
  console.error(error.message || error);
  process.exit(1);
});
