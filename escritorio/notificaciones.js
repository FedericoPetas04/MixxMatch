// =========================================================================
// MIXXMATCH ESCRITORIO - QUÉ AVISAR CON UNA NOTIFICACIÓN
// Compara el estado anterior del EQ del sistema con el nuevo y decide qué avisos mostrar, según las
// preferencias de la sección Notificaciones:
//  - cambioSalida:     el sonido pasó a otra salida (auricular, DAC, parlantes)
//  - perfilAutomatico: el EQ automático cambió el perfil al cambiar de salida
//  - errores:          Equalizer APO no pudo aplicar el EQ
// Además, siempre, cuando una versión nueva de la app quedó descargada y lista para instalar.
// Los dos primeros van en un solo aviso. El primer estado al arrancar no avisa nada. Mostrar el aviso
// (y si suena) lo hace main.js. Sin Electron, para poder testearlo.
// =========================================================================

const LARGO_NOMBRE = 60;

// Nombre acortado para el aviso
function corto(texto) {
  const limpio = String(texto || '').trim();
  return limpio.length > LARGO_NOMBRE ? `${limpio.slice(0, LARGO_NOMBRE - 1)}…` : limpio;
}

// Nombre del perfil que suena en un estado (null = sin EQ)
function nombreDelPerfil(estado) {
  const perfil = (estado.perfiles || []).find(p => p.id === estado.perfilActivo);
  return perfil ? corto(perfil.nombre) : null;
}

/**
 * Avisos que corresponden al pasar del estado "anterior" al "nuevo". Devuelve una lista de
 * { clave, titulo, texto } (vacía si no hay nada que avisar).
 *  opciones: { cambioSalida, perfilAutomatico, errores } (booleanos de las preferencias)
 */
function avisosDelCambio(anterior, nuevo, opciones) {
  if (!anterior || !nuevo) return [];
  const avisos = [];

  // Cambio de salida: solo entre dos salidas conocidas (al arrancar, la primera no cuenta)
  const antes = anterior.salidaActual;
  const ahora = nuevo.salidaActual;
  const cambioSalida = Boolean(antes && ahora && antes.id !== ahora.id);
  const cambioPerfil = cambioSalida && anterior.perfilActivo !== nuevo.perfilActivo;
  if (cambioSalida && (opciones.cambioSalida || (cambioPerfil && opciones.perfilAutomatico))) {
    const perfil = nombreDelPerfil(nuevo);
    let texto;
    if (cambioPerfil) texto = perfil ? `El EQ automático puso «${perfil}».` : 'Esta salida no tiene perfil: quedó sin EQ.';
    else texto = perfil ? `Sigue sonando «${perfil}».` : 'Sin EQ.';
    avisos.push({ clave: cambioPerfil ? 'perfilAutomatico' : 'cambioSalida', titulo: `Ahora suena por ${corto(ahora.nombre)}`, texto });
  }

  // Error nuevo al escribir en Equalizer APO
  if (opciones.errores && nuevo.ultimoError && nuevo.ultimoError !== anterior.ultimoError) {
    avisos.push({ clave: 'errores', titulo: 'No se pudo aplicar el EQ', texto: String(nuevo.ultimoError).slice(0, 200) });
  }
  // Versión nueva descargada: se avisa una vez por versión
  const lista = estado => (estado.actualizaciones && estado.actualizaciones.fase === 'lista' ? estado.actualizaciones.version : null);
  if (lista(nuevo) && lista(nuevo) !== lista(anterior)) {
    avisos.push({ clave: 'actualizacion', titulo: `MixxMatch ${lista(nuevo)} está lista`, texto: 'Se instala al salir de la app, o ya mismo desde Configuración › Actualizaciones.' });
  }
  return avisos;
}

module.exports = { avisosDelCambio };
