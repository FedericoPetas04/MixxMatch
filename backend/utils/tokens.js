// =========================================================================
// MIXXMATCH BACKEND - TOKENS DE UN SOLO USO
// Se usan para recuperar la contraseña: al usuario se le manda el token y en la base se guarda
// solo su hash SHA-256.
// =========================================================================

const crypto = require('node:crypto');

// 32 bytes al azar en base64url (43 caracteres)
const generarToken = () => crypto.randomBytes(32).toString('base64url');
// Hash SHA-256 en hexadecimal (64 caracteres), el que se guarda en la base
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = { generarToken, hashToken };
