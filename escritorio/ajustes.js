// =========================================================================
// MIXXMATCH ESCRITORIO - AJUSTES GUARDADOS EN LA PC
// Lo que la app recuerda entre sesiones, en ajustes-escritorio.json dentro de la carpeta de datos
// de la app (en Windows, %APPDATA%\MixxMatch). El archivo tiene versión y tres partes:
//  - eq:           los perfiles de EQ guardados, cuál suena, si está encendido y qué perfil va con
//                  cada salida de audio (EQ automático, por el ID de la salida).
//  - preferencias: lo que el usuario elige (ver preferencias.js).
//  - interno:      lo que la app anota para sí: que ya mostró el aviso de la bandeja y el primer
//                  arranque, dónde estaban la ventana y la mini ventana y con qué colores abrir
//                  (ver estadoVentana.js).
// Lo que se lee se valida: lo que no tiene la forma esperada se descarta. Un archivo de la versión
// anterior (sin "version", todo en un solo nivel) se convierte al leerlo y se deja una copia al lado
// (ajustes-escritorio.v1.json); de un archivo dañado o de una versión más nueva también queda copia.
// =========================================================================

const fs = require('node:fs/promises');
const fsSincronico = require('node:fs');
const path = require('node:path');
const { normalizarPreferencias } = require('./preferencias');
const { normalizarVentana, normalizarTema, normalizarMini } = require('./estadoVentana');

const VERSION = 2;
const MAXIMO_PERFILES = 30;
const LARGO_ID = 64;
const LARGO_NOMBRE = 120;
const LARGO_SALIDA = 200;
const LARGO_TEXTO_APO = 64 * 1024;

// El valor si es un texto no vacío de hasta "largo" caracteres; si no, null
function texto(valor, largo) {
  return typeof valor === 'string' && valor.trim() !== '' && valor.length <= largo ? valor : null;
}

// Parte "eq" válida a partir de lo que haya en el archivo (o de cualquier otro valor)
function normalizarEq(crudo) {
  const c = crudo && typeof crudo === 'object' ? crudo : {};

  const perfiles = (Array.isArray(c.perfiles) ? c.perfiles : [])
    .filter(p => p && texto(p.id, LARGO_ID) && texto(p.nombre, LARGO_NOMBRE) && texto(p.textoApo, LARGO_TEXTO_APO))
    .map(p => ({
      id: p.id,
      nombre: p.nombre,
      textoApo: p.textoApo,
      actualizado: typeof p.actualizado === 'string' && !Number.isNaN(Date.parse(p.actualizado)) ? p.actualizado : new Date(0).toISOString()
    }))
    .filter((p, i, todos) => todos.findIndex(q => q.id === p.id) === i)
    .slice(0, MAXIMO_PERFILES);
  const ids = new Set(perfiles.map(p => p.id));

  // Una asignación por salida (por su ID; el nombre es para mostrarla aunque esté desconectada),
  // y solo a perfiles que existen. Las guardadas solo con el nombre ({ salida }) usan el nombre como ID.
  const asignaciones = (Array.isArray(c.asignaciones) ? c.asignaciones : [])
    .filter(a => a && typeof a === 'object' && ids.has(a.perfilId))
    .map(a => {
      const salidaId = texto(a.salidaId, LARGO_SALIDA) || texto(a.salida, LARGO_SALIDA);
      return { salidaId, nombre: texto(a.nombre, LARGO_SALIDA) || texto(a.salida, LARGO_SALIDA) || salidaId, perfilId: a.perfilId };
    })
    .filter(a => a.salidaId)
    .filter((a, i, todas) => todas.findIndex(b => b.salidaId === a.salidaId) === i);

  return {
    perfiles,
    perfilActivo: ids.has(c.perfilActivo) ? c.perfilActivo : null,
    encendido: c.encendido !== false,
    asignaciones
  };
}

// Parte "interno" válida
function normalizarInterno(crudo) {
  const c = crudo && typeof crudo === 'object' ? crudo : {};
  return {
    avisoBandeja: c.avisoBandeja === true,
    ventana: normalizarVentana(c.ventana),
    tema: normalizarTema(c.tema),
    mini: normalizarMini(c.mini),
    primerArranqueHecho: c.primerArranqueHecho === true
  };
}

// Lleva a la forma actual lo leído de un archivo de la versión anterior (todo en un solo nivel)
function migrarDesdeV1(c) {
  return {
    eq: { perfiles: c.perfiles, perfilActivo: c.perfilActivo, encendido: c.encendido, asignaciones: c.asignaciones },
    preferencias: {
      ...(typeof c.eqAutomatico === 'boolean' ? { audio: { eqAutomatico: c.eqAutomatico } } : {}),
      ...('atajo' in c ? { atajos: { alternarEq: c.atajo } } : {})
    },
    interno: { avisoBandeja: c.avisoBandeja }
  };
}

