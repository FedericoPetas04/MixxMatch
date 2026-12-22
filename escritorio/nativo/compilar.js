// =========================================================================
// MIXXMATCH ESCRITORIO - COMPILA EL AYUDANTE DE AUDIO DE WINDOWS
// Compila nativo/MixxMatchAudio.cs con el compilador de C# de .NET Framework 4 que trae Windows,
// así no hace falta instalar nada. En Windows lo usa directo; en WSL, a través de /mnt/c.
// Resultado: nativo/bin/MixxMatchAudio.exe (x64). Correr con: npm run nativo
// =========================================================================

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FUENTE = path.join(__dirname, 'MixxMatchAudio.cs');
const CARPETA_SALIDA = path.join(__dirname, 'bin');
const EJECUTABLE = 'MixxMatchAudio.exe';
const CSC_RELATIVO = ['Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'];

// Ruta del compilador (null si no hay Windows a mano)
function compilador() {
  if (process.platform === 'win32') {
    return path.join(process.env.WINDIR || 'C:\\Windows', ...CSC_RELATIVO);
  }
  const desdeWsl = path.posix.join('/mnt/c/Windows', ...CSC_RELATIVO);
  return fs.existsSync(desdeWsl) ? desdeWsl : null;
}

// Ruta que entiende un programa de Windows (en WSL se traduce con wslpath)
function rutaParaWindows(ruta) {
  if (process.platform === 'win32') return ruta;
  return execFileSync('wslpath', ['-w', ruta], { encoding: 'utf8' }).trim();
}

const csc = compilador();
if (!csc || !fs.existsSync(csc)) {
  console.error('No se encontró el compilador de C# de .NET Framework 4: el ayudante de audio solo se puede compilar en Windows o en WSL.');
  process.exit(1);
}

fs.mkdirSync(CARPETA_SALIDA, { recursive: true });
const salida = `${rutaParaWindows(CARPETA_SALIDA)}\\${EJECUTABLE}`;
execFileSync(csc, ['/nologo', '/target:exe', '/platform:x64', '/optimize+', `/out:${salida}`, rutaParaWindows(FUENTE)], { stdio: 'inherit' });
// Desde WSL, el archivo que crea Windows queda sin permiso de ejecución y nativo:probar no lo podría correr
if (process.platform !== 'win32') fs.chmodSync(path.join(CARPETA_SALIDA, EJECUTABLE), 0o755);
console.log(`Ayudante de audio compilado: ${path.join(CARPETA_SALIDA, EJECUTABLE)}`);
