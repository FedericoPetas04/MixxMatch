// =========================================================================
// MIXXMATCH ESCRITORIO - TAMAÑO, POSICIÓN Y COLORES DE LA VENTANA
// La ventana recuerda dónde estaba, su tamaño y si estaba maximizada (la parte "ventana" de lo
// interno de ajustes.js), y con qué colores se dibujan el fondo y los botones de la barra de título
// (la parte "tema"), para abrir con el último tema sin destello blanco. La mini ventana recuerda
// solo su lugar.
// Al abrir se revisa contra las pantallas conectadas: si la pantalla donde estaba ya no está, la
// ventana vuelve a la principal; si no entra, se achica. La primera vez, si el tamaño inicial no
// entra en la pantalla, abre maximizada.
// Son funciones puras: main.js les pasa las pantallas de Electron.
// =========================================================================

const TAMANO_INICIAL = Object.freeze({ ancho: 1440, alto: 900 });
const TAMANO_MINIMO = Object.freeze({ ancho: 1024, alto: 680 });
// Cuánto de la barra de título tiene que quedar a la vista para dar por buena una posición guardada
const VISIBLE_MINIMO = Object.freeze({ ancho: 160, alto: 20 });
// Alto de la barra de título propia (la dibuja el frontend; los botones los dibuja el sistema)
const ALTO_BARRA = 40;
const LIMITE = 100000;

// Colores de la ventana mientras no se sabe el tema elegido (claro y oscuro de la app)
const TEMA_CLARO = Object.freeze({ fondo: '#FAFAFA', texto: '#1f2937' });
const TEMA_OSCURO = Object.freeze({ fondo: '#111118', texto: '#f3f4f6' });

const esEntero = valor => Number.isInteger(valor) && Math.abs(valor) <= LIMITE;
const esColor = valor => typeof valor === 'string' && /^#[0-9a-f]{6}$/i.test(valor);

// Estado guardado de la ventana con la forma { x, y, ancho, alto, maximizada } (null si no sirve)
function normalizarVentana(crudo) {
  if (!crudo || typeof crudo !== 'object') return null;
  const { x, y, ancho, alto } = crudo;
  if (![x, y, ancho, alto].every(esEntero)) return null;
  if (ancho < TAMANO_MINIMO.ancho || alto < TAMANO_MINIMO.alto) return null;
  return { x, y, ancho, alto, maximizada: crudo.maximizada === true };
}

// Colores guardados con la forma { fondo, texto } en #rrggbb (null si no sirven)
function normalizarTema(crudo) {
  if (!crudo || typeof crudo !== 'object') return null;
  if (!esColor(crudo.fondo) || !esColor(crudo.texto)) return null;
  return { fondo: crudo.fondo.toLowerCase(), texto: crudo.texto.toLowerCase() };
}

// Colores con los que abre la ventana: los guardados o, la primera vez, los del claro u oscuro del sistema
function temaDeArranque(guardado, sistemaOscuro) {
  return normalizarTema(guardado) || { ...(sistemaOscuro ? TEMA_OSCURO : TEMA_CLARO) };
}

