// =========================================================================
// MIXXMATCH ESCRITORIO - PRUEBA DEL AYUDANTE DE AUDIO DE WINDOWS
// Corre nativo/bin/MixxMatchAudio.exe y muestra lo que detecta: si existe la función de Windows para
// cambiar la salida predeterminada y el formato (--capacidades) y, una vez (--una-vez), la salida
// predeterminada y las activas con su tipo, Equalizer APO, formato y volumen. Solo lee; no cambia
// nada. Sirve para diagnosticar una PC y lo usa la integración continua.
// Con --estricto termina con error si esa función de Windows no existe (así la CI avisa si una
// versión de Windows la quita). Correr con: npm run nativo:probar [-- --estricto]
// =========================================================================

const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { leerLineaAyudante } = require('../salidaDeAudio');

const EJECUTABLE = path.join(__dirname, 'bin', 'MixxMatchAudio.exe');
const ESTRICTO = process.argv.includes('--estricto');

// Corre el ayudante con un argumento y devuelve su primera línea (también si terminó con error)
function primeraLinea(argumento) {
  let salida;
  try {
    salida = execFileSync(EJECUTABLE, [argumento], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  } catch (error) {
    if (typeof error.stdout !== 'string' || !error.stdout.trim()) throw error;
    salida = error.stdout;
  }
  return salida.split(/\r?\n/)[0].trim();
}

// Texto de un formato: "24 bits · 48 kHz · 2 canales"
const textoFormato = f => (f ? `${f.bits} bits${f.flotante ? ' (coma flotante)' : ''} · ${f.hz / 1000} kHz · ${f.canales} canales` : 'desconocido');

// 1. La función no documentada para cambiar la salida y el formato (no necesita el servicio de audio)
let capacidades;
try {
  capacidades = JSON.parse(primeraLinea('--capacidades'));
} catch {
  capacidades = null;
}
if (!capacidades || capacidades.tipo !== 'capacidades' || typeof capacidades.cambios !== 'boolean') {
  console.error('Respuesta inesperada del ayudante al pedir sus capacidades.');
  process.exit(1);
}
console.log(`Cambiar la salida predeterminada y el formato: ${capacidades.cambios ? 'disponible' : `no disponible (${capacidades.motivo})`}`);
if (ESTRICTO && !capacidades.cambios) process.exit(1);

// 2. Las salidas
const linea = primeraLinea('--una-vez');
const mensaje = leerLineaAyudante(linea);
if (!mensaje) {
  console.error(`Respuesta inesperada del ayudante: ${linea.slice(0, 300)}`);
  process.exit(1);
}
if (mensaje.tipo !== 'estado') {
  // Sin servicio de audio (por ejemplo, en un servidor) el ayudante avisa y termina: no es un fallo del protocolo
  console.warn(`El ayudante contestó con un error: ${mensaje.mensaje || mensaje.error}`);
  process.exit(0);
}

console.log(`Salida predeterminada: ${mensaje.actual ? mensaje.actual.nombre : '(ninguna)'}`);
console.log(`Salidas activas: ${mensaje.conectadas.length}`);
for (const salida of mensaje.conectadas) {
  const apo = salida.apo === null ? '¿?' : salida.apo ? 'sí' : 'no';
  const volumen = salida.volumen === null ? '¿?' : `${salida.volumen} %${salida.silencio ? ' (silenciada)' : ''}`;
  console.log(`  - ${salida.nombre} | tipo: ${salida.tipo || 'desconocido'} | Equalizer APO: ${apo} | formato: ${textoFormato(salida.formato)} | volumen: ${volumen}`);
}
