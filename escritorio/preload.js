// =========================================================================
// MIXXMATCH ESCRITORIO - PUENTE NATIVO (PRELOAD)
// Implementa el contrato PuenteEscritorio de frontend/src/plataforma/plataforma.ts
// y lo publica en window.mixxmatchEscritorio. El frontend nunca ve Node ni ipcRenderer.
// También le avisa al proceso principal qué salidas de audio hay (para el EQ automático).
// La versión y el motor de EQ de esta plataforma llegan como argumentos desde main.js.
// =========================================================================

const { contextBridge, ipcRenderer } = require('electron');

// Valor de un argumento "--nombre=valor" que main.js le pasa a la ventana ('' si no está)
function argumento(nombre) {
  const prefijo = `--${nombre}=`;
  const encontrado = process.argv.find(a => a.startsWith(prefijo));
  return encontrado ? encontrado.slice(prefijo.length) : '';
}

const VERSION = argumento('mixxmatch-version') || '0.0.0';
const SISTEMAS = { win32: 'windows', darwin: 'mac' };
// Lo que la app puede hacer en este sistema: la interfaz lo consulta en lugar de dar por hecho Windows
const CAPACIDADES = Object.freeze({
  sistema: SISTEMAS[process.platform] || 'linux',
  motorEq: argumento('mixxmatch-motor-eq') || null,
  // De qué lado de la barra de título dibuja el sistema los botones de la ventana
  botonesVentana: process.platform === 'darwin' ? 'izquierda' : 'derecha'
});

// Escucha un aviso del proceso principal; devuelve la función para dejar de escuchar
function alAviso(canal, callback) {
  if (typeof callback !== 'function') return () => {};
  const oyente = (_evento, datos) => callback(datos);
  ipcRenderer.on(canal, oyente);
  return () => ipcRenderer.removeListener(canal, oyente);
}

// Electron entrega el mensaje del error con un prefijo técnico y el tipo de error; se deja solo el texto útil
async function invocar(canal, ...args) {
  try {
    return await ipcRenderer.invoke(canal, ...args);
  } catch (error) {
    const mensaje = String(error && error.message || error).replace(/^Error invoking remote method '[^']+': (\w+: )?/, '');
    throw new Error(mensaje);
  }
}

