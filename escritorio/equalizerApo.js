// =========================================================================
// MIXXMATCH ESCRITORIO - EQ A TODO EL SISTEMA CON EQUALIZER APO (WINDOWS)
// Equalizer APO lee config.txt de su carpeta "config" y aplica los cambios al
// instante a todo el audio de Windows. MixxMatch escribe su EQ en MixxMatch.txt
// y agrega una sola vez "Include: MixxMatch.txt" al final de config.txt, así no
// pisa la configuración que el usuario ya tenga. Qué perfil escribir lo decide eqSistema.js.
// Única excepción: Equalizer APO se instala con un ejemplo activo (baja 6 dB y realza los
// graves) que se sumaría a cada perfil. Si config.txt tiene solo ese ejemplo, al escribir el EQ
// se comentan sus líneas y queda una copia de la configuración anterior. Cualquier otra
// instrucción activa no se toca: el estado la informa para avisar que se suma al perfil.
// =========================================================================

const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ARCHIVO_EQ = 'MixxMatch.txt';
const LINEA_INCLUDE = `Include: ${ARCHIVO_EQ}`;
const LARGO_MAXIMO = 64 * 1024;

// El config.txt con el que se instala Equalizer APO: preamp de -6 dB, el realce de graves de
// example.txt y un GraphicEQ plano
const CONFIG_DE_FABRICA = [
  'Preamp: -6 dB',
  'Include: example.txt',
  'GraphicEQ: 25 0; 40 0; 63 0; 100 0; 160 0; 250 0; 400 0; 630 0; 1000 0; 1600 0; 2500 0; 4000 0; 6300 0; 10000 0; 16000 0'
];
// Cómo empieza cada línea del ejemplo que comenta MixxMatch, y la copia de config.txt de antes
const MARCA_DESACTIVADA = '# Desactivado por MixxMatch (ejemplo de Equalizer APO): ';
const COPIA_ORIGINAL = 'config.antes-de-MixxMatch.txt';
// Cuántas instrucciones ajenas se informan y cuánto de cada una (el estado viaja a la ventana)
const MAXIMO_OTRAS = 20;
const LARGO_OTRA = 200;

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

// Una línea de config.txt lista para comparar: sin espacios de más ni mayúsculas
function normalizarLinea(linea) {
  return linea.trim().replace(/\s*;\s*/g, '; ').replace(/\s+/g, ' ').toLowerCase();
}

// Instrucciones activas de config.txt que no son de MixxMatch (sin comentarios ni líneas vacías)
function lineasAjenas(config) {
  const include = normalizarLinea(LINEA_INCLUDE);
  return config.split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l !== '' && !l.startsWith('#') && normalizarLinea(l) !== include);
}

// true si, además de MixxMatch, config.txt tiene exactamente el ejemplo con el que se instala Equalizer APO
function esConfigDeFabrica(config) {
  const ajenas = lineasAjenas(config).map(normalizarLinea);
  const fabrica = CONFIG_DE_FABRICA.map(normalizarLinea);
  return ajenas.length === fabrica.length && ajenas.every((l, i) => l === fabrica[i]);
}

// config.txt con las líneas del ejemplo de fábrica comentadas (el resto queda igual)
function sinEjemplo(config) {
  const fabrica = new Set(CONFIG_DE_FABRICA.map(normalizarLinea));
  return config.split(/\r?\n/)
    .map(l => (!l.trim().startsWith('#') && fabrica.has(normalizarLinea(l)) ? `${MARCA_DESACTIVADA}${l.trim()}` : l))
    .join('\r\n');
}

// true si MixxMatch ya comentó el ejemplo de fábrica en config.txt
function ejemploDesactivado(config) {
  const marca = MARCA_DESACTIVADA.trim().toLowerCase();
  return config.split(/\r?\n/).some(l => l.trim().toLowerCase().startsWith(marca));
}

