// =========================================================================
// MIXXMATCH ESCRITORIO - PREFERENCIAS DE LA APP
// Esquema de las preferencias que el usuario puede cambiar, agrupadas por sección: cada una declara
// su tipo, sus opciones o su rango y su valor inicial. Solo existen las claves del esquema: lo que
// se lee del disco, llega de la ventana o viene en un archivo importado y no tiene la forma esperada
// vuelve al valor inicial o se rechaza.
// crearPreferencias mantiene los valores actuales, los guarda (ajustes.js) y avisa cada cambio para
// que main.js lo aplique (por ejemplo, registrar el atajo nuevo).
// El frontend tiene la misma lista con los textos de cada ajuste (frontend/src/configuracion/
// definicion.ts); un test compara las dos para que no se desfasen.
// =========================================================================

const { ErrorDeValidacion } = require('./validar');
const { revisarAtajo } = require('./atajos');

// Atajos sugeridos para encender y apagar el EQ; el primero es el inicial. Son teclas de función
// porque Ctrl+Alt+letra equivale a AltGr+letra en muchos teclados y taparía caracteres como € o @.
const ATAJOS = ['Ctrl+Alt+F9', 'Ctrl+Alt+F10', 'Ctrl+Shift+F9', 'Ctrl+Shift+F10'];

const TEMAS = ['sistema', 'light', 'dark', 'lily', 'haewon', 'sullyoon', 'bae', 'jiwoo', 'kyujin'];
const SECCIONES_DE_INICIO = ['predeterminada', 'inicio', 'catalog', 'synergy', 'ecualizar', 'comparar', 'probar', 'sistema', 'sources', 'desktop'];
const LARGO_ID = 64;
const LARGO_URL = 200;

const booleano = inicial => Object.freeze({ tipo: 'booleano', inicial });
const opcion = (opciones, inicial) => Object.freeze({ tipo: 'opcion', opciones: Object.freeze(opciones), inicial });
const numero = (min, max, paso, inicial) => Object.freeze({ tipo: 'numero', min, max, paso, inicial });
const atajo = inicial => Object.freeze({ tipo: 'atajo', anulable: true, inicial });

/**
 * Tipos:
 *  'booleano'
 *  'opcion'  uno de "opciones"
 *  'numero'  entre "min" y "max", en pasos de "paso"
 *  'texto'   hasta "max" caracteres, en una línea (con "anulable", también null)
 *  'atajo'   atajo global válido (atajos.js) o null; dos acciones no pueden compartir atajo
 *  'url'     dirección http(s) de un servidor, sin ruta, o null
 */
const ESQUEMA = Object.freeze({
  general: Object.freeze({
    // Sección que se abre al entrar ("predeterminada" = la de cada plataforma)
    seccionInicial: opcion(SECCIONES_DE_INICIO, 'predeterminada'),
    // Al cerrar la ventana: seguir en la bandeja o salir de la app
    alCerrar: opcion(['bandeja', 'salir'], 'bandeja'),
    // Al arrancar con Windows, abrir oculta en la bandeja
    iniciarOculta: booleano(true),
    // Preguntar antes de salir de la app
    confirmarSalir: booleano(false)
  }),
  apariencia: Object.freeze({
    tema: opcion(TEMAS, 'sistema'),
    // Tamaño de la interfaz, en porcentaje
    escala: numero(80, 150, 10, 100),
    densidad: opcion(['comoda', 'compacta'], 'comoda'),
    // Animaciones: como diga el sistema, reducidas siempre o completas siempre
    movimiento: opcion(['sistema', 'reducir', 'completo'], 'sistema'),
    barraPlegada: booleano(false)
  }),
  graficos: Object.freeze({
    rejilla: booleano(true),
    grosor: opcion(['fino', 'normal', 'grueso'], 'normal'),
    // Suavizado inicial de Comparar curvas, en fracción de octava (0 = sin suavizar)
    suavizado: opcion([0, 12, 6, 3], 0)
  }),
  audio: Object.freeze({
    // Volumen objetivo inicial de Sinergia, en dB SPL
    splObjetivo: opcion([85, 100, 110, 115], 110),
    // Ganancia máxima por banda con la que arranca AutoEQ, en dB
    gananciaMaxAutoEq: opcion([6, 9, 12, 15], 12),
    formatoExportacion: opcion(['apo', 'easyeffects', 'poweramp', 'wavelet'], 'apo'),
    // Al cambiar de salida de audio suena el perfil que se usó la última vez con ella
    eqAutomatico: booleano(true),
    // Qué suena al pasar a una salida que no tiene perfil
    salidaSinPerfil: opcion(['nada', 'mantener', 'porDefecto'], 'nada'),
    // Perfil guardado que suena en las salidas sin perfil cuando se eligió "porDefecto"
    perfilPorDefecto: Object.freeze({ tipo: 'texto', max: LARGO_ID, anulable: true, inicial: null })
  }),
  atajos: Object.freeze({
    // Atajos globales (null = sin atajo)
    alternarEq: atajo(ATAJOS[0]),
    perfilSiguiente: atajo(null),
    perfilAnterior: atajo(null),
    mostrarVentana: atajo(null),
    miniVentana: atajo(null)
  }),
  notificaciones: Object.freeze({
    // Avisar cuando el sonido pasa a otra salida de audio
    cambioSalida: booleano(false),
    // Avisar cuando el EQ automático cambia el perfil
    perfilAutomatico: booleano(true),
    // Avisar si Equalizer APO no puede aplicar el EQ
    errores: booleano(true),
    // Que los avisos suenen
    sonido: booleano(false)
  }),
  actualizaciones: Object.freeze({
    // Buscar versiones nuevas y descargarlas solas (se instalan al reiniciar o al salir)
    automaticas: booleano(true),
    // Solo versiones estables, o también las de prueba
    canal: opcion(['estable', 'beta'], 'estable')
  }),
  privacidad: Object.freeze({
    // Anotar los errores de la app en el registro local
    registroLocal: booleano(true)
  }),
  avanzado: Object.freeze({
    // Servidor de MixxMatch al que se conecta la app (null = el del build)
    apiUrl: Object.freeze({ tipo: 'url', anulable: true, inicial: null }),
    // Usar la placa de video para dibujar la ventana (se aplica al reiniciar)
    aceleracion: booleano(true)
  })
});

