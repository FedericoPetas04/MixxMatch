// =========================================================================
// MIXXMATCH ESCRITORIO - SALIDA DE AUDIO ACTUAL
// Traduce a un mismo formato las dos formas de saber por dónde suena el sistema:
//  - El ayudante nativo de Windows (nativo/MixxMatchAudio.exe): una línea JSON con la salida
//    predeterminada y las activas, con su ID fijo, su tipo, si tienen Equalizer APO, su formato,
//    su volumen y si están silenciadas. También contesta pedidos (líneas "respuesta").
//  - Respaldo: la lista de enumerateDevices() que manda preload.js. Chromium agrega dos entradas
//    virtuales, "default" y "communications", cuyo nombre es "<Predeterminado> - <nombre real>"
//    (prefijo traducido al idioma del sistema); acá no hay ID fijo, así que el ID es el nombre.
// Cada salida queda como { id, nombre, tipo, apo, formato, volumen, silencio } (en null lo que
// no se sabe; con la detección por Chromium solo se saben el nombre y el ID).
// =========================================================================

const VIRTUALES = new Set(['default', 'communications']);
// Tipo de salida según el "form factor" que informa Windows (4 es micrófono y 10, desconocido)
const TIPOS = { 0: 'red', 1: 'parlantes', 2: 'linea', 3: 'auriculares', 5: 'auricularConMicrofono', 6: 'telefono', 7: 'digital', 8: 'digital', 9: 'hdmi' };
const MAXIMO_DISPOSITIVOS = 64;
const LARGO_NOMBRE = 200;
const LARGO_ID = 200;
const LARGO_MENSAJE = 300;

// Entero dentro del rango, o null
const enteroEntre = (valor, min, max) => (Number.isInteger(valor) && valor >= min && valor <= max ? valor : null);

// Formato de una salida { hz, bits, canales, flotante }, o null si no tiene la forma esperada
function limpiarFormato(formato) {
  if (!formato || typeof formato !== 'object') return null;
  const hz = enteroEntre(formato.hz, 8000, 768000);
  const bits = enteroEntre(formato.bits, 8, 64);
  const canales = enteroEntre(formato.canales, 1, 32);
  if (hz === null || bits === null || canales === null) return null;
  return { hz, bits, canales, flotante: formato.flotante === true };
}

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
  const salida = nombre => ({ id: nombre, nombre, tipo: null, apo: null, formato: null, volumen: null, silencio: null });
  const actual = salidaPredeterminada(dispositivos);
  return { actual: actual ? salida(actual) : null, conectadas: nombresDeSalidas(dispositivos).map(salida) };
}

// Texto corto de un mensaje del ayudante
const mensajeCorto = (valor, porDefecto) => String(valor || porDefecto).slice(0, LARGO_MENSAJE);

/**
 * Interpreta una línea del ayudante de Windows. Devuelve null si la línea no tiene ninguna de estas formas:
 *  { tipo: 'estado', actual, conectadas, cambios, motivoCambios }: las salidas; "cambios" dice si
 *     se puede cambiar la salida predeterminada y el formato (null si el ayudante no lo informa)
 *  { tipo: 'respuesta', n, ok, datos, error }: la respuesta a un pedido
 *  { tipo: 'error', mensaje }
 */
function leerLineaAyudante(linea) {
  let datos;
  try {
    datos = JSON.parse(linea);
  } catch {
    return null;
  }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return null;
  if (datos.tipo === 'error') {
    return { tipo: 'error', mensaje: mensajeCorto(datos.mensaje, 'Error del audio de Windows') };
  }
  if (datos.tipo === 'respuesta') {
    if (!Number.isInteger(datos.n) || datos.n < 0 || typeof datos.ok !== 'boolean') return null;
    return datos.ok
      ? { tipo: 'respuesta', n: datos.n, ok: true, datos: datos.datos === undefined ? null : datos.datos, error: null }
      : { tipo: 'respuesta', n: datos.n, ok: false, datos: null, error: mensajeCorto(datos.error, 'El audio de Windows no pudo completar el pedido.') };
  }
  if (datos.tipo !== 'estado' || !Array.isArray(datos.salidas)) return null;

  const conectadas = datos.salidas
    .slice(0, MAXIMO_DISPOSITIVOS)
    .filter(s => s && typeof s.id === 'string' && s.id !== '' && s.id.length <= LARGO_ID)
    .map(s => ({
      id: s.id,
      nombre: (typeof s.nombre === 'string' ? s.nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_NOMBRE) : '') || 'Salida sin nombre',
      tipo: TIPOS[s.factorForma] || null,
      apo: typeof s.apo === 'boolean' ? s.apo : null,
      formato: limpiarFormato(s.formato),
      volumen: enteroEntre(s.volumen, 0, 100),
      silencio: typeof s.silencio === 'boolean' ? s.silencio : null
    }))
    .filter((s, i, todas) => todas.findIndex(o => o.id === s.id) === i);
  const actual = conectadas.find(s => s.id === datos.predeterminada) || null;
  return {
    tipo: 'estado',
    actual,
    conectadas,
    cambios: typeof datos.cambios === 'boolean' ? datos.cambios : null,
    motivoCambios: typeof datos.motivoCambios === 'string' ? mensajeCorto(datos.motivoCambios) : null
  };
}

module.exports = { limpiarDispositivos, nombresDeSalidas, salidaPredeterminada, desdeChromium, leerLineaAyudante, limpiarFormato };
