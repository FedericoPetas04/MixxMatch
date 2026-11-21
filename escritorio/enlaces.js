// =========================================================================
// MIXXMATCH ESCRITORIO - ENLACES mixxmatch://
// Lee los enlaces con los que el sistema abre la app. Hay tres formas y cualquier otra se descarta:
//   mixxmatch://abrir/seccion/<sección>   una sección de la app (lista cerrada, SECCIONES)
//   mixxmatch://abrir/auricular/<id>      la ficha de un auricular del catálogo
//   mixxmatch://abrir/perfil/<id>         un perfil de EQ de la cuenta, en vista previa
// Un enlace nunca aplica nada: la app muestra lo pedido y el usuario decide. Los ID son los UUID de
// la base. La misma lista de secciones está en frontend/src/plataforma/enlaces.ts (un test las compara).
// Sin Electron, para poder testearlo.
// =========================================================================

const PROTOCOLO = 'mixxmatch';
const LARGO_MAXIMO = 200;
// Secciones a las que puede llevar un enlace: las de "Sección de inicio" más Configuración
const SECCIONES = Object.freeze(['inicio', 'catalog', 'synergy', 'ecualizar', 'comparar', 'probar', 'sistema', 'sources', 'desktop', 'configuracion']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lee un enlace mixxmatch://. Devuelve { tipo, valor } con tipo 'seccion', 'auricular' o 'perfil',
 * o null si el enlace no tiene una de las formas aceptadas.
 */
function leerEnlace(texto) {
  if (typeof texto !== 'string' || texto.length === 0 || texto.length > LARGO_MAXIMO) return null;
  let url;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }
  if (url.protocol !== `${PROTOCOLO}:` || url.hostname.toLowerCase() !== 'abrir') return null;
  if (url.username || url.password || url.port || url.search || url.hash) return null;

  // Algunos navegadores agregan una barra al final: se acepta
  const partes = url.pathname.split('/').filter(Boolean);
  if (partes.length !== 2) return null;
  const [tipo, valor] = partes;
  if (tipo === 'seccion') return SECCIONES.includes(valor) ? { tipo, valor } : null;
  if ((tipo === 'auricular' || tipo === 'perfil') && UUID.test(valor)) return { tipo, valor: valor.toLowerCase() };
  return null;
}

// ¿El texto parece un enlace de la app? (para separarlo de los demás argumentos)
const esEnlace = texto => typeof texto === 'string' && texto.toLowerCase().startsWith(`${PROTOCOLO}:`);

module.exports = { PROTOCOLO, SECCIONES, UUID, leerEnlace, esEnlace };