const SECCIONES = Object.keys(ESQUEMA);

// Dirección de un servidor tal como se guarda ("https://host:puerto"), o null si no sirve
function normalizarUrl(valor) {
  if (typeof valor !== 'string' || valor.length > LARGO_URL) return null;
  try {
    const url = new URL(valor.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) return null;
    return url.origin;
  } catch {
    return null;
  }
}

// El valor tal como se guarda si cumple la definición; si no, undefined
function limpiar(definicion, valor) {
  if (valor === null) return definicion.anulable === true ? null : undefined;
  switch (definicion.tipo) {
    case 'booleano': return typeof valor === 'boolean' ? valor : undefined;
    case 'opcion': return definicion.opciones.includes(valor) ? valor : undefined;
    case 'numero': {
      if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < definicion.min || valor > definicion.max) return undefined;
      const pasos = (valor - definicion.min) / definicion.paso;
      return Math.abs(pasos - Math.round(pasos)) < 1e-9 ? valor : undefined;
    }
    case 'texto':
      return typeof valor === 'string' && valor.length > 0 && valor.length <= definicion.max && !/[\r\n]/.test(valor) ? valor : undefined;
    case 'atajo': return revisarAtajo(valor).atajo;
    case 'url': return normalizarUrl(valor) ?? undefined;
    default: return undefined;
  }
}

// Por qué no sirve un valor (para mostrar)
function motivoDeRechazo(definicion, valor) {
  if (definicion.tipo === 'atajo' && typeof valor === 'string') return revisarAtajo(valor).motivo;
  if (definicion.tipo === 'url' && typeof valor === 'string') return 'La dirección del servidor tiene que ser del tipo https://servidor o http://servidor:puerto, sin nada más.';
  return 'Ese valor no sirve para esta preferencia.';
}

// Preferencias con todos los valores iniciales
function preferenciasIniciales() {
  const iniciales = {};
  for (const seccion of SECCIONES) {
    iniciales[seccion] = {};
    for (const [clave, definicion] of Object.entries(ESQUEMA[seccion])) iniciales[seccion][clave] = definicion.inicial;
  }
  return iniciales;
}

// Preferencias válidas a partir de cualquier valor: lo que falta o no sirve vuelve al inicial.
// Si dos acciones quedaron con el mismo atajo, lo conserva la primera.
function normalizarPreferencias(crudo) {
  const c = crudo && typeof crudo === 'object' ? crudo : {};
  const limpias = {};
  const atajosUsados = new Set();
  for (const seccion of SECCIONES) {
    const leidas = c[seccion] && typeof c[seccion] === 'object' ? c[seccion] : {};
    limpias[seccion] = {};
    for (const [clave, definicion] of Object.entries(ESQUEMA[seccion])) {
      const propio = Object.hasOwn(leidas, clave) ? limpiar(definicion, leidas[clave]) : undefined;
      let valor = propio === undefined ? definicion.inicial : propio;
      if (definicion.tipo === 'atajo' && valor !== null) {
        if (atajosUsados.has(valor)) valor = null;
        else atajosUsados.add(valor);
      }
      limpias[seccion][clave] = valor;
    }
  }
  return limpias;
}

