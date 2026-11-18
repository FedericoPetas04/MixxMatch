// =========================================================================
// MIXXMATCH ESCRITORIO - EQ A TODO EL SISTEMA CON EQUALIZER APO (WINDOWS)
// Equalizer APO lee config.txt de su carpeta "config" y aplica los cambios al
// instante a todo el audio de Windows. MixxMatch escribe su EQ en MixxMatch.txt
// y agrega una sola vez "Include: MixxMatch.txt" al final de config.txt, así no
// pisa la configuración que el usuario ya tenga. Qué perfil escribir lo decide eqSistema.js.
// =========================================================================

const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ARCHIVO_EQ = 'MixxMatch.txt';
const LINEA_INCLUDE = `Include: ${ARCHIVO_EQ}`;
const LARGO_MAXIMO = 64 * 1024;

// Solo se aceptan las líneas que genera MixxMatch (paramétrico o GraphicEQ).
// Equalizer APO tiene comandos más potentes (Copy, Eval, Device...) que no hace falta permitir.
const LINEAS_PERMITIDAS = [
  /^$/,
  /^#.*$/,
  /^Preamp:\s*-?\d+(\.\d+)?\s*dB$/i,
  /^Filter( \d+)?:\s*(ON|OFF)\s+(PK|LSC|HSC|LS|HS)\s+Fc\s+\d+(\.\d+)?\s*Hz\s+Gain\s+-?\d+(\.\d+)?\s*dB\s+Q\s+\d+(\.\d+)?$/i,
  /^GraphicEQ:\s*\d+(\.\d+)?\s+-?\d+(\.\d+)?(\s*;\s*\d+(\.\d+)?\s+-?\d+(\.\d+)?)*$/i
];

// Revisa que el texto sea un EQ de MixxMatch y lo devuelve con saltos de línea de Windows
function validarTextoApo(texto) {
  if (typeof texto !== 'string') throw new Error('El EQ tiene que ser texto.');
  if (texto.length > LARGO_MAXIMO) throw new Error('El EQ es demasiado largo.');
  const lineas = texto.replace(/\r\n/g, '\n').split('\n').map(l => l.trim());
  const invalida = lineas.find(l => !LINEAS_PERMITIDAS.some(re => re.test(l)));
  if (invalida !== undefined) throw new Error(`Línea no admitida en el EQ: "${invalida.slice(0, 60)}"`);
  if (!lineas.some(l => /^(Filter|GraphicEQ)/i.test(l))) throw new Error('El EQ no tiene ningún filtro.');
  return lineas.join('\r\n');
}

// Devuelve el contenido de config.txt con el Include de MixxMatch (sin duplicarlo)
function conInclude(configActual) {
  const yaIncluido = configActual
    .split(/\r?\n/)
    .some(l => l.trim().toLowerCase() === LINEA_INCLUDE.toLowerCase());
  if (yaIncluido) return configActual;
  const separador = configActual === '' || configActual.endsWith('\n') ? '' : '\r\n';
  return `${configActual}${separador}# Agregado por MixxMatch: el EQ que aplicás desde la app\r\n${LINEA_INCLUDE}\r\n`;
}

// Lee un valor del registro de Windows (null si no existe)
function leerRegistro(clave, valor) {
  return new Promise(resolve => {
    execFile('reg', ['query', clave, '/v', valor], { windowsHide: true }, (error, salida) => {
      if (error) return resolve(null);
      const linea = salida.split(/\r?\n/).find(l => l.includes(valor) && l.includes('REG_'));
      resolve(linea ? linea.split(/REG_\w+/)[1].trim() : null);
    });
  });
}

// Carpeta "config" de Equalizer APO (variable de entorno para pruebas, registro o ruta por defecto)
async function carpetaConfig() {
  if (process.env.MIXXMATCH_APO_CONFIG) return process.env.MIXXMATCH_APO_CONFIG;
  if (process.platform !== 'win32') return null;
  const desdeRegistro = await leerRegistro('HKLM\\SOFTWARE\\EqualizerAPO', 'ConfigPath');
  return desdeRegistro || path.join(process.env.ProgramFiles || 'C:\\Program Files', 'EqualizerAPO', 'config');
}