contextBridge.exposeInMainWorld('mixxmatchEscritorio', {
  version: VERSION,
  capacidades: CAPACIDADES,
  // Servidor elegido en las preferencias (null = el del build)
  apiUrl: argumento('mixxmatch-api') || null,

  estadoEqSistema: () => invocar('eq-sistema:estado'),
  aplicarEqSistema: (textoApo, nombre) => invocar('eq-sistema:aplicar', String(textoApo), nombre ? String(nombre) : undefined),
  quitarEqSistema: () => invocar('eq-sistema:quitar'),
  // Nombre y texto de un perfil guardado en la app (para subirlo a la cuenta)
  textoPerfilGuardado: id => invocar('eq-sistema:texto-perfil', String(id)),

  // EQ del sistema: perfiles guardados en la app, EQ automático por salida, encendido y opciones
  estadoApp: () => invocar('app:estado'),
  alCambiarEstadoApp: callback => alAviso('app:estado', callback),
  usarPerfilGuardado: id => invocar('app:usar-perfil', id === null ? null : String(id)),
  encenderEq: encendido => invocar('app:encender', encendido === true),
  borrarPerfilGuardado: id => invocar('app:borrar-perfil', String(id)),
  asignarPerfilASalida: (salida, id) => invocar('app:asignar', String(salida), id === null ? null : String(id)),
  configurarApp(opciones) {
    const o = opciones || {};
    const cambios = {};
    if (typeof o.eqAutomatico === 'boolean') cambios.eqAutomatico = o.eqAutomatico;
    if (typeof o.arrancarConSistema === 'boolean') cambios.arrancarConSistema = o.arrancarConSistema;
    if ('atajo' in o) cambios.atajo = o.atajo === null ? null : String(o.atajo);
    return invocar('app:configurar', cambios);
  },

  // Preferencias de la app (se guardan en la PC; el proceso principal valida cada cambio)
  preferencias: {
    leer: () => invocar('preferencias:leer'),
    cambiar: (ruta, valor) => invocar('preferencias:cambiar', String(ruta), valor),
    restablecer: seccion => (seccion === undefined || seccion === null ? invocar('preferencias:restablecer') : invocar('preferencias:restablecer', String(seccion))),
    alCambiar: callback => alAviso('preferencias:cambio', callback),
    // Guardar o traer todas las preferencias en un archivo (abre el diálogo del sistema; false = cancelado)
    exportar: () => invocar('preferencias:exportar'),
    importar: () => invocar('preferencias:importar')
  },

  // Sistema: datos de la app, abrir sus carpetas ('datos' o 'registros') y reiniciarla
  sistema: {
    info: () => invocar('sistema:info'),
    abrirCarpeta: cual => invocar('sistema:abrir-carpeta', String(cual)),
    reiniciar: () => invocar('sistema:reiniciar'),
    // Marca el primer arranque como hecho (o lo vuelve a ofrecer) y abre el programa de Equalizer
    // APO donde se eligen las salidas de audio
    primerArranque: hecho => invocar('sistema:primer-arranque', hecho === true),
    abrirConfigurador: () => invocar('sistema:abrir-configurador'),
    // Abre la configuración de sonido de Windows
    abrirSonido: () => invocar('sistema:abrir-sonido')
  },

  // Salidas de audio de Windows (sección Dispositivos): formatos que acepta cada una, si otro
  // programa la tiene en modo exclusivo, volumen, silencio, salida predeterminada y formato (el
  // formato nuevo queda esperando confirmación y vuelve solo al anterior a los 10 s)
  audio: {
    formatos: id => invocar('audio:formatos', String(id)),
    exclusivo: id => invocar('audio:exclusivo', String(id)),
    volumen: (id, valor) => invocar('audio:volumen', String(id), Number(valor)),
    silenciar: (id, silencio) => invocar('audio:silenciar', String(id), silencio === true),
    predeterminar: id => invocar('audio:predeterminar', String(id)),
    cambiarFormato: (id, hz, bits) => invocar('audio:formato', String(id), Number(hz), Number(bits)),
    confirmarFormato: () => invocar('audio:confirmar-formato'),
    deshacerFormato: () => invocar('audio:deshacer-formato'),
    escanear: () => invocar('audio:escanear')
  },

  // Ventana: colores del tema (#rrggbb) para el fondo y los botones de la barra de título
  ventana: {
    tema(colores) {
      const c = colores || {};
      return invocar('ventana:tema', { fondo: String(c.fondo), texto: String(c.texto) });
    },
    // Mini ventana (chica y siempre visible) y traer al frente la ventana principal
    abrirMini: () => invocar('ventana:abrir-mini'),
    cerrarMini: () => invocar('ventana:cerrar-mini'),
    mostrarPrincipal: () => invocar('ventana:mostrar-principal')
  },

  // Diagnóstico: los errores de la ventana quedan en el registro local de la app, y "Copiar
  // diagnóstico" deja en el portapapeles el texto para pedir ayuda (y lo devuelve)
  diagnostico: {
    informarError(informe) {
      const i = informe || {};
      const datos = { origen: String(i.origen), mensaje: String(i.mensaje).slice(0, 500) || 'Error desconocido' };
      if (typeof i.pila === 'string') datos.pila = i.pila.slice(0, 4000);
      return invocar('diagnostico:error', datos);
    },
    copiar: () => invocar('diagnostico:copiar')
  },

  // Versiones nuevas: buscar, descargar la versión verificada e instalarla (cierra y vuelve a abrir
  // la app). En qué quedó cada paso llega en el estado de la app (actualizaciones)
  actualizaciones: {
    buscar: () => invocar('actualizaciones:buscar'),
    descargar: () => invocar('actualizaciones:descargar'),
    instalar: () => invocar('actualizaciones:instalar')
  },

  // Enlaces mixxmatch:// y archivos de EQ con los que se abrió la app: la ventana los recoge (una
  // sola vez) y recibe un aviso cada vez que llega uno nuevo
  abrir: {
    pendientes: () => invocar('abrir:pendientes'),
    alHaberPedidos: callback => alAviso('abrir:hay-pedidos', () => callback())
  }
});

// Le avisa al proceso principal qué salidas de audio hay. Lo hace al cargar, cuando el sistema
// avisa un cambio de dispositivos y cada vez que el proceso principal pregunta (por si cambió
// la salida predeterminada sin que cambie la lista).
async function informarSalidas() {
  try {
    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    ipcRenderer.send('salida:dispositivos', dispositivos
      .filter(d => d.kind === 'audiooutput')
      .map(d => ({ id: d.deviceId, nombre: d.label, grupo: d.groupId })));
  } catch {
    // Sin acceso a los dispositivos el EQ automático no tiene efecto
  }
}

ipcRenderer.on('salida:consultar', informarSalidas);
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', informarSalidas);
informarSalidas();
