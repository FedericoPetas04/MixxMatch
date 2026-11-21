// =========================================================================
// MIXXMATCH ESCRITORIO - AYUDANTE DE AUDIO SIMULADO (SOLO PARA PRUEBAS)
// Script de Node que se comporta como nativo/MixxMatchAudio.exe: escribe el estado como una línea
// JSON y atiende los mismos pedidos ("<número> <pedido> <datos...>"), con las mismas respuestas y
// los mismos rechazos, pero sobre salidas inventadas y sin tocar el audio de la PC.
// Lo usan los tests de escritorio y los e2e (main.js lo abre con MIXXMATCH_AYUDANTE_PRUEBA, solo
// fuera de la app empaquetada).
// Variables de entorno:
//   MIXXMATCH_SIMULADO_ARCHIVO   JSON con el estado inicial: { predeterminada, cambios, motivoCambios,
//                                salidas: [{ id, nombre, factorForma, apo, formato, volumen, silencio,
//                                formatos, exclusivo }] }. Si el archivo cambia, es como si Windows
//                                hubiera avisado un cambio: el estado se reemplaza y se publica.
//   MIXXMATCH_SIMULADO_REGISTRO  archivo donde se anota cada pedido recibido, una línea por pedido.
// No va en la app empaquetada (electron-builder solo empaqueta los .js de la raíz).
// =========================================================================

const fs = require('node:fs');

const ARCHIVO = process.env.MIXXMATCH_SIMULADO_ARCHIVO || null;
const REGISTRO = process.env.MIXXMATCH_SIMULADO_REGISTRO || null;
const FRECUENCIAS = [44100, 48000, 88200, 96000, 176400, 192000, 352800, 384000];
const BITS = [16, 24, 32];
const INTERVALO_ARCHIVO_MS = 200;

// Estado de ejemplo si no se pasa un archivo
const POR_DEFECTO = {
  predeterminada: '{0.0.0.00000000}.{simulada-1}',
  cambios: true,
  motivoCambios: null,
  salidas: [
    { id: '{0.0.0.00000000}.{simulada-1}', nombre: 'Auriculares simulados', factorForma: 3, apo: true, formato: { hz: 48000, bits: 24, canales: 2, flotante: false }, volumen: 50, silencio: false }
  ]
};

// Lee el estado del archivo (o el de ejemplo)
function leerArchivo() {
  if (!ARCHIVO) return JSON.parse(JSON.stringify(POR_DEFECTO));
  return JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
}

let estado = leerArchivo();
let ultimaLectura = ARCHIVO ? fs.statSync(ARCHIVO).mtimeMs : 0;

// Error de un pedido, con el texto que vería el usuario
class ErrorDePedido extends Error {}

// Escribe una línea JSON en la salida estándar
const escribir = datos => process.stdout.write(`${JSON.stringify(datos)}\n`);

// Publica el estado, sin los datos que solo conoce el simulador (formatos aceptados y exclusivo)
function publicar() {
  escribir({
    tipo: 'estado',
    predeterminada: estado.predeterminada,
    apoInstalado: estado.salidas.some(s => s.apo === true),
    cambios: estado.cambios !== false,
    motivoCambios: estado.cambios === false ? (estado.motivoCambios || 'Simulado: sin cambios') : null,
    salidas: estado.salidas.map(({ formatos, exclusivo, ...salida }) => salida)
  });
}

// La salida del pedido, que tiene que estar en la lista; también revisa la cantidad de datos
function salidaPedida(partes, cantidad) {
  if (partes.length !== cantidad) throw new ErrorDePedido('El pedido no tiene los datos esperados.');
  const salida = estado.salidas.find(s => s.id === partes[2]);
  if (!salida) throw new ErrorDePedido('Esa salida de audio ya no está conectada.');
  return salida;
}

// Número entero dentro de un rango
function numero(texto, minimo, maximo) {
  const valor = /^\d+$/.test(texto) ? Number(texto) : NaN;
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) throw new ErrorDePedido('El pedido trae un número fuera de rango.');
  return valor;
}

// Rechaza si los cambios no están disponibles
function exigirCambios() {
  if (estado.cambios === false) throw new ErrorDePedido(estado.motivoCambios || 'Simulado: sin cambios');
}

// Formatos que acepta una salida (los del archivo, o 16 y 24 bits a 44,1 y 48 kHz)
const formatosDe = salida => salida.formatos || [44100, 48000].flatMap(hz => [16, 24].map(bits => ({ hz, bits })));

// Hace lo que pide el pedido y devuelve sus datos
function resolver(pedido, partes) {
  switch (pedido) {
    case 'estado':
      publicar();
      return null;
    case 'formatos':
      return { formatos: formatosDe(salidaPedida(partes, 3)) };
    case 'exclusivo':
      return { exclusivo: salidaPedida(partes, 3).exclusivo === true };
    case 'volumen': {
      const salida = salidaPedida(partes, 4);
      salida.volumen = numero(partes[3], 0, 100);
      publicar();
      return null;
    }
    case 'silenciar': {
      const salida = salidaPedida(partes, 4);
      salida.silencio = numero(partes[3], 0, 1) === 1;
      publicar();
      return null;
    }
    case 'predeterminar': {
      const salida = salidaPedida(partes, 3);
      exigirCambios();
      estado.predeterminada = salida.id;
      publicar();
      return null;
    }
    case 'formato': {
      const salida = salidaPedida(partes, 5);
      const hz = numero(partes[3], 8000, 768000);
      const bits = numero(partes[4], 16, 32);
      if (!FRECUENCIAS.includes(hz) || !BITS.includes(bits)) throw new ErrorDePedido('Ese formato no está entre los que MixxMatch puede elegir.');
      exigirCambios();
      if (!formatosDe(salida).some(f => f.hz === hz && f.bits === bits)) throw new ErrorDePedido('Esa salida no acepta ese formato.');
      salida.formato = { hz, bits, canales: salida.formato ? salida.formato.canales : 2, flotante: false };
      publicar();
      return null;
    }
    default:
      throw new ErrorDePedido('Pedido desconocido.');
  }
}

// Atiende una línea de la entrada
function atender(linea) {
  if (REGISTRO) fs.appendFileSync(REGISTRO, `${linea}\n`);
  const partes = linea.trim().split(/ +/);
  if (partes.length < 2 || !/^\d+$/.test(partes[0])) {
    publicar();
    return;
  }
  const n = Number(partes[0]);
  try {
    escribir({ tipo: 'respuesta', n, ok: true, datos: resolver(partes[1], partes) });
  } catch (error) {
    escribir({ tipo: 'respuesta', n, ok: false, error: error instanceof ErrorDePedido ? error.message : `Simulado: ${error.message}` });
  }
}

publicar();

// Un cambio en el archivo es un cambio de Windows
if (ARCHIVO) {
  setInterval(() => {
    try {
      const modificado = fs.statSync(ARCHIVO).mtimeMs;
      if (modificado === ultimaLectura) return;
      estado = leerArchivo();
      ultimaLectura = modificado;
      publicar();
    } catch {
      // Archivo a medio escribir: se vuelve a intentar en la próxima vuelta
    }
  }, INTERVALO_ARCHIVO_MS);
}

let pendiente = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', trozo => {
  pendiente += trozo;
  let fin;
  while ((fin = pendiente.indexOf('\n')) >= 0) {
    const linea = pendiente.slice(0, fin).trim();
    pendiente = pendiente.slice(fin + 1);
    if (linea) atender(linea);
  }
});
process.stdin.on('end', () => process.exit(0));
