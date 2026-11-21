// =========================================================================
// MIXXMATCH ESCRITORIO - ARCHIVOS DE EQ QUE SE ABREN CON LA APP
// Lee un archivo de EQ que pasó el sistema (doble clic en un .mixxeq, "Abrir con" en un .txt):
// solo las extensiones de la lista, solo archivos comunes y con un tope de tamaño, y solo texto.
// Devuelve el texto tal cual: lo interpreta el frontend (mixxeq.ts y el importador de Equalizer
// APO), que lo muestra en una vista previa antes de hacer nada. Sin Electron, para poder testearlo.
// =========================================================================

const fs = require('node:fs/promises');
const path = require('node:path');

// Perfil completo de MixxMatch y texto de Equalizer APO / AutoEQ / squig.link
const EXTENSIONES = Object.freeze(['.mixxeq', '.txt']);
// Un EQ ocupa pocos kB (un GraphicEQ de 127 puntos, unos 2 kB)
const MAXIMO_BYTES = 128 * 1024;
const LARGO_NOMBRE = 100;

// Texto de un archivo: UTF-8 (con o sin BOM), UTF-16 con BOM (como los que guarda el Bloc de notas)
// o, si no es UTF-8 válido, Latin-1 (los .txt viejos de Windows)
function decodificar(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const invertidos = Buffer.from(bytes.subarray(2, 2 + ((bytes.length - 2) & ~1)));
    invertidos.swap16();
    return invertidos.toString('utf16le');
  }
  const texto = bytes.toString('utf8');
  if (texto.includes('�')) return bytes.toString('latin1');
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

/**
 * Lee el archivo de EQ de la ruta. Devuelve { nombre, extension, texto }: el nombre es el del
 * archivo sin la extensión. Lanza un error con el motivo, para mostrar, si no se puede.
 */
async function leerArchivoEq(ruta, { sistema = fs } = {}) {
  const base = path.basename(String(ruta));
  const extension = path.extname(base).toLowerCase();
  if (!EXTENSIONES.includes(extension)) throw new Error('MixxMatch abre perfiles .mixxeq y textos de EQ .txt.');

  let datos;
  try {
    datos = await sistema.stat(ruta);
  } catch {
    throw new Error(`No se encontró el archivo «${base}».`);
  }
  if (!datos.isFile()) throw new Error(`«${base}» no es un archivo.`);
  if (datos.size > MAXIMO_BYTES) throw new Error(`«${base}» es demasiado grande para ser un EQ.`);

  let bytes;
  try {
    bytes = await sistema.readFile(ruta);
  } catch {
    throw new Error(`No se pudo leer «${base}».`);
  }
  const texto = decodificar(bytes);
  if (texto.includes('\u0000')) throw new Error(`«${base}» no es un archivo de texto.`);

  const nombre = path.basename(base, path.extname(base)).trim().slice(0, LARGO_NOMBRE) || 'EQ';
  return { nombre, extension, texto };
}

module.exports = { EXTENSIONES, MAXIMO_BYTES, leerArchivoEq };
