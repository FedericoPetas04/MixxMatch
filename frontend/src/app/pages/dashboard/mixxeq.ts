// =========================================================================
// MIXXMATCH FRONTEND - ARCHIVOS DE EQ (.mixxeq Y .txt)
// El perfil propio de MixxMatch (.mixxeq) es un JSON con el nombre, el auricular, las bandas y el
// preamp. Se descarga desde la exportación de Ecualizar y se abre arrastrándolo a la ventana (web y
// app) o con doble clic (app). También se leen los .txt de Equalizer APO, AutoEQ y squig.link, con
// el importador que ya existe. Lo leído se valida igual que lo que se importa a mano y siempre pasa
// por una vista previa antes de usarse. Sin React, para poder testearlo.
// =========================================================================

import { type PEQBand } from '../../../services/peqService';
import { normalizarTexto, type CatalogItem } from '../../../services/catalogService';
import { bandaValida, calcularPreamp, importarTextoEq, MAX_BANDAS } from './peq';

// Extensiones que se abren y tope de tamaño (el mismo que escritorio/archivos.js)
export const EXTENSIONES_EQ = ['.mixxeq', '.txt'];
export const MAXIMO_BYTES_EQ = 128 * 1024;

const FORMATO = 'mixxeq';
const VERSION = 1;
const LARGO_NOMBRE = 100;
const LARGO_AURICULAR = 200;
const TIPOS: PEQBand['type'][] = ['Peak', 'LowShelf', 'HighShelf'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Auricular al que pertenece un perfil (el ID es el del catálogo, si se sabe)
export interface AuricularDelPerfil {
  id: string | null;
  nombre: string;
}

// Un perfil leído de un archivo, listo para la vista previa
export interface PerfilDeArchivo {
  nombre: string;
  auricular: AuricularDelPerfil | null;
  bandas: PEQBand[];
  // Preamp que traía el archivo (al aplicarlo o exportarlo se vuelve a calcular)
  preampDb: number | null;
  // Filtros que no se pudieron usar (tipo no soportado, fuera de rango o de más)
  descartadas: number;
}

// Texto en una línea, sin espacios de más y acortado ('' si no es texto)
function enUnaLinea(valor: unknown, largo: number): string {
  return typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, largo) : '';
}

// Extensión en minúsculas de un nombre de archivo ('' si no tiene)
export function extensionDe(nombreArchivo: string): string {
  const punto = nombreArchivo.lastIndexOf('.');
  return punto > 0 ? nombreArchivo.slice(punto).toLowerCase() : '';
}

// Nombre de archivo sin caracteres que Windows no acepta (para descargar)
export function nombreDeArchivo(nombre: string, extension: string): string {
  return `${nombre.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || 'mixxmatch'}${extension}`;
}

// Texto del archivo .mixxeq de un perfil
export function armarMixxeq({ nombre, auricular, bandas }: { nombre: string; auricular: AuricularDelPerfil | null; bandas: PEQBand[] }): string {
  return `${JSON.stringify({
    formato: FORMATO,
    version: VERSION,
    app: 'MixxMatch',
    nombre: enUnaLinea(nombre, LARGO_NOMBRE) || 'EQ de MixxMatch',
    auricular: auricular ? { id: auricular.id, nombre: auricular.nombre } : null,
    preampDb: calcularPreamp(bandas),
    bandas: bandas.map(b => ({ tipo: b.type, frecuencia: b.frequency, ganancia: b.gain, q: b.q_factor }))
  }, null, 2)}\n`;
}

/**
 * Lee el texto de un .mixxeq. Lanza un error con el motivo, para mostrar, si no es un perfil de
 * MixxMatch, es de una versión más nueva o no tiene ninguna banda que sirva.
 */