// Fecha y hora del comentario de MixxMatch.txt, siempre con la hora de 0 a 23 (el formato de
// es-AR por defecto puede salir en 12 horas sin "a. m." ni "p. m.")
function fechaAplicado(fecha = new Date()) {
  return fecha.toLocaleString('es-AR', { hourCycle: 'h23' });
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

/**
 * Si Equalizer APO está instalado, dónde, y si hay un EQ de MixxMatch sonando. Además:
 *  ejemploDeFabrica:   config.txt tiene el ejemplo de fábrica activo (se desactiva al escribir el EQ)
 *  ejemploDesactivado: MixxMatch ya lo comentó; copiaOriginal es la copia de antes (si existe)
 *  otrasLineas:        otras instrucciones activas, que se suman al EQ de MixxMatch
 */
async function estado() {
  const carpeta = await carpetaConfig();
  if (!carpeta) return { disponible: false, motivo: 'Equalizer APO solo existe en Windows.' };
  if (!(await existe(carpeta))) {
    return { disponible: false, ruta: carpeta, motivo: 'No encontramos Equalizer APO. Instalalo desde equalizerapo.com y elegí tu salida de audio en su Configurator.' };
  }
  const config = await fs.readFile(path.join(carpeta, 'config.txt'), 'utf8').catch(() => '');
  const eq = await fs.readFile(path.join(carpeta, ARCHIVO_EQ), 'utf8').catch(() => '');
  const deFabrica = esConfigDeFabrica(config);
  const desactivado = ejemploDesactivado(config);
  return {
    disponible: true,
    ruta: carpeta,
    incluido: conInclude(config) === config,
    activo: /^(Filter|GraphicEQ)/im.test(eq),
    ejemploDeFabrica: deFabrica,
    ejemploDesactivado: desactivado,
    copiaOriginal: desactivado && (await existe(path.join(carpeta, COPIA_ORIGINAL))) ? COPIA_ORIGINAL : null,
    otrasLineas: deFabrica ? [] : lineasAjenas(config).slice(0, MAXIMO_OTRAS).map(l => l.slice(0, LARGO_OTRA))
  };
}

// Nombre del perfil apto para un comentario de una línea
function nombreSeguro(nombre) {
  return String(nombre).replace(/[\r\n]+/g, ' ').slice(0, 120);
}

// Escribe MixxMatch.txt y se asegura de que config.txt lo incluya. Si config.txt tiene solo el
// ejemplo de fábrica, lo comenta y guarda antes una copia (si ya hay una, no la pisa).
async function escribirEq(contenido) {
  const info = await estado();
  if (!info.disponible) throw new Error(info.motivo);
  try {
    await escribirSeguro(path.join(info.ruta, ARCHIVO_EQ), contenido);
    const rutaConfig = path.join(info.ruta, 'config.txt');
    const config = await fs.readFile(rutaConfig, 'utf8').catch(() => '');
    let nuevo = conInclude(config);
    if (esConfigDeFabrica(config)) {
      const rutaCopia = path.join(info.ruta, COPIA_ORIGINAL);
      if (!(await existe(rutaCopia))) await escribirSeguro(rutaCopia, config);
      nuevo = conInclude(sinEjemplo(config));
    }
    if (nuevo !== config) await escribirSeguro(rutaConfig, nuevo);
  } catch (error) {
    throw errorLegible(error);
  }
}

// Hace sonar el EQ en todo el sistema
async function aplicar(texto, nombre = 'EQ de MixxMatch') {
  const eq = validarTextoApo(texto);
  await escribirEq(`# MixxMatch: ${nombreSeguro(nombre)}\r\n# Aplicado el ${fechaAplicado()}\r\n${eq}\r\n`);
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

module.exports = {
  validarTextoApo, conInclude, esConfigDeFabrica, sinEjemplo, lineasAjenas, fechaAplicado,
  estado, aplicar, comparar, quitar, rutaConfigurador,
  ARCHIVO_EQ, LINEA_INCLUDE, CONFIG_DE_FABRICA, MARCA_DESACTIVADA, COPIA_ORIGINAL
};