// Documento completo y válido a partir de lo leído del archivo (de cualquier versión) o de cualquier valor
function normalizarDocumento(crudo) {
  const c = crudo && typeof crudo === 'object' && !Array.isArray(crudo) ? crudo : {};
  const actual = c.version === undefined ? migrarDesdeV1(c) : c;
  return {
    version: VERSION,
    eq: normalizarEq(actual.eq),
    preferencias: normalizarPreferencias(actual.preferencias),
    interno: normalizarInterno(actual.interno)
  };
}

// Deja una copia del archivo al lado, con el sufijo indicado (ajustes-escritorio.<sufijo>.json)
async function copiar(ruta, sufijo, pisar) {
  const copia = ruta.replace(/\.json$/i, '') + `.${sufijo}.json`;
  try {
    await fs.copyFile(ruta, copia, pisar ? 0 : fs.constants.COPYFILE_EXCL);
  } catch {
    // Sin copia (por ejemplo, la de la versión anterior ya existe): los ajustes se leen igual
  }
}

/**
 * Lee el archivo de ajustes. Devuelve { documento, origen }:
 *  'nuevo'    no había archivo (valores iniciales)
 *  'actual'   archivo de esta versión
 *  'migrado'  archivo de la versión anterior, convertido (queda la copia .v1.json)
 *  'posterior' archivo de una versión más nueva de la app (queda la copia .v<N>.json)
 *  'invalido' archivo dañado: valores iniciales (queda la copia .invalido.json)
 */
async function leerDocumento(ruta) {
  let contenido;
  try {
    contenido = await fs.readFile(ruta, 'utf8');
  } catch {
    return { documento: normalizarDocumento(null), origen: 'nuevo' };
  }

  let crudo;
  try {
    crudo = JSON.parse(contenido);
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) throw new Error('No es un objeto');
  } catch {
    await copiar(ruta, 'invalido', true);
    return { documento: normalizarDocumento(null), origen: 'invalido' };
  }

  if (crudo.version === undefined) {
    await copiar(ruta, 'v1', false);
    return { documento: normalizarDocumento(crudo), origen: 'migrado' };
  }
  if (Number.isInteger(crudo.version) && crudo.version > VERSION) {
    await copiar(ruta, `v${crudo.version}`, true);
    return { documento: normalizarDocumento(crudo), origen: 'posterior' };
  }
  return { documento: normalizarDocumento(crudo), origen: 'actual' };
}

// Una preferencia leída antes de que arranque Electron (la aceleración por hardware se decide antes de
// abrir cualquier ventana, y el almacén se arma después). Sin archivo o con uno dañado, el valor inicial.
function preferenciaAlArrancar(ruta, seccion, clave) {
  let crudo = null;
  try {
    crudo = JSON.parse(fsSincronico.readFileSync(ruta, 'utf8'));
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) crudo = null;
  } catch {
    crudo = null;
  }
  return normalizarDocumento(crudo).preferencias[seccion][clave];
}

// Guarda el documento en un archivo temporal y lo renombra: nunca queda a medio escribir
async function guardarDocumento(ruta, documento) {
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  const temporal = `${ruta}.tmp`;
  await fs.writeFile(temporal, JSON.stringify(normalizarDocumento(documento), null, 2), 'utf8');
  await fs.rename(temporal, ruta);
}

/**
 * Almacén de los ajustes en memoria con un solo escritor: el EQ del sistema, las preferencias y lo
 * interno guardan cada uno su parte y el archivo se escribe entero, de a una escritura por vez.
 *  ruta:      archivo de ajustes
 *  documento: lo leído con leerDocumento
 */
function crearAlmacen({ ruta, documento: inicial }) {
  let documento = normalizarDocumento(inicial);
  let cola = Promise.resolve();

  return {
    // Copia de una parte: 'eq', 'preferencias' o 'interno'
    leer: parte => structuredClone(documento[parte]),

    // Reemplaza una parte y guarda el archivo; la promesa falla si no se pudo escribir
    guardar(parte, valor) {
      documento = normalizarDocumento({ ...documento, [parte]: valor });
      const instantanea = documento;
      const escritura = cola.then(() => guardarDocumento(ruta, instantanea));
      cola = escritura.catch(() => {});
      return escritura;
    }
  };
}

module.exports = {
  VERSION,
  MAXIMO_PERFILES,
  LARGO_NOMBRE,
  LARGO_SALIDA,
  normalizarEq,
  normalizarInterno,
  normalizarDocumento,
  leerDocumento,
  preferenciaAlArrancar,
  guardarDocumento,
  crearAlmacen
};