// Programa de Equalizer APO con el que se elige en qué salidas de audio se instala (según la
// versión se llama Device Selector o Configurator). null si no está o no es Windows.
async function rutaConfigurador() {
  if (process.platform !== 'win32') return null;
  const config = await carpetaConfig();
  if (!config) return null;
  const carpeta = path.dirname(config);
  for (const nombre of ['DeviceSelector.exe', 'Configurator.exe']) {
    const ruta = path.join(carpeta, nombre);
    if (await existe(ruta)) return ruta;
  }
  return null;
}

// true si la ruta existe
async function existe(ruta) {
  try { await fs.access(ruta); return true; } catch { return false; }
}

// Escribe en un archivo temporal y lo renombra: nunca queda un archivo a medio escribir
async function escribirSeguro(ruta, contenido) {
  const temporal = `${ruta}.mixxmatch-tmp`;
  await fs.writeFile(temporal, contenido, 'utf8');
  await fs.rename(temporal, ruta);
}

// Convierte errores de permisos en un mensaje que el usuario entienda
function errorLegible(error) {
  if (error && (error.code === 'EACCES' || error.code === 'EPERM')) {
    return new Error('Windows no dejó escribir en la carpeta de Equalizer APO. Abrí el Configurator de Equalizer APO una vez o ejecutá MixxMatch como administrador.');
  }
  return error instanceof Error ? error : new Error(String(error));
}

// Si Equalizer APO está instalado, dónde, y si hay un EQ de MixxMatch sonando
async function estado() {
  const carpeta = await carpetaConfig();
  if (!carpeta) return { disponible: false, motivo: 'Equalizer APO solo existe en Windows.' };
  if (!(await existe(carpeta))) {
    return { disponible: false, ruta: carpeta, motivo: 'No encontramos Equalizer APO. Instalalo desde equalizerapo.com y elegí tu salida de audio en su Configurator.' };
  }
  const config = await fs.readFile(path.join(carpeta, 'config.txt'), 'utf8').catch(() => '');
  const eq = await fs.readFile(path.join(carpeta, ARCHIVO_EQ), 'utf8').catch(() => '');
  return {
    disponible: true,
    ruta: carpeta,
    incluido: conInclude(config) === config,
    activo: /^(Filter|GraphicEQ)/im.test(eq)
  };
}

// Nombre del perfil apto para un comentario de una línea
function nombreSeguro(nombre) {
  return String(nombre).replace(/[\r\n]+/g, ' ').slice(0, 120);
}

// Escribe MixxMatch.txt y se asegura de que config.txt lo incluya
async function escribirEq(contenido) {
  const info = await estado();
  if (!info.disponible) throw new Error(info.motivo);
  try {
    await escribirSeguro(path.join(info.ruta, ARCHIVO_EQ), contenido);
    const rutaConfig = path.join(info.ruta, 'config.txt');
    const config = await fs.readFile(rutaConfig, 'utf8').catch(() => '');
    const nuevo = conInclude(config);
    if (nuevo !== config) await escribirSeguro(rutaConfig, nuevo);
  } catch (error) {
    throw errorLegible(error);
  }
}

// Hace sonar el EQ en todo el sistema
async function aplicar(texto, nombre = 'EQ de MixxMatch') {
  const eq = validarTextoApo(texto);
  await escribirEq(`# MixxMatch: ${nombreSeguro(nombre)}\r\n# Aplicado el ${new Date().toLocaleString('es-AR')}\r\n${eq}\r\n`);
}

// Apaga los filtros pero deja el preamp: así se compara con y sin EQ al mismo volumen
async function comparar(texto, nombre = 'EQ de MixxMatch') {
  const preamp = validarTextoApo(texto).split('\r\n').filter(l => /^Preamp:/i.test(l));
  await escribirEq(`# MixxMatch: ${nombreSeguro(nombre)} (apagado para comparar: queda solo el preamp)\r\n${preamp.map(l => `${l}\r\n`).join('')}`);
}

// Deja el Include pero sin filtros: el audio vuelve a sonar sin el EQ de MixxMatch
async function quitar() {
  const info = await estado();
  if (!info.disponible) throw new Error(info.motivo);
  try {
    await escribirSeguro(path.join(info.ruta, ARCHIVO_EQ), '# MixxMatch: EQ desactivado\r\n');
  } catch (error) {
    throw errorLegible(error);
  }
}

module.exports = { validarTextoApo, conInclude, estado, aplicar, comparar, quitar, rutaConfigurador, ARCHIVO_EQ, LINEA_INCLUDE };
