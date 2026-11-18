// =========================================================================
// MIXXMATCH ESCRITORIO - PRUEBA DEL AYUDANTE DE AUDIO DE WINDOWS
// Corre nativo/bin/MixxMatchAudio.exe una vez (--una-vez) y muestra lo que detecta: salida
// predeterminada, salidas activas, su tipo y si tienen Equalizer APO. Solo lee; no cambia nada.
// Sirve para diagnosticar una PC y lo usa la integración continua. Correr con: npm run nativo:probar
// =========================================================================

const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { leerLineaAyudante } = require('../salidaDeAudio');

const EJECUTABLE = path.join(__dirname, 'bin', 'MixxMatchAudio.exe');

// Corre el ayudante y devuelve su primera línea (también si terminó con error)
function primeraLinea() {
  try {
    return execFileSync(EJECUTABLE, ['--una-vez'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  } catch (error) {
    if (typeof error.stdout === 'string' && error.stdout.trim()) return error.stdout;
    throw error;
  }
}

const linea = primeraLinea().split(/\r?\n/)[0].trim();
const mensaje = leerLineaAyudante(linea);
if (!mensaje) {
  console.error(`Respuesta inesperada del ayudante: ${linea.slice(0, 300)}`);
  process.exit(1);
}
if (mensaje.tipo === 'error') {
  // Sin servicio de audio (por ejemplo, en un servidor) el ayudante avisa y termina: no es un fallo del protocolo
  console.warn(`El ayudante contestó con un error: ${mensaje.mensaje}`);
  process.exit(0);
}

console.log(`Salida predeterminada: ${mensaje.actual ? mensaje.actual.nombre : '(ninguna)'}`);
console.log(`Salidas activas: ${mensaje.conectadas.length}`);
for (const salida of mensaje.conectadas) {
  const apo = salida.apo === null ? '¿?' : salida.apo ? 'sí' : 'no';
  console.log(`  - ${salida.nombre} | tipo: ${salida.tipo || 'desconocido'} | Equalizer APO: ${apo}`);
}
