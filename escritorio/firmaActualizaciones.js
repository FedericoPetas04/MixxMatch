// =========================================================================
// MIXXMATCH ESCRITORIO - FIRMA DE LAS ACTUALIZACIONES
// El ejecutable no tiene firma de Windows (Authenticode), así que cada versión publicada lleva una
// firma propia con Ed25519: el script del instalador (scripts/instalador.js) firma el manifiesto que
// lee electron-updater (latest.yml, beta.yml) con la clave privada, y la app verifica esa firma con
// la clave pública que trae adentro antes de descargar nada.
// Lo firmado es la versión, cada archivo (nombre, sha512 y tamaño) y las notas. electron-updater
// comprueba después que lo descargado tenga ese sha512, así que un instalador que no salió de quien
// tiene la clave privada nunca se instala. Sin Electron, para poder testearlo.
// =========================================================================

const crypto = require('node:crypto');

// Campo del manifiesto con la firma (base64)
const CAMPO_FIRMA = 'firmaMixxMatch';
const LARGO_NOTAS = 4000;

// Texto exacto que se firma: siempre el mismo para el mismo manifiesto
function mensajeDeActualizacion(info) {
  const archivos = (Array.isArray(info && info.files) ? info.files : []).map(f => [f && f.url, f && f.sha512, f && f.size]);
  return JSON.stringify({
    app: 'MixxMatch',
    version: info && info.version,
    archivos,
    notas: info && typeof info.releaseNotes === 'string' ? info.releaseNotes : null
  });
}

// ¿El manifiesto tiene la forma que se puede firmar? (versión, y cada archivo con nombre, sha512 y tamaño)
function formaValida(info) {
  if (!info || typeof info !== 'object' || typeof info.version !== 'string' || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(info.version)) return false;
  if (!Array.isArray(info.files) || info.files.length === 0) return false;
  return info.files.every(f => f && typeof f.url === 'string' && f.url.length > 0 && typeof f.sha512 === 'string' && f.sha512.length > 20 && Number.isInteger(f.size) && f.size > 0);
}

// Firma (base64) de un manifiesto ya leído, con la clave privada Ed25519 (PEM)
function firmar(info, clavePrivada) {
  if (!formaValida(info)) throw new Error('El manifiesto de la actualización no tiene la forma esperada.');
  return crypto.sign(null, Buffer.from(mensajeDeActualizacion(info)), clavePrivada).toString('base64');
}

/**
 * Comprueba la firma de un manifiesto con la clave pública (PEM). Devuelve { valida, motivo }.
 */
function verificar(info, clavePublica) {
  if (!clavePublica) return { valida: false, motivo: 'Falta la clave para verificar las actualizaciones.' };
  if (!formaValida(info)) return { valida: false, motivo: 'El manifiesto de la actualización no tiene la forma esperada.' };
  const firma = info[CAMPO_FIRMA];
  if (typeof firma !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(firma)) return { valida: false, motivo: 'La actualización no está firmada.' };
  let valida = false;
  try {
    valida = crypto.verify(null, Buffer.from(mensajeDeActualizacion(info)), clavePublica, Buffer.from(firma, 'base64'));
  } catch {
    valida = false;
  }
  return valida ? { valida: true, motivo: null } : { valida: false, motivo: 'La firma de la actualización no es de MixxMatch.' };
}

// Notas de la versión como texto simple (pueden venir en HTML o en una lista por versión)
function notasEnTexto(notas) {
  let texto = '';
  if (typeof notas === 'string') texto = notas;
  else if (Array.isArray(notas)) texto = notas.map(n => (n && typeof n.note === 'string' ? `${n.version ? `${n.version}\n` : ''}${n.note}` : '')).filter(Boolean).join('\n\n');
  const limpio = texto.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return limpio ? limpio.slice(0, LARGO_NOTAS) : null;
}

module.exports = { CAMPO_FIRMA, mensajeDeActualizacion, formaValida, firmar, verificar, notasEnTexto };
