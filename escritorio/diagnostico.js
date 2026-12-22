// =========================================================================
// MIXXMATCH ESCRITORIO - TEXTO DE "COPIAR DIAGNÓSTICO"
// Arma un texto para pedir ayuda: versión de la app, sistema, aceleración por hardware, Equalizer
// APO, salidas de audio, qué se puede controlar y los últimos errores del registro local.
// No incluye los nombres ni el texto de los perfiles, ni la cuenta; la carpeta del usuario, los
// emails y los tokens se reemplazan (ocultarDatos de registro.js). Nada sale de la PC: main.js deja
// el texto en el portapapeles y el usuario decide si lo comparte. Sin Electron, para poder testearlo.
// =========================================================================

const { ocultarDatos } = require('./registro');

const ERRORES_INCLUIDOS = 20;

const siNo = valor => (valor === true ? 'sí' : valor === false ? 'no' : 'no se sabe');

// "24 bits · 48 kHz" (o "s/d")
function textoFormato(formato) {
  if (!formato) return 's/d';
  const khz = Number((formato.hz / 1000).toFixed(1)).toString().replace('.', ',');
  return `${formato.bits} bits · ${khz} kHz · ${formato.canales} canales${formato.flotante ? ' (coma flotante)' : ''}`;
}

// Una línea por salida de audio
function lineaSalida(salida, actualId) {
  const datos = [
    salida.tipo || 'tipo s/d',
    `Equalizer APO: ${siNo(salida.apo)}`,
    textoFormato(salida.formato),
    salida.volumen === null || salida.volumen === undefined ? null : `volumen ${salida.volumen} %${salida.silencio ? ' (silenciada)' : ''}`
  ].filter(Boolean);
  return `  - ${salida.nombre}${salida.id === actualId ? ' [predeterminada]' : ''}: ${datos.join(' · ')}`;
}

// Estado de Equalizer APO en una línea
function lineaApo(apo) {
  if (!apo) return 'no se sabe';
  if (!apo.disponible) return `no disponible${apo.motivo ? ` (${apo.motivo})` : ''}`;
  const ejemplo = apo.ejemploDeFabrica ? 'activo' : apo.ejemploDesactivado ? 'desactivado por MixxMatch' : 'no está';
  return [
    `instalado en ${apo.ruta || 's/d'}`,
    `MixxMatch en config.txt: ${siNo(apo.incluido)}`,
    `EQ de MixxMatch sonando: ${siNo(apo.activo)}`,
    `ejemplo de fábrica: ${ejemplo}`,
    `otras instrucciones: ${Array.isArray(apo.otrasLineas) ? apo.otrasLineas.length : 's/d'}`
  ].join(' · ');
}

/**
 * Arma el texto.
 *  app:        { version, electron, chromium, empaquetada }
 *  sistema:    { plataforma, version, arquitectura }
 *  aceleracion:{ activada, gpu } (gpu: estado de composición de Chromium, si se sabe)
 *  estado:     estado del EQ del sistema (el mismo que recibe la ventana)
 *  errores:    últimas entradas del registro local ({ t, nivel, origen, mensaje })
 *  registroActivo: si el registro local está prendido
 *  fecha:      Date
 *  carpetaUsuario: carpeta personal que se oculta
 */
function armarDiagnostico({ app, sistema, aceleracion, estado, errores = [], registroActivo = true, fecha = new Date(), carpetaUsuario }) {
  const e = estado || {};
  const audio = e.audio || {};
  const lineas = [
    `Diagnóstico de MixxMatch (${fecha.toISOString()})`,
    '',
    `App: ${app.version}${app.empaquetada ? '' : ' (desarrollo)'} · Electron ${app.electron} · Chromium ${app.chromium}`,
    `Sistema: ${sistema.plataforma} ${sistema.version} · ${sistema.arquitectura}`,
    `Aceleración por hardware: ${aceleracion.activada ? 'activada' : 'desactivada'}${aceleracion.gpu ? ` (composición: ${aceleracion.gpu})` : ''}`,
    '',
    `Equalizer APO: ${lineaApo(e.apo)}`,
    `Último error al aplicar el EQ: ${e.ultimoError || 'ninguno'}`,
    `Perfiles guardados en la app: ${(e.perfiles || []).length} · suena uno: ${siNo(Boolean(e.perfilActivo))} · encendido: ${siNo(e.encendido)}`,
    `EQ automático por salida: ${siNo(e.eqAutomatico)} · salidas con perfil asociado: ${(e.asignaciones || []).length}`,
    '',
    `Detección de salidas: ${e.deteccion || 's/d'}`,
    `Control de volumen y formato: ${siNo(audio.control)} · cambiar salida y formato: ${siNo(audio.cambios)}${audio.motivoCambios ? ` (${audio.motivoCambios})` : ''}`,
    'Salidas conectadas:',
    ...((e.salidas || []).length > 0 ? e.salidas.map(s => lineaSalida(s, e.salidaActual && e.salidaActual.id)) : ['  (ninguna)']),
    '',
    `Atajos que no se pudieron registrar: ${(e.atajosFallidos || []).join(', ') || 'ninguno'}`,
    `Bandeja: ${siNo(e.bandeja)} · arrancar con Windows: ${siNo(e.arrancarConSistema)}`,
    '',
    registroActivo ? `Últimos errores y avisos (${Math.min(errores.length, ERRORES_INCLUIDOS)}):` : 'Registro local de errores: apagado en Configuración › Privacidad.',
    ...(registroActivo
      ? (errores.length > 0 ? errores.slice(-ERRORES_INCLUIDOS).map(r => `  ${r.t} [${r.nivel}] ${r.origen}: ${r.mensaje}`) : ['  (ninguno)'])
      : [])
  ];
  return ocultarDatos(lineas.join('\n'), carpetaUsuario);
}

module.exports = { armarDiagnostico, ERRORES_INCLUIDOS };
