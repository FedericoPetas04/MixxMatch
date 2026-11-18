// =========================================================================
// MIXXMATCH ESCRITORIO - SALIDA DE AUDIO ACTUAL
// Traduce a un mismo formato las dos formas de saber por dónde suena el sistema:
//  - El ayudante nativo de Windows (nativo/MixxMatchAudio.exe): una línea JSON con la salida
//    predeterminada y las activas, con su ID fijo, su tipo y si tienen Equalizer APO.
//  - Respaldo: la lista de enumerateDevices() que manda preload.js. Chromium agrega dos entradas
//    virtuales, "default" y "communications", cuyo nombre es "<Predeterminado> - <nombre real>"
//    (prefijo traducido al idioma del sistema); acá no hay ID fijo, así que el ID es el nombre.
// Cada salida queda como { id, nombre, tipo, apo } (tipo y apo en null cuando no se saben).
// =========================================================================

const VIRTUALES = new Set(['default', 'communications']);
// Tipo de salida según el "form factor" que informa Windows (4 es micrófono y 10, desconocido)
const TIPOS = { 0: 'red', 1: 'parlantes', 2: 'linea', 3: 'auriculares', 5: 'auricularConMicrofono', 6: 'telefono', 7: 'digital', 8: 'digital', 9: 'hdmi' };
const MAXIMO_DISPOSITIVOS = 64;
const LARGO_NOMBRE = 200;
const LARGO_ID = 200;

// Deja solo dispositivos con la forma esperada (la lista llega del renderer)
function limpiarDispositivos(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .slice(0, MAXIMO_DISPOSITIVOS)
    .filter(d => d && typeof d.id === 'string' && typeof d.nombre === 'string')
    .map(d => ({
      id: d.id.slice(0, LARGO_ID),
      nombre: d.nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_NOMBRE),
      grupo: typeof d.grupo === 'string' ? d.grupo.slice(0, LARGO_ID) : ''
    }));
}

// Salidas reales con nombre (sin las entradas virtuales)
function reales(dispositivos) {
  return dispositivos.filter(d => !VIRTUALES.has(d.id) && d.nombre);
}

// Nombres de las salidas conectadas, sin repetir
function nombresDeSalidas(dispositivos) {
  return [...new Set(reales(dispositivos).map(d => d.nombre))];
}

// Nombre de la salida predeterminada, o null si no se puede saber (por ejemplo, si no hay nombres)
function salidaPredeterminada(dispositivos) {
  const conectadas = reales(dispositivos);
  const predeterminada = dispositivos.find(d => d.id === 'default');
  if (!predeterminada || !predeterminada.nombre) {
    return conectadas.length === 1 ? conectadas[0].nombre : null;
  }

  // "Predeterminado - Auriculares (USB DAC)": la salida real cuyo nombre completa ese texto.
  // Si hay varias, gana la del mismo grupo (mismo equipo físico) y después el nombre más largo.
  const nombre = predeterminada.nombre;
  const candidatas = conectadas
    .filter(d => nombre.endsWith(d.nombre) && (nombre.length === d.nombre.length || nombre[nombre.length - d.nombre.length - 1] === ' '))
    .sort((a, b) =>
      Number(b.grupo === predeterminada.grupo) - Number(a.grupo === predeterminada.grupo) ||
      b.nombre.length - a.nombre.length);
  if (candidatas.length) return candidatas[0].nombre;

  // Sin coincidencias: se saca el prefijo "Predeterminado - "
  const separador = nombre.indexOf(' - ');
  return separador >= 0 ? nombre.slice(separador + 3).trim() || null : nombre;
}

// Salida actual y conectadas a partir de la lista de Chromium (respaldo, sin ID fijo)
function desdeChromium(dispositivos) {
  const salida = nombre => ({ id: nombre, nombre, tipo: null, apo: null });
  const actual = salidaPredeterminada(dispositivos);
  return { actual: actual ? salida(actual) : null, conectadas: nombresDeSalidas(dispositivos).map(salida) };
}

// Interpreta una línea del ayudante de Windows: { tipo: 'estado', actual, conectadas },
// { tipo: 'error', mensaje } o null si la línea no tiene esa forma
function leerLineaAyudante(linea) {
  let datos;
  try {
    datos = JSON.parse(linea);
  } catch {
    return null;
  }
  if (!datos || typeof datos !== 'object') return null;
  if (datos.tipo === 'error') {
    return { tipo: 'error', mensaje: String(datos.mensaje || 'Error del audio de Windows').slice(0, 300) };
  }
  if (datos.tipo !== 'estado' || !Array.isArray(datos.salidas)) return null;

  const conectadas = datos.salidas
    .slice(0, MAXIMO_DISPOSITIVOS)
    .filter(s => s && typeof s.id === 'string' && s.id !== '' && s.id.length <= LARGO_ID)
    .map(s => ({
      id: s.id,
      nombre: (typeof s.nombre === 'string' ? s.nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_NOMBRE) : '') || 'Salida sin nombre',
      tipo: TIPOS[s.factorForma] || null,
      apo: typeof s.apo === 'boolean' ? s.apo : null
    }))
    .filter((s, i, todas) => todas.findIndex(o => o.id === s.id) === i);
  const actual = conectadas.find(s => s.id === datos.predeterminada) || null;
  return { tipo: 'estado', actual, conectadas };
}

module.exports = { limpiarDispositivos, nombresDeSalidas, salidaPredeterminada, desdeChromium, leerLineaAyudante };
