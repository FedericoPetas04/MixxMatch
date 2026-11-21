// =========================================================================
// MIXXMATCH ESCRITORIO - CLAVES PARA FIRMAR LAS ACTUALIZACIONES
// Crea el par de claves Ed25519 con el que se firman las versiones publicadas (ver
// firmaActualizaciones.js):
//  - La privada va FUERA del repositorio (por defecto ~/.mixxmatch/clave-actualizaciones.pem, solo
//    legible por el usuario). Con ella se firma cada versión; quien la tenga puede publicar versiones.
//  - La pública va a recursos/clave-actualizaciones.pub.pem: la app la lleva adentro para verificar.
//    Los .pem no se suben a git (.gitignore).
// No pisa una clave privada que ya existe, salvo con --nueva (las apps ya instaladas dejarían de
// aceptar las versiones firmadas con la clave nueva).
// Uso: node scripts/clavesActualizacion.js [--privada <ruta>] [--nueva]
// =========================================================================

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PUBLICA = path.join(__dirname, '..', 'recursos', 'clave-actualizaciones.pub.pem');
const PRIVADA_POR_DEFECTO = path.join(os.homedir(), '.mixxmatch', 'clave-actualizaciones.pem');

// Valor de "--nombre valor" en la línea de comandos (null si no está)
function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

// Crea las dos claves; devuelve dónde quedaron
function crearClaves({ privada = PRIVADA_POR_DEFECTO, publica = PUBLICA, nueva = false } = {}) {
  if (fs.existsSync(privada) && !nueva) {
    throw new Error(`Ya hay una clave privada en ${privada}. Para reemplazarla, usá --nueva (las versiones firmadas con la nueva no se instalan en las apps que tienen la pública anterior).`);
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.mkdirSync(path.dirname(privada), { recursive: true, mode: 0o700 });
  fs.writeFileSync(privada, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  fs.mkdirSync(path.dirname(publica), { recursive: true });
  fs.writeFileSync(publica, publicKey.export({ type: 'spki', format: 'pem' }));
  return { privada, publica };
}

if (require.main === module) {
  try {
    const { privada, publica } = crearClaves({ privada: argumento('--privada') || PRIVADA_POR_DEFECTO, nueva: process.argv.includes('--nueva') });
    console.log(`Clave privada: ${privada} (guardala fuera del repositorio; no la compartas)`);
    console.log(`Clave pública: ${publica} (va dentro de la app)`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { crearClaves, PUBLICA, PRIVADA_POR_DEFECTO };