// Área útil de una pantalla con la forma { x, y, width, height } (null si no sirve)
function limpiarPantalla(pantalla) {
  if (!pantalla || typeof pantalla !== 'object') return null;
  const { x, y, width, height } = pantalla;
  if (![x, y, width, height].every(esEntero) || width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

// Cuánto de la franja de la barra de título de la ventana cae dentro de una pantalla
function barraVisible(ventana, pantalla) {
  const ancho = Math.min(ventana.x + ventana.ancho, pantalla.x + pantalla.width) - Math.max(ventana.x, pantalla.x);
  const alto = Math.min(ventana.y + ALTO_BARRA, pantalla.y + pantalla.height) - Math.max(ventana.y, pantalla.y);
  return ancho >= VISIBLE_MINIMO.ancho && alto >= VISIBLE_MINIMO.alto;
}

/**
 * Dónde y con qué tamaño abrir la ventana.
 *  guardado:  lo que se guardó la última vez (o null)
 *  pantallas: áreas útiles de las pantallas conectadas ({ x, y, width, height }); la primera es la principal
 * Devuelve { width, height, maximizada } y, si la posición guardada sigue a la vista, { x, y }.
 * Sin x e y, Electron la centra en la pantalla principal. La primera vez (sin nada guardado), si el
 * tamaño inicial no entra en la pantalla, abre maximizada en lugar de ocuparla justa.
 */
function limitesDeArranque(guardado, pantallas) {
  const lista = (Array.isArray(pantallas) ? pantallas : []).map(limpiarPantalla).filter(Boolean);
  const ventana = normalizarVentana(guardado);
  const principal = lista[0] || null;
  const destino = ventana ? lista.find(p => barraVisible(ventana, p)) || null : null;
  const pantalla = destino || principal;

  const pedido = ventana || TAMANO_INICIAL;
  // La ventana nunca abre más grande que la pantalla donde va
  const width = pantalla ? Math.min(pedido.ancho, pantalla.width) : pedido.ancho;
  const height = pantalla ? Math.min(pedido.alto, pantalla.height) : pedido.alto;
  const noEntra = width < pedido.ancho || height < pedido.alto;
  const limites = { width, height, maximizada: ventana ? ventana.maximizada : noEntra };
  if (!ventana || !destino) return limites;

  // Posición guardada, corrida lo justo para que la ventana quede entera dentro de su pantalla
  const x = Math.min(Math.max(ventana.x, destino.x), destino.x + destino.width - width);
  const y = Math.min(Math.max(ventana.y, destino.y), destino.y + destino.height - height);
  return { ...limites, x, y };
}

// Tamaño fijo de la mini ventana y separación del borde de la pantalla cuando no hay lugar guardado
const TAMANO_MINI = Object.freeze({ ancho: 340, alto: 172 });
const MARGEN_MINI = 24;

// Lugar guardado de la mini ventana con la forma { x, y } (null si no sirve)
function normalizarMini(crudo) {
  if (!crudo || typeof crudo !== 'object' || !esEntero(crudo.x) || !esEntero(crudo.y)) return null;
  return { x: crudo.x, y: crudo.y };
}

/**
 * Dónde abrir la mini ventana: donde estaba, si sigue entera dentro de alguna pantalla; si no,
 * abajo a la derecha de la principal.
 *  guardado:  { x, y } de la última vez (o null)
 *  pantallas: áreas útiles de las pantallas conectadas; la primera es la principal
 */
function limitesDeMini(guardado, pantallas) {
  const lista = (Array.isArray(pantallas) ? pantallas : []).map(limpiarPantalla).filter(Boolean);
  const tamano = { width: TAMANO_MINI.ancho, height: TAMANO_MINI.alto };
  const lugar = normalizarMini(guardado);
  const entra = p => lugar.x >= p.x && lugar.y >= p.y && lugar.x + tamano.width <= p.x + p.width && lugar.y + tamano.height <= p.y + p.height;
  if (lugar && lista.some(entra)) return { ...tamano, ...lugar };
  const principal = lista[0];
  if (!principal) return tamano;
  return {
    ...tamano,
    x: principal.x + Math.max(0, principal.width - tamano.width - MARGEN_MINI),
    y: principal.y + Math.max(0, principal.height - tamano.height - MARGEN_MINI)
  };
}

// Lo que se guarda a partir de los límites de la ventana sin maximizar y de si está maximizada
function estadoParaGuardar(limites, maximizada) {
  const l = limites && typeof limites === 'object' ? limites : {};
  return normalizarVentana({
    x: Math.round(l.x),
    y: Math.round(l.y),
    ancho: Math.max(Math.round(l.width), TAMANO_MINIMO.ancho),
    alto: Math.max(Math.round(l.height), TAMANO_MINIMO.alto),
    maximizada: maximizada === true
  });
}

module.exports = {
  ALTO_BARRA,
  TAMANO_INICIAL,
  TAMANO_MINIMO,
  normalizarVentana,
  normalizarTema,
  normalizarMini,
  limitesDeMini,
  TAMANO_MINI,
  temaDeArranque,
  limitesDeArranque,
  estadoParaGuardar
};
