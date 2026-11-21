// =========================================================================
// MIXXMATCH ESCRITORIO - BARRA DE TAREAS DE WINDOWS
// Arma, a partir del estado del EQ del sistema:
//  - La lista de saltos (clic derecho en el ícono de la barra de tareas): "Encender o apagar el EQ",
//    "Sin EQ" y los perfiles usados hace menos tiempo. Cada ítem abre la app con un argumento de la
//    lista cerrada de argumentos.js (--alternar, --perfil=<id>), así funciona aunque la app esté cerrada.
//  - Los botones de la miniatura (al pasar el mouse por el ícono): perfil anterior, encender o
//    apagar y perfil siguiente.
// No usa Electron (main.js lo aplica con app.setJumpList y setThumbarButtons), así se puede testear.
// =========================================================================

const { ARG_ALTERNAR, PREFIJO_PERFIL, SIN_PERFIL } = require('./argumentos');

const PERFILES_RECIENTES = 5;
const LARGO_TITULO = 60;

// Título apto para la lista de saltos
function titulo(texto) {
  const limpio = String(texto).replace(/[\r\n]+/g, ' ').trim();
  return limpio.length > LARGO_TITULO ? `${limpio.slice(0, LARGO_TITULO - 1)}…` : limpio;
}

// Perfiles guardados, del usado hace menos tiempo al más viejo
function recientes(estado) {
  return [...(estado.perfiles || [])]
    .sort((a, b) => (Date.parse(b.actualizado) || 0) - (Date.parse(a.actualizado) || 0))
    .slice(0, PERFILES_RECIENTES);
}

/**
 * Lista de saltos (formato de app.setJumpList).
 *  programa:  ruta del ejecutable de la app
 *  conRecientes: false si Windows no deja categorías propias (el usuario apagó los elementos recientes)
 */
function listaDeSaltos(estado, programa, { conRecientes = true } = {}) {
  const tarea = (nombre, args, descripcion) => ({ type: 'task', title: titulo(nombre), description: descripcion, program: programa, args, iconPath: programa, iconIndex: 0 });
  const lista = [{
    type: 'tasks',
    items: [
      tarea('Encender o apagar el EQ', ARG_ALTERNAR, 'Apagado deja solo el preamp, para comparar al mismo volumen.'),
      tarea('Sin EQ', `${PREFIJO_PERFIL}${SIN_PERFIL}`, 'Deja de aplicar el EQ de MixxMatch.')
    ]
  }];
  const perfiles = conRecientes ? recientes(estado) : [];
  if (perfiles.length > 0) {
    lista.unshift({
      type: 'custom',
      name: 'Perfiles recientes',
      items: perfiles.map(p => tarea(p.nombre, `${PREFIJO_PERFIL}${p.id}`, `Hacer sonar «${titulo(p.nombre)}».`))
    });
  }
  return lista;
}

// Lo que cambia la lista de saltos: si no cambió, no hace falta volver a escribirla
const claveDeSaltos = estado => JSON.stringify(recientes(estado).map(p => [p.id, p.nombre]));

/**
 * Botones de la miniatura (formato de setThumbarButtons).
 *  iconos:   { anterior, siguiente, encendido, apagado } (imágenes de Electron)
 *  acciones: { anterior, alternar, siguiente }
 */
function botonesMiniatura(estado, iconos, acciones) {
  const perfiles = estado.perfiles || [];
  const suena = perfiles.some(p => p.id === estado.perfilActivo);
  const encendido = suena && estado.encendido;
  const deshabilitado = activo => (activo ? [] : ['disabled']);
  return [
    { tooltip: 'Perfil anterior', icon: iconos.anterior, click: acciones.anterior, flags: deshabilitado(perfiles.length > 0) },
    { tooltip: encendido ? 'Apagar el EQ' : 'Encender el EQ', icon: encendido ? iconos.encendido : iconos.apagado, click: acciones.alternar, flags: deshabilitado(suena) },
    { tooltip: 'Perfil siguiente', icon: iconos.siguiente, click: acciones.siguiente, flags: deshabilitado(perfiles.length > 0) }
  ];
}

module.exports = { PERFILES_RECIENTES, listaDeSaltos, claveDeSaltos, botonesMiniatura };