// Sección y clave de una ruta "seccion.clave" del esquema; si no existe, la rechaza
function ubicar(ruta) {
  const partes = typeof ruta === 'string' ? ruta.split('.') : [];
  const [seccion, clave] = partes;
  const existe = partes.length === 2 && Object.hasOwn(ESQUEMA, seccion) && Object.hasOwn(ESQUEMA[seccion], clave);
  if (!existe) throw new ErrorDeValidacion('Esa preferencia no existe.');
  return { seccion, clave, definicion: ESQUEMA[seccion][clave] };
}

// Nombre de sección válido (undefined = todas)
function validarSeccion(seccion) {
  if (seccion === undefined || seccion === null) return undefined;
  if (typeof seccion !== 'string' || !Object.hasOwn(ESQUEMA, seccion)) throw new ErrorDeValidacion('Esa sección de preferencias no existe.');
  return seccion;
}

// Rutas cuyo valor difiere entre dos juegos de preferencias: [{ ruta, valor, anterior }]
function diferencias(anteriores, nuevas) {
  const cambios = [];
  for (const seccion of SECCIONES) {
    for (const clave of Object.keys(ESQUEMA[seccion])) {
      if (anteriores[seccion][clave] !== nuevas[seccion][clave]) {
        cambios.push({ ruta: `${seccion}.${clave}`, valor: nuevas[seccion][clave], anterior: anteriores[seccion][clave] });
      }
    }
  }
  return cambios;
}

/**
 * Crea el almacén de preferencias.
 *  iniciales: preferencias leídas del disco
 *  guardar:   async (preferencias) => las guarda en el disco
 *  alCambiar: async (preferencias, cambios) => se llama después de cada cambio, con las rutas que cambiaron
 * Las operaciones corren de a una y en orden.
 */
function crearPreferencias({ iniciales, guardar = async () => {}, alCambiar = async () => {} }) {
  let actuales = normalizarPreferencias(iniciales);
  let cola = Promise.resolve();

  // Ejecuta las operaciones de a una, en el orden en que llegan
  function enCola(tarea) {
    const resultado = cola.then(tarea);
    cola = resultado.catch(() => {});
    return resultado;
  }

  // Pasa a las preferencias nuevas; si nada cambió, no guarda ni avisa
  async function reemplazar(nuevas) {
    const cambios = diferencias(actuales, nuevas);
    if (cambios.length === 0) return;
    actuales = nuevas;
    try {
      await guardar(leer());
    } catch (error) {
      console.warn('MixxMatch: no se pudieron guardar las preferencias', error);
    }
    await alCambiar(leer(), cambios);
  }

  // Copia de las preferencias actuales
  function leer() {
    return normalizarPreferencias(actuales);
  }

  return {
    leer,

    // Valor actual de una preferencia ("seccion.clave")
    valor(ruta) {
      const { seccion, clave } = ubicar(ruta);
      return actuales[seccion][clave];
    },

    // Cambia una preferencia; rechaza las rutas que no existen y los valores que no corresponden
    cambiar: (ruta, valor) => enCola(async () => {
      const { seccion, clave, definicion } = ubicar(ruta);
      const limpio = limpiar(definicion, valor);
      if (limpio === undefined) throw new ErrorDeValidacion(motivoDeRechazo(definicion, valor));
      if (definicion.tipo === 'atajo' && limpio !== null) {
        const repetido = Object.entries(ESQUEMA.atajos).some(([otra, d]) => d.tipo === 'atajo' && otra !== clave && actuales.atajos[otra] === limpio);
        if (repetido) throw new ErrorDeValidacion('Ese atajo ya lo usa otra acción de MixxMatch.');
      }
      await reemplazar({ ...actuales, [seccion]: { ...actuales[seccion], [clave]: limpio } });
    }),

    // Vuelve una sección (o todas) a sus valores iniciales
    restablecer: seccion => enCola(async () => {
      const cual = validarSeccion(seccion);
      const iniciales = preferenciasIniciales();
      await reemplazar(normalizarPreferencias(cual ? { ...actuales, [cual]: iniciales[cual] } : iniciales));
    }),

    // Trae las preferencias de un archivo importado: cambia las que el archivo trae con un valor
    // válido y deja las demás como están
    importar: crudo => enCola(async () => {
      if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) throw new ErrorDeValidacion('El archivo no tiene preferencias de MixxMatch.');
      const nuevas = {};
      for (const seccion of SECCIONES) {
        const traidas = Object.hasOwn(crudo, seccion) && crudo[seccion] && typeof crudo[seccion] === 'object' ? crudo[seccion] : {};
        nuevas[seccion] = {};
        for (const [clave, definicion] of Object.entries(ESQUEMA[seccion])) {
          const limpio = Object.hasOwn(traidas, clave) ? limpiar(definicion, traidas[clave]) : undefined;
          nuevas[seccion][clave] = limpio === undefined ? actuales[seccion][clave] : limpio;
        }
      }
      await reemplazar(normalizarPreferencias(nuevas));
    })
  };
}

module.exports = { ATAJOS, ESQUEMA, preferenciasIniciales, normalizarPreferencias, normalizarUrl, crearPreferencias };