export function leerMixxeq(texto: string, nombreArchivo = ''): PerfilDeArchivo {
  let crudo: Record<string, unknown>;
  try {
    crudo = JSON.parse(texto);
  } catch {
    throw new Error('El archivo .mixxeq está dañado: no se puede leer.');
  }
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo) || crudo.formato !== FORMATO) throw new Error('El archivo no es un perfil de MixxMatch.');
  if (!Number.isInteger(crudo.version) || (crudo.version as number) < 1) throw new Error('El archivo no es un perfil de MixxMatch.');
  if ((crudo.version as number) > VERSION) throw new Error('El perfil es de una versión más nueva de MixxMatch: actualizá la app para abrirlo.');

  const bandas: PEQBand[] = [];
  let descartadas = 0;
  for (const b of Array.isArray(crudo.bandas) ? crudo.bandas : []) {
    const banda = b && typeof b === 'object' ? b as Record<string, unknown> : {};
    const candidata: PEQBand = {
      band: bandas.length + 1,
      type: banda.tipo as PEQBand['type'],
      frequency: Number(banda.frecuencia),
      gain: Number(banda.ganancia),
      q_factor: Number(banda.q)
    };
    const sonNumeros = [banda.frecuencia, banda.ganancia, banda.q].every(v => typeof v === 'number');
    if (!TIPOS.includes(candidata.type) || !sonNumeros || !bandaValida(candidata) || bandas.length >= MAX_BANDAS) {
      descartadas++;
      continue;
    }
    bandas.push({ ...candidata, frequency: Math.round(candidata.frequency * 10) / 10, gain: Math.round(candidata.gain * 100) / 100 });
  }
  if (bandas.length === 0) throw new Error('El perfil no tiene ninguna banda de EQ que se pueda usar.');

  const a = crudo.auricular && typeof crudo.auricular === 'object' ? crudo.auricular as Record<string, unknown> : null;
  const nombreAuricular = a ? enUnaLinea(a.nombre, LARGO_AURICULAR) : '';
  return {
    nombre: enUnaLinea(crudo.nombre, LARGO_NOMBRE) || nombreSinExtension(nombreArchivo) || 'EQ de MixxMatch',
    auricular: nombreAuricular ? { id: typeof a?.id === 'string' && UUID.test(a.id) ? a.id.toLowerCase() : null, nombre: nombreAuricular } : null,
    bandas,
    preampDb: typeof crudo.preampDb === 'number' && Number.isFinite(crudo.preampDb) ? crudo.preampDb : null,
    descartadas
  };
}

// Nombre del archivo sin la extensión ni el sufijo que agregan AutoEQ y MixxMatch (" ParametricEQ")
function nombreSinExtension(nombreArchivo: string): string {
  const extension = extensionDe(nombreArchivo);
  const base = extension ? nombreArchivo.slice(0, -extension.length) : nombreArchivo;
  return enUnaLinea(base.replace(/\s+(ParametricEQ|GraphicEQ)$/i, ''), LARGO_NOMBRE);
}

// Auricular que se propone al guardar el perfil en la cuenta: el del archivo si está en la lista (por
// ID o por nombre); si no, el de la cadena; si no, el primero
export function auricularPropuesto(perfil: PerfilDeArchivo, opciones: CatalogItem[], cadena: string): string {
  const delArchivo = perfil.auricular;
  if (delArchivo) {
    const elegido = (delArchivo.id ? opciones.find(o => o.id === delArchivo.id) : undefined)
      ?? opciones.find(o => normalizarTexto(o.name) === normalizarTexto(delArchivo.nombre));
    if (elegido) return elegido.id;
  }
  return opciones.some(o => o.id === cadena) ? cadena : opciones[0]?.id ?? '';
}

/**
 * Lee un archivo de EQ por su extensión: .mixxeq (perfil de MixxMatch) o .txt (Equalizer APO,
 * AutoEQ, squig.link). Lanza un error con el motivo si no se puede usar.
 */
export function leerArchivoDeEq(nombreArchivo: string, texto: string): PerfilDeArchivo {
  const extension = extensionDe(nombreArchivo);
  if (extension === '.mixxeq') return leerMixxeq(texto, nombreArchivo);
  if (extension !== '.txt') throw new Error('MixxMatch abre perfiles .mixxeq y textos de EQ .txt.');

  const { bandas, preampDb, descartadas } = importarTextoEq(texto);
  if (bandas.length === 0) {
    throw new Error(/^\s*GraphicEQ\s*:/im.test(texto)
      ? 'Es un GraphicEQ: MixxMatch abre EQ paramétricos (líneas «Filter: ON PK …»).'
      : 'No encontramos filtros de EQ en el archivo.');
  }
  return { nombre: nombreSinExtension(nombreArchivo) || 'EQ importado', auricular: null, bandas, preampDb, descartadas };
}
