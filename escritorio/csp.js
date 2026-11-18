// =========================================================================
// MIXXMATCH ESCRITORIO - POLÍTICA DE SEGURIDAD DE CONTENIDO (CSP)
// Arma la cabecera Content-Security-Policy con la que main.js sirve el frontend desde
// app://mixxmatch: solo corre el código del propio build, y la ventana solo puede conectarse a la
// API. La URL de la API es la del build del frontend (VITE_API_URL), que `vite build --mode
// escritorio` deja en config-escritorio.json junto al frontend (ver frontend/vite.config.ts).
// =========================================================================

const fs = require('node:fs');
const path = require('node:path');

const ARCHIVO_CONFIG = 'config-escritorio.json';
// La misma URL que usa el frontend cuando no se define VITE_API_URL (frontend/src/services/api.ts)
const API_POR_DEFECTO = 'http://localhost:3000';

// Origen (protocolo, host y puerto) de una URL http o https sin usuario ni contraseña; si no, null
function origenDeApi(url) {
  if (typeof url !== 'string' || url.length > 2000) return null;
  try {
    const { protocol, origin, username, password } = new URL(url);
    if ((protocol !== 'http:' && protocol !== 'https:') || username || password) return null;
    return origin;
  } catch {
    return null;
  }
}

// URL de la API con la que se construyó el frontend (si falta o no sirve, la URL por defecto)
function leerConfigWeb(carpetaWeb) {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(carpetaWeb, ARCHIVO_CONFIG), 'utf8'));
    if (origenDeApi(config && config.apiUrl)) return { apiUrl: config.apiUrl };
  } catch {
    // Sin archivo de configuración (un build viejo): la URL por defecto
  }
  return { apiUrl: API_POR_DEFECTO };
}

// Cabecera CSP para el frontend de la app: todo bloqueado salvo lo que la app necesita.
// Los estilos en línea se permiten porque React, motion y los avisos (sonner) los usan; el código
// en línea, eval y cualquier origen externo quedan bloqueados.
function construirCsp(apiUrl) {
  const api = origenDeApi(apiUrl) || API_POR_DEFECTO;
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    `connect-src 'self' ${api}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ].join('; ');
}

module.exports = { ARCHIVO_CONFIG, API_POR_DEFECTO, origenDeApi, leerConfigWeb, construirCsp };
