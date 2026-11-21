// =========================================================================
// MIXXMATCH ESCRITORIO - PROCESO PRINCIPAL (ELECTRON)
// Carga el mismo frontend de la web, construido con `vite build --mode escritorio`, desde el
// protocolo propio app://mixxmatch (así el router y el CORS del backend funcionan igual que en la
// web), con una política de seguridad de contenido (csp.js), y expone el puente nativo por
// preload.js. Además, solo en la app de escritorio:
//  - EQ del sistema (eqSistema.js): perfiles guardados, EQ automático por salida y encendido/apagado.
//  - Ajustes guardados (ajustes.js) y preferencias del usuario (preferencias.js).
//  - Salida de audio: en Windows la informa el ayudante nativo (audioDeWindows.js) al momento, con
//    ID fijo, tipo, si tiene Equalizer APO, formato y volumen; si no está o falla, se pregunta a
//    Chromium cada 2 s.
//  - Dispositivos (controlDeAudio.js): volumen, silencio, salida predeterminada y formato de cada
//    salida, a través del ayudante; el formato nuevo vuelve solo al anterior si no se confirma.
//  - Al volver de la suspensión o desbloquear: salidas, atajos y EQ al día.
//  - Ícono en la bandeja de Windows (bandeja.js): cerrar la ventana la oculta y el EQ sigue andando.
//  - Atajos de teclado globales (encender y apagar el EQ, perfil siguiente y anterior, mostrar la
//    ventana) y arranque con Windows (oculta).
//  - Ventana sin marco: la barra de título la dibuja el frontend y los botones de minimizar,
//    maximizar y cerrar, el sistema, con los colores del tema. Recuerda tamaño, posición y si estaba
//    maximizada (estadoVentana.js).
//  - Mini ventana: una ventana chica, siempre visible, con el perfil que suena (ruta /mini).
//  - Menú del clic derecho en los campos de texto (menuContextual.js).
//  - Enlaces mixxmatch:// (enlaces.js) y archivos de EQ abiertos con la app (archivos.js): llegan
//    por la línea de comandos (argumentos.js) y la ventana los muestra en una vista previa.
//  - Avisos de Windows (notificaciones.js), lista de saltos y botones de la miniatura de la barra
//    de tareas (barraTareas.js).
//  - Registro local de errores (registro.js) y "Copiar diagnóstico" (diagnostico.js).
//  - Aceleración por hardware según las preferencias (se decide antes de arrancar).
//  - Actualizaciones (actualizaciones.js) con electron-updater, solo en la app instalada y con la
//    firma de cada versión verificada antes de descargarla (firmaActualizaciones.js).
// Los pedidos de la ventana se atienden por el puente (puente.js), que valida cada dato.
// =========================================================================

const { app, BrowserWindow, Menu, Notification, clipboard, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, net, powerMonitor, protocol, screen, session, shell } = require('electron');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const equalizerApo = require('./equalizerApo');
const { leerDocumento, crearAlmacen, preferenciaAlArrancar } = require('./ajustes');
const { crearPreferencias } = require('./preferencias');
const { crearControlador } = require('./eqSistema');
const { limpiarDispositivos, desdeChromium, leerLineaAyudante } = require('./salidaDeAudio');
const { rutaAyudante, ayudanteDisponible, iniciarAudioDeWindows } = require('./audioDeWindows');
const { crearControlDeAudio, FRECUENCIAS, BITS } = require('./controlDeAudio');
const { crearBandeja } = require('./bandeja');
const { crearPuente, sinArgumentos, argumentos } = require('./puente');
const validar = require('./validar');
const { crearRegistro } = require('./registro');
const { leerConfigWeb, construirCsp } = require('./csp');
const { ALTO_BARRA, TAMANO_MINIMO, normalizarTema, temaDeArranque, limitesDeArranque, limitesDeMini, estadoParaGuardar } = require('./estadoVentana');
const { plantillaContextual } = require('./menuContextual');
const { PROTOCOLO } = require('./enlaces');
const { ARG_OCULTA, leerArgumentos, soloAcciones } = require('./argumentos');
const { leerArchivoEq } = require('./archivos');
const { avisosDelCambio } = require('./notificaciones');
const { listaDeSaltos, claveDeSaltos, botonesMiniatura } = require('./barraTareas');
const { armarDiagnostico } = require('./diagnostico');
const { crearActualizaciones } = require('./actualizaciones');

const ORIGEN = 'app://mixxmatch';
const CARPETA_WEB = app.isPackaged
  ? path.join(process.resourcesPath, 'app-web')
  : path.join(__dirname, '..', 'frontend', 'dist-escritorio');
// Sin el ayudante nativo, cada cuánto se pregunta cuál es la salida de audio (además del aviso de
// cambio de dispositivos de Chromium)
const INTERVALO_SALIDA_MS = 2000;
// Enlaces y archivos que la ventana todavía no recogió (si se juntan más, se descartan los viejos)
const MAXIMO_PEDIDOS = 10;
// Largos máximos de lo que llega por el puente
const LARGO_ID = 64;
const LARGO_SALIDA = 200;
const LARGO_NOMBRE_EQ = 300;
const LARGO_TEXTO_EQ = 64 * 1024;
const MAXIMO_DISPOSITIVOS = 64;
// Los botones de minimizar, maximizar y cerrar los dibuja el sistema sobre la barra de título propia
// (en macOS son los del sistema, a la izquierda, y no llevan colores)
const BOTONES_CON_COLOR = process.platform !== 'darwin';
// Los botones dejan libre el último píxel de la barra, donde va su línea inferior
const ALTO_BOTONES = ALTO_BARRA - 1;
// Cuánto se espera, después de cargar, a que la ventana avise que ya pintó con el tema del usuario
// antes de mostrarla igual, y cada cuánto se guarda la posición mientras se mueve o cambia de tamaño
const ESPERA_TEMA_MS = 1500;
const ESPERA_GUARDAR_VENTANA_MS = 400;

// Solo para pruebas: carpeta de datos propia y salida de audio simulada (un archivo con una línea
// en el mismo formato JSON que escribe el ayudante nativo)
if (process.env.MIXXMATCH_DATOS_APP) app.setPath('userData', process.env.MIXXMATCH_DATOS_APP);
const SALIDA_PRUEBA = process.env.MIXXMATCH_SALIDA_PRUEBA || null;
// Solo para pruebas y fuera de la app empaquetada: un script de Node que hace de ayudante de audio
// (nativo/ayudanteSimulado.js), para probar Dispositivos sin tocar el audio de la PC
const AYUDANTE_PRUEBA = (!app.isPackaged && process.env.MIXXMATCH_AYUDANTE_PRUEBA) || null;
// Solo para pruebas: archivo que se usa en lugar de preguntar con el diálogo de guardar o de abrir
const ARCHIVO_PRUEBA = process.env.MIXXMATCH_ARCHIVO_PRUEBA || null;
// Solo para pruebas: los avisos se anotan en este archivo (una línea JSON cada uno) en lugar de mostrarse
const AVISOS_PRUEBA = process.env.MIXXMATCH_AVISOS_PRUEBA || null;
// Solo para pruebas y fuera de la app empaquetada: carpeta con los manifiestos de un actualizador
// simulado (pruebas/actualizadorSimulado.js) y la clave pública con la que se verifican
const ACTUALIZACIONES_PRUEBA = (!app.isPackaged && process.env.MIXXMATCH_ACTUALIZACIONES_PRUEBA) || null;
const CLAVE_PRUEBA = (!app.isPackaged && process.env.MIXXMATCH_ACTUALIZACIONES_CLAVE) || null;
// La aceleración por hardware se decide antes de que arranque Electron, con lo guardado en las preferencias
const ACELERACION = preferenciaAlArrancar(path.join(app.getPath('userData'), 'ajustes-escritorio.json'), 'avanzado', 'aceleracion');
if (!ACELERACION) app.disableHardwareAcceleration();
// Tope del archivo de ajustes que se puede importar
const MAXIMO_IMPORTAR_BYTES = 256 * 1024;
// Motor que aplica el EQ a todo el sistema en esta plataforma ('' = ninguno). En las pruebas,
// Equalizer APO es una carpeta cualquiera (MIXXMATCH_APO_CONFIG).
const MOTOR_EQ = process.platform === 'win32' || process.env.MIXXMATCH_APO_CONFIG ? 'equalizer-apo' : '';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

let ventana = null;
// Mini ventana (null si está cerrada)
let mini = null;
let bandeja = null;
let controlador = null;
let almacen = null;
let preferencias = null;
let registro = null;
let csp = construirCsp(null);
// Servidor elegido en las preferencias con el que arrancó la app (null = el del build)
let apiElegida = null;
let saliendo = false;
// Atajos globales que no se pudieron registrar (otro programa ya los usa), por su clave
let atajosFallidos = [];
// Colores del tema que tiene puestos la ventana
let temaActual = null;
// Primera vez que se muestra la ventana (null si ya se mostró o si arrancó oculta) y si al
// mostrarla hay que maximizarla
let mostrarPrimeraVez = null;
let maximizarAlMostrar = false;
// Cómo se detecta la salida de audio: 'windows' (ayudante nativo), 'chromium' (respaldo) o 'prueba'
const DETECCION_SIN_AYUDANTE = SALIDA_PRUEBA || AYUDANTE_PRUEBA ? 'prueba' : 'chromium';
let deteccion = DETECCION_SIN_AYUDANTE;
let audioDeWindows = null;
// Salidas de la última lista del ayudante (los pedidos de Dispositivos solo aceptan estas)
let salidasDelAyudante = [];
// Control de volumen, salida predeterminada y formato (controlDeAudio.js)
let control = null;
// Enlaces y archivos para la ventana (vista previa) y argumentos que llegaron antes de terminar de arrancar
let pedidosPendientes = [];
let argumentosEnEspera = [];
// Último estado del EQ del sistema (para decidir los avisos) y lo último escrito en la lista de saltos
let estadoAnterior = null;
let saltosEscritos = null;
// Íconos de los botones de la miniatura (se cargan al arrancar, solo en Windows)
let iconosMiniatura = null;
// Búsqueda, descarga e instalación de versiones nuevas (actualizaciones.js)
let actualizaciones = null;

// Anota en el registro local, salvo que el usuario lo haya desactivado
function anotar(nivel, origen, mensaje, detalle) {
  if (!registro) return;
  if (preferencias && !preferencias.valor('privacidad.registroLocal')) return;
  registro[nivel](origen, mensaje, detalle);
}

// Deja un aviso en la consola y en el registro local
function avisar(origen, mensaje, detalle) {
  console.warn(`MixxMatch (${origen}):`, mensaje);
  anotar('aviso', origen, mensaje, detalle);
}

// Sirve los archivos del build con la CSP; cualquier otra ruta devuelve index.html (rutas del router de React)
async function servirFrontend(request) {
  const url = new URL(request.url);
  if (url.host !== 'mixxmatch') return new Response('No encontrado', { status: 404 });
  let relativa;
  try {
    relativa = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Pedido inválido', { status: 400 });
  }
  const ruta = path.normalize(path.join(CARPETA_WEB, relativa));
  if (ruta !== CARPETA_WEB && !ruta.startsWith(CARPETA_WEB + path.sep)) return new Response('Prohibido', { status: 403 });
  const esArchivo = fs.existsSync(ruta) && fs.statSync(ruta).isFile();
  const respuesta = await net.fetch(pathToFileURL(esArchivo ? ruta : path.join(CARPETA_WEB, 'index.html')).toString());
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.set('Content-Security-Policy', csp);
  cabeceras.set('X-Content-Type-Options', 'nosniff');
  return new Response(respuesta.body, { status: respuesta.status, headers: cabeceras });
}

// Áreas útiles de las pantallas conectadas, con la principal primero
function pantallas() {
  const principal = screen.getPrimaryDisplay();
  return [principal, ...screen.getAllDisplays().filter(p => p.id !== principal.id)].map(p => p.workArea);
}

// Guarda una parte de lo interno (ventana o tema) si cambió
function guardarInterno(clave, valor) {
  const interno = almacen.leer('interno');
  if (JSON.stringify(interno[clave]) === JSON.stringify(valor)) return;
  almacen.guardar('interno', { ...interno, [clave]: valor })
    .catch(error => avisar('ajustes', 'No se pudieron guardar los ajustes', error && error.message));
}

// Anota dónde está la ventana y si está maximizada (minimizada o en pantalla completa no se anota)
function guardarVentana() {
  if (!ventana || ventana.isDestroyed() || ventana.isMinimized() || ventana.isFullScreen()) return;
  const estado = estadoParaGuardar(ventana.getNormalBounds(), ventana.isMaximized() || maximizarAlMostrar);
  if (estado) guardarInterno('ventana', estado);
}

// Tamaño de la interfaz elegido en las preferencias (1 = 100 %)
const escala = () => preferencias.valor('apariencia.escala') / 100;

// Botones de la barra de título: con los colores del tema y el alto de la barra a la escala elegida
function pintarBotones() {
  if (!BOTONES_CON_COLOR || !temaActual || !ventana || ventana.isDestroyed()) return;
  try {
    ventana.setTitleBarOverlay({ color: temaActual.fondo, symbolColor: temaActual.texto, height: Math.round(ALTO_BOTONES * escala()) });
  } catch (error) {
    avisar('ventana', 'No se pudieron cambiar los botones de la barra de título', error && error.message);
  }
}

// Aplica a la ventana el tamaño de la interfaz elegido
function aplicarEscala() {
  if (!ventana || ventana.isDestroyed()) return;
  ventana.webContents.setZoomFactor(escala());
  pintarBotones();
}

// Pinta el fondo de la ventana y los botones de la barra de título con los colores del tema, y los
// recuerda para abrir igual la próxima vez
function aplicarTema(tema) {
  temaActual = tema;
  if (ventana && !ventana.isDestroyed()) {
    ventana.setBackgroundColor(tema.fondo);
    pintarBotones();
  }
  if (mini && !mini.isDestroyed()) mini.setBackgroundColor(tema.fondo);
  guardarInterno('tema', tema);
  // La ventana ya pintó con el tema: se puede mostrar sin destello
  if (mostrarPrimeraVez) mostrarPrimeraVez();
}

// Ventana principal: carga app://mixxmatch/ con el preload y sin acceso a Node. No tiene marco: la
// barra de título es del frontend. Abre donde estaba la última vez y con los colores del último tema.
// Con el ícono de la bandeja, cerrarla solo la oculta (el EQ automático y el atajo siguen andando).
function crearVentana(oculta) {
  const interno = almacen.leer('interno');
  const tema = temaDeArranque(interno.tema, nativeTheme.shouldUseDarkColors);
  temaActual = tema;
  const { maximizada, ...limites } = limitesDeArranque(interno.ventana, pantallas());
  maximizarAlMostrar = maximizada;

  ventana = new BrowserWindow({
    ...limites,
    minWidth: TAMANO_MINIMO.ancho,
    minHeight: TAMANO_MINIMO.alto,
    title: 'MixxMatch',
    icon: path.join(__dirname, 'recursos', 'icono.png'),
    backgroundColor: tema.fondo,
    titleBarStyle: 'hidden',
    titleBarOverlay: BOTONES_CON_COLOR ? { color: tema.fondo, symbolColor: tema.texto, height: Math.round(ALTO_BOTONES * escala()) } : true,
    show: false,
    webPreferences: opcionesDePagina()
  });

  // Se muestra cuando la página avisa que ya pintó con el tema (aplicarTema) o, si ese aviso no
  // llega, un momento después de cargar
  const estaVentana = ventana;
  mostrarPrimeraVez = oculta ? null : () => {
    mostrarPrimeraVez = null;
    if (estaVentana.isDestroyed() || estaVentana.isVisible()) return;
    if (maximizarAlMostrar) estaVentana.maximize();
    maximizarAlMostrar = false;
    estaVentana.show();
  };
  ventana.webContents.once('did-finish-load', () => setTimeout(() => { if (mostrarPrimeraVez) mostrarPrimeraVez(); }, ESPERA_TEMA_MS));
  ventana.webContents.on('did-finish-load', aplicarEscala);
  ventana.webContents.once('did-fail-load', () => { if (mostrarPrimeraVez) mostrarPrimeraVez(); });

  // Mientras se mueve o cambia de tamaño, la posición se guarda cuando se queda quieta
  let esperaGuardar = null;
  const guardarLuego = () => {
    clearTimeout(esperaGuardar);
    esperaGuardar = setTimeout(guardarVentana, ESPERA_GUARDAR_VENTANA_MS);
  };
  for (const evento of ['resize', 'move', 'maximize', 'unmaximize']) ventana.on(evento, guardarLuego);
  // Windows pierde los botones de la miniatura al ocultar la ventana: se vuelven a poner al mostrarla
  ventana.on('show', () => { if (estadoAnterior) actualizarMiniatura(estadoAnterior); });

  ventana.on('close', evento => {
    clearTimeout(esperaGuardar);
    guardarVentana();
    if (saliendo) return;
    // Sin bandeja, o si el usuario eligió salir al cerrar, cerrar la ventana cierra la app
    if (!bandeja || preferencias.valor('general.alCerrar') === 'salir') {
      if (confirmarSalida()) saliendo = true;
      else evento.preventDefault();
      return;
    }
    evento.preventDefault();
    ventana.hide();
    avisarBandejaUnaVez();
  });
  // Al apagar o cerrar la sesión de Windows la ventana se cierra de verdad (si no, frenaría el apagado)
  ventana.on('query-session-end', () => { saliendo = true; });
  ventana.on('session-end', () => { saliendo = true; });
  ventana.on('closed', () => {
    ventana = null;
    // Si la ventana principal se cerró de verdad, la app termina (aunque quede la mini ventana)
    if (saliendo || !bandeja) app.quit();
  });
  ventana.loadURL(`${ORIGEN}/`);
}

// Opciones comunes de las páginas de la app: sin acceso a Node y con el puente del preload
function opcionesDePagina() {
  return {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    additionalArguments: [`--mixxmatch-version=${app.getVersion()}`, `--mixxmatch-motor-eq=${MOTOR_EQ}`, `--mixxmatch-api=${apiElegida || ''}`]
  };
}

// Abre la mini ventana (o la trae al frente): chica, sin marco, siempre visible y fuera de la barra
// de tareas. Recuerda dónde quedó.
function abrirMini() {
  if (mini && !mini.isDestroyed()) {
    mini.show();
    return;
  }
  const tema = temaActual || temaDeArranque(almacen.leer('interno').tema, nativeTheme.shouldUseDarkColors);
  mini = new BrowserWindow({
    ...limitesDeMini(almacen.leer('interno').mini, pantallas()),
    title: 'MixxMatch',
    icon: path.join(__dirname, 'recursos', 'icono.png'),
    backgroundColor: tema.fondo,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: opcionesDePagina()
  });
  const estaMini = mini;
  mini.once('ready-to-show', () => {
    if (estaMini.isDestroyed()) return;
    estaMini.show();
    // Algunos gestores de ventanas solo respetan "siempre visible" con la ventana ya mostrada
    estaMini.setAlwaysOnTop(true, 'floating');
  });
  // Su lugar se guarda cuando se queda quieta y al cerrarla
  const guardarLugar = () => {
    if (estaMini.isDestroyed()) return;
    const { x, y } = estaMini.getBounds();
    guardarInterno('mini', { x: Math.round(x), y: Math.round(y) });
  };
  let esperaLugar = null;
  mini.on('move', () => {
    clearTimeout(esperaLugar);
    esperaLugar = setTimeout(guardarLugar, ESPERA_GUARDAR_VENTANA_MS);
  });
  mini.on('close', () => {
    clearTimeout(esperaLugar);
    guardarLugar();
  });
  mini.on('closed', () => {
    if (mini === estaMini) mini = null;
    if (controlador) controlador.notificar();
  });
  mini.loadURL(`${ORIGEN}/mini`);
  controlador.notificar();
}

// Cierra la mini ventana
function cerrarMini() {
  if (mini && !mini.isDestroyed()) mini.close();
}

// Atajo y bandeja: abre la mini ventana o, si está abierta, la cierra
function alternarMini() {
  if (mini && !mini.isDestroyed()) cerrarMini();
  else abrirMini();
}

// Muestra la ventana (la crea si no existe)
function mostrarVentana() {
  if (!ventana) return crearVentana(false);
  mostrarPrimeraVez = null;
  if (ventana.isMinimized()) ventana.restore();
  if (maximizarAlMostrar) ventana.maximize();
  maximizarAlMostrar = false;
  ventana.show();
  ventana.focus();
}

// Si el usuario pidió confirmar antes de salir, pregunta; true = se puede salir
function confirmarSalida() {
  if (!preferencias.valor('general.confirmarSalir')) return true;
  const opciones = {
    type: 'question',
    buttons: ['Salir', 'Cancelar'],
    defaultId: 1,
    cancelId: 1,
    title: 'MixxMatch',
    message: '¿Salir de MixxMatch?',
    detail: 'El EQ que está sonando sigue aplicado, pero el EQ automático por salida y los atajos dejan de funcionar hasta que vuelvas a abrir la app.'
  };
  const visible = ventana && !ventana.isDestroyed() && ventana.isVisible();
  return (visible ? dialog.showMessageBoxSync(ventana, opciones) : dialog.showMessageBoxSync(opciones)) === 0;
}

// Sale de la app (desde la bandeja), preguntando antes si el usuario lo pidió
function salir() {
  if (!confirmarSalida()) return;
  saliendo = true;
  app.quit();
}

// La primera vez que se oculta la ventana, explica que la app sigue en la bandeja
function avisarBandejaUnaVez() {
  if (!bandeja || almacen.leer('interno').avisoBandeja) return;
  bandeja.aviso('MixxMatch sigue en la bandeja', 'El EQ sigue funcionando. Para salir, hacé clic derecho en el ícono y elegí Salir.');
  almacen.guardar('interno', { avisoBandeja: true }).catch(error => avisar('ajustes', 'No se pudieron guardar los ajustes', error.message));
}

// Qué hace cada atajo global de las preferencias (atajos.<clave>)
const ACCIONES_DE_ATAJO = {
  alternarEq: () => controlador.alternar(),
  perfilSiguiente: () => controlador.rotar(1),
  perfilAnterior: () => controlador.rotar(-1),
  mostrarVentana: () => mostrarVentana(),
  miniVentana: () => alternarMini()
};

// Registra los atajos globales elegidos (null = sin atajo) y anota los que no se pudieron
// registrar porque otro programa ya los usa
function registrarAtajos() {
  globalShortcut.unregisterAll();
  atajosFallidos = [];
  for (const [clave, accion] of Object.entries(ACCIONES_DE_ATAJO)) {
    const acelerador = preferencias.valor(`atajos.${clave}`);
    if (!acelerador) continue;
    let registrado = false;
    try {
      registrado = globalShortcut.register(acelerador, () => { Promise.resolve().then(accion).catch(() => {}); });
    } catch {
      registrado = false;
    }
    if (!registrado) atajosFallidos.push(clave);
  }
}

// Arrancar con Windows: solo con la app empaquetada (en desarrollo arrancaría Electron solo)
const arranqueDisponible = () => process.platform === 'win32' && app.isPackaged;
const arrancaConSistema = () => arranqueDisponible() && app.getLoginItemSettings({ args: [ARG_OCULTA] }).openAtLogin;

// Lo que main.js agrega al estado del EQ del sistema
function estadoDeLaApp() {
  return {
    atajo: preferencias.valor('atajos.alternarEq'),
    atajoRegistrado: Boolean(preferencias.valor('atajos.alternarEq')) && !atajosFallidos.includes('alternarEq'),
    atajosFallidos: [...atajosFallidos],
    arranqueDisponible: arranqueDisponible(),
    arrancarConSistema: arrancaConSistema(),
    bandeja: Boolean(bandeja),
    miniAbierta: Boolean(mini && !mini.isDestroyed()),
    // El primer arranque se ofrece hasta que se completa o se omite; no lo ve quien ya tiene perfiles
    // guardados (venía usando la app) ni quien está en un sistema sin motor de EQ
    primerArranquePendiente: MOTOR_EQ !== '' && !almacen.leer('interno').primerArranqueHecho && controlador.leer().perfiles.length === 0,
    deteccion,
    // Qué se puede controlar de las salidas y el cambio de formato que espera confirmación
    audio: control.estado(),
    // Versiones nuevas: si esta copia las busca, en qué quedó la última búsqueda y la descarga
    actualizaciones: actualizaciones ? actualizaciones.estado() : null
  };
}

// Manda un aviso a todas las ventanas de la app
function difundir(canal, datos) {
  for (const abierta of BrowserWindow.getAllWindows()) {
    if (!abierta.isDestroyed()) abierta.webContents.send(canal, datos);
  }
}

// Manda el estado nuevo a las ventanas, a la bandeja y a la barra de tareas, y avisa lo que cambió solo
function publicarEstado(estado) {
  if (bandeja) bandeja.actualizar(estado);
  difundir('app:estado', estado);
  avisarCambios(estadoAnterior, estado);
  estadoAnterior = estado;
  actualizarBarraDeTareas(estado);
}

// Muestra un aviso de Windows (por el ícono de la bandeja; sin bandeja, una notificación del
// sistema). En las pruebas se anota en un archivo.
function mostrarAviso({ clave, titulo, texto }) {
  const conSonido = preferencias.valor('notificaciones.sonido');
  if (AVISOS_PRUEBA) {
    fs.promises.appendFile(AVISOS_PRUEBA, `${JSON.stringify({ clave, titulo, texto, conSonido })}\n`).catch(() => {});
    return;
  }
  if (bandeja) {
    bandeja.aviso(titulo, texto, { conSonido });
    return;
  }
  if (!Notification.isSupported()) return;
  const aviso = new Notification({ title: titulo, body: texto, silent: !conSonido, icon: path.join(__dirname, 'recursos', 'icono.png') });
  aviso.on('click', () => mostrarVentana());
  aviso.show();
}

// Avisa lo que cambió sin que el usuario lo esté mirando: con la ventana al frente, ya lo ve en la app
function avisarCambios(anterior, nuevo) {
  if (ventana && !ventana.isDestroyed() && ventana.isVisible() && ventana.isFocused()) return;
  const opciones = {
    cambioSalida: preferencias.valor('notificaciones.cambioSalida'),
    perfilAutomatico: preferencias.valor('notificaciones.perfilAutomatico'),
    errores: preferencias.valor('notificaciones.errores')
  };
  for (const aviso of avisosDelCambio(anterior, nuevo, opciones)) mostrarAviso(aviso);
}

// Acciones de los botones de la miniatura
const ACCIONES_MINIATURA = {
  anterior: () => { controlador.rotar(-1).catch(() => {}); },
  alternar: () => { controlador.alternar().catch(() => {}); },
  siguiente: () => { controlador.rotar(1).catch(() => {}); }
};

// Botones de la miniatura de la ventana (solo Windows y con la ventana a la vista)
function actualizarMiniatura(estado) {
  if (!iconosMiniatura || !ventana || ventana.isDestroyed() || !ventana.isVisible()) return;
  try {
    if (!ventana.setThumbarButtons(botonesMiniatura(estado, iconosMiniatura, ACCIONES_MINIATURA))) {
      avisar('barra de tareas', 'Windows no aceptó los botones de la miniatura.');
    }
  } catch (error) {
    avisar('barra de tareas', 'No se pudieron poner los botones de la miniatura', error && error.message);
  }
}

// Lista de saltos (con la app empaquetada para Windows: sus ítems abren el ejecutable) y botones de
// la miniatura. La lista se escribe solo si cambiaron los perfiles recientes.
function actualizarBarraDeTareas(estado) {
  if (process.platform !== 'win32') return;
  actualizarMiniatura(estado);
  if (!app.isPackaged) return;
  const clave = claveDeSaltos(estado);
  if (clave === saltosEscritos) return;
  saltosEscritos = clave;
  try {
    let resultado = app.setJumpList(listaDeSaltos(estado, process.execPath));
    // Si el usuario apagó los elementos recientes de Windows, no se permiten categorías propias
    if (resultado === 'customCategoryAccessDeniedError') resultado = app.setJumpList(listaDeSaltos(estado, process.execPath, { conRecientes: false }));
    if (resultado !== 'ok') avisar('barra de tareas', `No se pudo armar la lista de saltos (${resultado}).`);
  } catch (error) {
    avisar('barra de tareas', 'No se pudo armar la lista de saltos', error && error.message);
  }
}

// Deja un enlace o un archivo para la ventana y la trae al frente; la ventana lo recoge con
// abrir:pendientes (al cargar o al recibir el aviso)
function entregarPedido(pedido) {
  pedidosPendientes = [...pedidosPendientes, pedido].slice(-MAXIMO_PEDIDOS);
  // Si la ventana recién se abre, se muestra sola cuando termina de pintar
  if (!mostrarPrimeraVez) mostrarVentana();
  if (ventana && !ventana.isDestroyed()) ventana.webContents.send('abrir:hay-pedidos');
}

// Atiende la línea de comandos (al arrancar o desde una segunda instancia). Devuelve lo leído.
function atenderArgumentos(argv) {
  const leidos = leerArgumentos(argv);
  if (leidos.descartados > 0) avisar('argumentos', 'Se descartó un enlace o un perfil que no tiene la forma esperada.');
  // Lista de saltos: solo perfiles guardados
  if (leidos.perfil !== undefined) {
    if (leidos.perfil === null || controlador.leer().perfiles.some(p => p.id === leidos.perfil)) {
      controlador.usarPerfil(leidos.perfil).catch(error => avisar('barra de tareas', error && error.message));
    } else {
      avisar('barra de tareas', 'La lista de saltos pidió un perfil que ya no está guardado.');
    }
  }
  if (leidos.alternar) controlador.alternar().catch(error => avisar('barra de tareas', error && error.message));
  if (leidos.enlace) entregarPedido(leidos.enlace);
  if (leidos.archivo) {
    leerArchivoEq(leidos.archivo)
      .then(archivo => entregarPedido({ tipo: 'archivo', ...archivo }))
      .catch(error => entregarPedido({ tipo: 'error', mensaje: error.message }));
  }
  return leidos;
}

// Otra instancia (el usuario la abrió de nuevo, un enlace, un archivo o la lista de saltos): lo que
// pide se hace acá. Las acciones de la lista de saltos no muestran la ventana.
function alAbrirOtraVez(argv) {
  if (!controlador) {
    argumentosEnEspera.push(argv);
    return;
  }
  const leidos = atenderArgumentos(argv);
  if (!soloAcciones(leidos) && !leidos.enlace && !leidos.archivo) mostrarVentana();
}

// La app se registra para abrir los enlaces mixxmatch:// (solo la app empaquetada para Windows, para
// el usuario). Si ya estaba registrada con este programa, no se toca.
function registrarProtocolo() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    if (!app.isDefaultProtocolClient(PROTOCOLO)) app.setAsDefaultProtocolClient(PROTOCOLO);
  } catch (error) {
    avisar('enlaces', 'No se pudo registrar el protocolo mixxmatch://', error && error.message);
  }
}

// Texto de "Copiar diagnóstico"
async function textoDiagnostico() {
  let gpu = null;
  try {
    gpu = app.getGPUFeatureStatus().gpu_compositing || null;
  } catch {
    gpu = null;
  }
  return armarDiagnostico({
    app: { version: app.getVersion(), electron: process.versions.electron, chromium: process.versions.chrome, empaquetada: app.isPackaged },
    sistema: { plataforma: { win32: 'Windows', darwin: 'macOS' }[process.platform] || 'Linux', version: typeof os.version === 'function' ? `${os.version()} (${os.release()})` : os.release(), arquitectura: process.arch },
    aceleracion: { activada: ACELERACION, gpu },
    estado: await controlador.estado(),
    errores: registro ? registro.ultimas(40).filter(r => r.nivel !== 'info') : [],
    registroActivo: preferencias.valor('privacidad.registroLocal')
  });
}

// Aplica una preferencia que cambió (desde la ventana o la bandeja) y avisa el estado nuevo
async function aplicarPreferencias(actuales, cambios) {
  if (cambios.some(c => c.ruta.startsWith('atajos.'))) registrarAtajos();
  if (cambios.some(c => c.ruta === 'apariencia.escala')) aplicarEscala();
  const rutasActualizaciones = cambios.map(c => c.ruta).filter(r => r.startsWith('actualizaciones.'));
  if (rutasActualizaciones.length > 0 && actualizaciones) actualizaciones.alCambiarPreferencias(rutasActualizaciones);
  // Al activar el EQ automático, lo que suena queda asociado a la salida actual
  if (cambios.some(c => c.ruta === 'audio.eqAutomatico' && c.valor === true)) await controlador.asociarSalidaActual();
  await controlador.notificar();
  difundir('preferencias:cambio', actuales);
}

// Opciones del EQ del sistema que se cambian desde la ventana o la bandeja
async function configurar(opciones) {
  const o = opciones && typeof opciones === 'object' ? opciones : {};
  if (typeof o.arrancarConSistema === 'boolean') {
    if (!arranqueDisponible()) throw new Error('Arrancar con Windows solo está disponible en la app para Windows.');
    app.setLoginItemSettings({ openAtLogin: o.arrancarConSistema, args: [ARG_OCULTA] });
  }
  if (typeof o.eqAutomatico === 'boolean') await preferencias.cambiar('audio.eqAutomatico', o.eqAutomatico);
  if ('atajo' in o) await preferencias.cambiar('atajos.alternarEq', o.atajo);
  await controlador.notificar();
}

// Pregunta cuál es la salida de audio cuando no está el ayudante nativo (en pruebas, la lee del
// archivo de MIXXMATCH_SALIDA_PRUEBA)
function consultarSalida() {
  if (SALIDA_PRUEBA) {
    fs.promises.readFile(SALIDA_PRUEBA, 'utf8')
      .then(texto => {
        const mensaje = leerLineaAyudante(texto.trim());
        if (mensaje && mensaje.tipo === 'estado') return controlador.cambioDeSalida(mensaje.actual, mensaje.conectadas);
      })
      .catch(() => {});
    return;
  }
  if (deteccion === 'chromium' && ventana && !ventana.isDestroyed()) ventana.webContents.send('salida:consultar');
}

// En Windows abre el ayudante nativo; si no está o falla varias veces, queda la detección por
// Chromium. En las pruebas puede abrir el ayudante simulado.
function iniciarDeteccionDeSalida() {
  const ruta = rutaAyudante(app.isPackaged, process.resourcesPath);
  let opciones = null;
  if (AYUDANTE_PRUEBA) {
    opciones = { ruta: process.execPath, argumentos: [AYUDANTE_PRUEBA], entorno: { ELECTRON_RUN_AS_NODE: '1' } };
  } else if (!SALIDA_PRUEBA && ayudanteDisponible(ruta)) {
    opciones = { ruta };
    deteccion = 'windows';
  }
  if (opciones) {
    audioDeWindows = iniciarAudioDeWindows({
      ...opciones,
      alEstado: ({ actual, conectadas, cambios, motivoCambios }) => {
        salidasDelAyudante = conectadas;
        control.capacidades(cambios, motivoCambios);
        controlador.cambioDeSalida(actual, conectadas).catch(() => {});
      },
      alError: mensaje => avisar('audio de Windows', mensaje),
      alRendirse: () => {
        deteccion = DETECCION_SIN_AYUDANTE;
        audioDeWindows = null;
        salidasDelAyudante = [];
        avisar('audio de Windows', 'El ayudante de audio se cerró varias veces: se pasa a la detección básica.');
        controlador.notificar();
      }
    });
  }
  setInterval(consultarSalida, INTERVALO_SALIDA_MS);
}

// Al volver de la suspensión o desbloquear la PC: se vuelven a leer las salidas (los avisos de
// Windows pudieron perderse), se registran de nuevo los atajos y, si Equalizer APO no tiene lo que
// tiene que sonar, se vuelve a escribir
function alVolverDelSistema() {
  if (audioDeWindows) audioDeWindows.pedirEstado();
  else consultarSalida();
  registrarAtajos();
  controlador.reaplicar()
    .then(escribio => { if (escribio) anotar('info', 'eq del sistema', 'Al volver de la suspensión se volvió a escribir el EQ en Equalizer APO.'); })
    .catch(() => {});
  controlador.notificar();
}

// Seguridad: la ventana solo navega dentro de la app, los links externos se abren en el navegador
// y no se puede incrustar otra página
app.on('web-contents-created', (_evento, contenido) => {
  contenido.on('will-navigate', (evento, url) => {
    if (!url.startsWith(`${ORIGEN}/`)) {
      evento.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
  contenido.on('will-attach-webview', evento => evento.preventDefault());
  // Clic derecho: cortar, copiar y pegar en los campos de texto
  contenido.on('context-menu', (_evento, datos) => {
    const plantilla = plantillaContextual(datos);
    if (plantilla.length > 0) Menu.buildFromTemplate(plantilla).popup();
  });
  contenido.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
});

// Solo se atienden pedidos del frontend propio
function desdeLaApp(evento) {
  return Boolean(evento.senderFrame && evento.senderFrame.url.startsWith(`${ORIGEN}/`));
}

// Registra en el puente los pedidos que atiende el proceso principal, cada uno con su validación
function registrarPuente() {
  const puente = crearPuente({
    registrar: (canal, manejador) => ipcMain.handle(canal, manejador),
    escuchar: (canal, manejador) => ipcMain.on(canal, manejador),
    origenValido: desdeLaApp,
    alError: (canal, error) => avisar('puente', `${canal}: ${error && error.message}`)
  });
  const idPerfil = valor => validar.texto(valor, { nombre: 'El perfil', max: LARGO_ID });
  const idPerfilOpcional = valor => validar.idOpcional(valor, { nombre: 'El perfil', max: LARGO_ID });
  const idSalida = valor => validar.texto(valor, { nombre: 'La salida de audio', max: LARGO_SALIDA });

  // EQ del sistema
  puente.atender('eq-sistema:estado', sinArgumentos, () => equalizerApo.estado());
  puente.atender('eq-sistema:aplicar',
    argumentos(
      texto => validar.texto(texto, { nombre: 'El EQ', max: LARGO_TEXTO_EQ }),
      nombre => validar.textoOpcional(nombre, { nombre: 'El nombre del perfil', max: LARGO_NOMBRE_EQ, permitirVacio: true })
    ),
    (texto, nombre) => controlador.aplicarTexto(texto, nombre));
  puente.atender('eq-sistema:quitar', sinArgumentos, () => controlador.usarPerfil(null));
  puente.atender('eq-sistema:texto-perfil', argumentos(idPerfil), id => {
    const perfil = controlador.textoDePerfil(id);
    if (!perfil) throw new Error('Ese perfil ya no está guardado en la app.');
    return perfil;
  });
  puente.atender('app:estado', sinArgumentos, () => controlador.estado());
  puente.atender('app:usar-perfil', argumentos(idPerfilOpcional), id => controlador.usarPerfil(id));
  puente.atender('app:encender', argumentos(valor => validar.booleano(valor, 'El encendido')), encendido => controlador.encender(encendido));
  puente.atender('app:borrar-perfil', argumentos(idPerfil), id => controlador.borrarPerfil(id));
  puente.atender('app:asignar', argumentos(idSalida, idPerfilOpcional), (salida, id) => controlador.asignar(salida, id));
  puente.atender('app:configurar',
    argumentos(opciones => {
      const o = validar.objeto(opciones, ['eqAutomatico', 'atajo', 'arrancarConSistema'], 'Las opciones');
      if ('eqAutomatico' in o) validar.booleano(o.eqAutomatico, 'El EQ automático');
      if ('arrancarConSistema' in o) validar.booleano(o.arrancarConSistema, 'Arrancar con Windows');
      if ('atajo' in o && o.atajo !== null) validar.texto(o.atajo, { nombre: 'El atajo', max: 40 });
      return o;
    }),
    opciones => configurar(opciones));

  // Preferencias: el valor lo valida el esquema (preferencias.js) según la preferencia
  puente.atender('preferencias:leer', sinArgumentos, () => preferencias.leer());
  puente.atender('preferencias:cambiar',
    argumentos(
      ruta => validar.texto(ruta, { nombre: 'La preferencia', max: 80 }),
      valor => {
        if (valor !== null && !['boolean', 'number', 'string'].includes(typeof valor)) throw new validar.ErrorDeValidacion('Ese valor no sirve para una preferencia.');
        return typeof valor === 'string' ? validar.texto(valor, { nombre: 'El valor', max: 300, permitirVacio: true }) : valor;
      }
    ),
    (ruta, valor) => preferencias.cambiar(ruta, valor));
  puente.atender('preferencias:restablecer',
    argumentos(seccion => validar.textoOpcional(seccion, { nombre: 'La sección', max: 40 })),
    seccion => preferencias.restablecer(seccion));

  puente.atender('preferencias:exportar', sinArgumentos, () => exportarPreferencias());
  puente.atender('preferencias:importar', sinArgumentos, () => importarPreferencias());

  // Sistema: datos de la app para "Acerca de", abrir sus carpetas y reiniciarla
  puente.atender('sistema:info', sinArgumentos, () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    carpetaDatos: app.getPath('userData'),
    carpetaRegistros: carpetaDe('registros'),
    apiUrl: apiElegida || leerConfigWeb(CARPETA_WEB).apiUrl || null,
    // Con qué aceleración por hardware arrancó (la preferencia nueva se aplica al reiniciar)
    aceleracion: ACELERACION
  }));
  puente.atender('sistema:abrir-carpeta',
    argumentos(cual => validar.opcion(cual, ['datos', 'registros'], 'La carpeta')),
    async cual => {
      const carpeta = carpetaDe(cual);
      await fs.promises.mkdir(carpeta, { recursive: true });
      const error = await shell.openPath(carpeta);
      if (error) throw new Error('No se pudo abrir la carpeta.');
    });
  puente.atender('sistema:primer-arranque',
    argumentos(hecho => validar.booleano(hecho, 'El primer arranque')),
    async hecho => {
      guardarInterno('primerArranqueHecho', hecho);
      await controlador.notificar();
    });
  puente.atender('sistema:abrir-configurador', sinArgumentos, async () => {
    // La ruta sale del registro de Windows: de la ventana no llega nada
    const ruta = await equalizerApo.rutaConfigurador();
    if (!ruta) throw new Error('No encontramos el programa de Equalizer APO para elegir las salidas. Abrilo desde el menú Inicio de Windows.');
    const error = await shell.openPath(ruta);
    if (error) throw new Error('Windows no pudo abrir el programa de Equalizer APO. Abrilo desde el menú Inicio.');
  });
  puente.atender('sistema:reiniciar', sinArgumentos, () => {
    app.relaunch();
    saliendo = true;
    app.quit();
  });
  // Configuración de sonido de Windows (dirección fija)
  puente.atender('sistema:abrir-sonido', sinArgumentos, async () => {
    if (process.platform !== 'win32') throw new Error('La configuración de sonido solo se abre desde la app para Windows.');
    await shell.openExternal('ms-settings:sound');
  });

  // Salidas de audio (Dispositivos): controlDeAudio.js comprueba además que la salida esté en la
  // última lista del ayudante y que Windows deje hacer cada cambio
  const volumen = valor => validar.entero(valor, { nombre: 'El volumen', min: 0, max: 100 });
  puente.atender('audio:formatos', argumentos(idSalida), id => control.formatos(id));
  puente.atender('audio:exclusivo', argumentos(idSalida), id => control.exclusivo(id));
  puente.atender('audio:volumen', argumentos(idSalida, volumen), (id, valor) => control.volumen(id, valor));
  puente.atender('audio:silenciar', argumentos(idSalida, valor => validar.booleano(valor, 'El silencio')), (id, valor) => control.silenciar(id, valor));
  puente.atender('audio:predeterminar', argumentos(idSalida), id => control.predeterminar(id));
  puente.atender('audio:formato',
    argumentos(idSalida, hz => validar.opcion(hz, FRECUENCIAS, 'La frecuencia'), bits => validar.opcion(bits, BITS, 'La cantidad de bits')),
    (id, hz, bits) => control.cambiarFormato(id, hz, bits));
  puente.atender('audio:confirmar-formato', sinArgumentos, () => control.confirmarFormato());
  puente.atender('audio:deshacer-formato', sinArgumentos, () => control.deshacerFormato());
  puente.atender('audio:escanear', sinArgumentos, async () => {
    if (audioDeWindows) await control.escanear();
    else consultarSalida();
    await controlador.notificar();
  });

  // Mini ventana y ventana principal
  puente.atender('ventana:abrir-mini', sinArgumentos, () => { abrirMini(); });
  puente.atender('ventana:cerrar-mini', sinArgumentos, () => { cerrarMini(); });
  puente.atender('ventana:mostrar-principal', sinArgumentos, () => { mostrarVentana(); });

  // Ventana: colores del tema para el fondo y los botones de la barra de título
  puente.atender('ventana:tema',
    argumentos(colores => {
      const tema = normalizarTema(validar.objeto(colores, ['fondo', 'texto'], 'Los colores'));
      if (!tema) throw new validar.ErrorDeValidacion('Los colores de la ventana tienen que ser del tipo #rrggbb.');
      return tema;
    }),
    tema => { aplicarTema(tema); });

  // Errores de la ventana: quedan en el registro local
  puente.atender('diagnostico:error',
    argumentos(informe => {
      const i = validar.objeto(informe, ['origen', 'mensaje', 'pila'], 'El informe');
      return {
        origen: validar.opcion(i.origen, ['pantalla', 'ruta', 'ventana', 'promesa'], 'El origen'),
        mensaje: validar.texto(i.mensaje, { nombre: 'El mensaje', max: 500 }),
        pila: validar.textoOpcional(i.pila, { nombre: 'El detalle', max: 4000, permitirVacio: true })
      };
    }),
    ({ origen, mensaje, pila }) => { anotar('error', `ventana:${origen}`, mensaje, pila); });

  // "Copiar diagnóstico": el texto queda en el portapapeles y se devuelve para mostrarlo
  puente.atender('diagnostico:copiar', sinArgumentos, async () => {
    const texto = await textoDiagnostico();
    clipboard.writeText(texto);
    return texto;
  });

  // Enlaces y archivos que esperan a la ventana: se entregan una sola vez
  // Actualizaciones: buscar, descargar la versión verificada e instalarla (cierra la app y la vuelve a abrir)
  puente.atender('actualizaciones:buscar', sinArgumentos, () => actualizaciones.buscar());
  puente.atender('actualizaciones:descargar', sinArgumentos, () => actualizaciones.descargar());
  puente.atender('actualizaciones:instalar', sinArgumentos, () => { actualizaciones.instalar(); });

  puente.atender('abrir:pendientes', sinArgumentos, () => {
    const lista = pedidosPendientes;
    pedidosPendientes = [];
    return lista;
  });

  // preload.js avisa qué salidas de audio hay (al cargar, cuando cambian y cuando se le pregunta);
  // solo se usa si no está el ayudante nativo
  puente.alAviso('salida:dispositivos',
    argumentos(lista => {
      if (!Array.isArray(lista) || lista.length > MAXIMO_DISPOSITIVOS) throw new validar.ErrorDeValidacion('La lista de salidas de audio no tiene la forma esperada.');
      return lista;
    }),
    lista => {
      if (deteccion !== 'chromium') return;
      const { actual, conectadas } = desdeChromium(limpiarDispositivos(lista));
      return controlador.cambioDeSalida(actual, conectadas);
    });
}

// Carpetas de la app que se pueden abrir desde Configuración (rutas fijas, no llegan de la ventana)
function carpetaDe(cual) {
  return cual === 'registros' ? path.join(app.getPath('userData'), 'registros') : app.getPath('userData');
}

// Guarda las preferencias en un archivo que elige el usuario. Devuelve false si canceló.
async function exportarPreferencias() {
  let destino = ARCHIVO_PRUEBA;
  if (!destino) {
    const opciones = {
      title: 'Exportar los ajustes de MixxMatch',
      defaultPath: path.join(app.getPath('documents'), 'mixxmatch-ajustes.json'),
      filters: [{ name: 'Ajustes de MixxMatch', extensions: ['json'] }]
    };
    const elegido = ventana && !ventana.isDestroyed() ? await dialog.showSaveDialog(ventana, opciones) : await dialog.showSaveDialog(opciones);
    if (elegido.canceled || !elegido.filePath) return false;
    destino = elegido.filePath;
  }
  const contenido = { app: 'MixxMatch', tipo: 'preferencias', version: 1, exportado: new Date().toISOString(), preferencias: preferencias.leer() };
  await fs.promises.writeFile(destino, JSON.stringify(contenido, null, 2), 'utf8');
  return true;
}

// Trae las preferencias de un archivo que elige el usuario: se valida entero y lo que no sirve se
// descarta. Devuelve false si canceló.
async function importarPreferencias() {
  let origen = ARCHIVO_PRUEBA;
  if (!origen) {
    const opciones = {
      title: 'Importar ajustes de MixxMatch',
      properties: ['openFile'],
      filters: [{ name: 'Ajustes de MixxMatch', extensions: ['json'] }]
    };
    const elegido = ventana && !ventana.isDestroyed() ? await dialog.showOpenDialog(ventana, opciones) : await dialog.showOpenDialog(opciones);
    if (elegido.canceled || elegido.filePaths.length === 0) return false;
    origen = elegido.filePaths[0];
  }
  const noSirve = () => new validar.ErrorDeValidacion('Ese archivo no es un respaldo de ajustes de MixxMatch.');
  let leido;
  try {
    const datos = await fs.promises.stat(origen);
    if (!datos.isFile() || datos.size > MAXIMO_IMPORTAR_BYTES) throw noSirve();
    leido = JSON.parse(await fs.promises.readFile(origen, 'utf8'));
  } catch {
    throw noSirve();
  }
  if (!leido || typeof leido !== 'object' || leido.app !== 'MixxMatch' || leido.tipo !== 'preferencias') throw noSirve();
  await preferencias.importar(leido.preferencias);
  return true;
}

// Qué actualizador usar: electron-updater solo en la app instalada para Windows, armada con un
// servidor de actualizaciones (app-update.yml) y con la clave pública para verificar las versiones; si
// falta algo, ninguno y el motivo. En las pruebas, el simulado con su propia clave.
function elegirActualizador() {
  const archivoClave = CLAVE_PRUEBA || path.join(__dirname, 'recursos', 'clave-actualizaciones.pub.pem');
  const clavePublica = fs.existsSync(archivoClave) ? fs.readFileSync(archivoClave, 'utf8') : null;
  if (ACTUALIZACIONES_PRUEBA) {
    const { crearActualizadorSimulado } = require('./pruebas/actualizadorSimulado');
    return { clavePublica, actualizador: crearActualizadorSimulado({ carpeta: ACTUALIZACIONES_PRUEBA, versionActual: app.getVersion(), alInstalar: () => app.quit() }) };
  }
  if (!app.isPackaged || process.platform !== 'win32') return { motivo: 'Las actualizaciones automáticas son de la app instalada para Windows.' };
  if (!fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall MixxMatch.exe'))) {
    return { motivo: 'Esta es la copia portable (zip): para recibir actualizaciones, instalá MixxMatch con el instalador.' };
  }
  let servidor = null;
  try {
    const texto = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8');
    servidor = new URL((/^url:\s*(\S+)\s*$/m.exec(texto) || [])[1]);
  } catch {
    return { motivo: 'Esta copia de MixxMatch se armó sin servidor de actualizaciones.' };
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(servidor.hostname);
  if (servidor.protocol !== 'https:' && !(servidor.protocol === 'http:' && local)) return { motivo: 'El servidor de actualizaciones de esta copia no usa una conexión segura.' };
  if (!clavePublica) return { motivo: 'Esta copia de MixxMatch no tiene la clave para verificar las actualizaciones.' };
  const { autoUpdater } = require('electron-updater');
  // Lo que anota electron-updater va al registro local (solo avisos y errores)
  autoUpdater.logger = { info: () => {}, debug: () => {}, warn: mensaje => anotar('aviso', 'actualizaciones', String(mensaje)), error: mensaje => anotar('error', 'actualizaciones', String(mensaje)) };
  // Al cerrar para instalar, la ventana se cierra de verdad (no a la bandeja)
  autoUpdater.on('before-quit-for-update', () => { saliendo = true; });
  return { clavePublica, actualizador: autoUpdater };
}

// Arma el control de las actualizaciones y, si corresponde, programa la búsqueda automática
function prepararActualizaciones() {
  const { actualizador = null, motivo = null, clavePublica = null } = elegirActualizador();
  actualizaciones = crearActualizaciones({
    actualizador,
    motivo,
    clavePublica,
    versionActual: app.getVersion(),
    canal: () => preferencias.valor('actualizaciones.canal'),
    automaticas: () => preferencias.valor('actualizaciones.automaticas'),
    alCambiar: () => { if (controlador) controlador.notificar(); },
    anotar: (nivel, mensaje, detalle) => anotar(nivel, 'actualizaciones', mensaje, detalle),
    antesDeInstalar: () => { saliendo = true; }
  });
  actualizaciones.iniciar();
  controlador.notificar();
}

// Lee los ajustes guardados y arma el almacén, las preferencias y el controlador del EQ
async function prepararAjustes() {
  const rutaAjustes = path.join(app.getPath('userData'), 'ajustes-escritorio.json');
  const { documento, origen } = await leerDocumento(rutaAjustes);
  almacen = crearAlmacen({ ruta: rutaAjustes, documento });
  const alFallar = error => avisar('ajustes', 'No se pudieron guardar los ajustes', error && error.message);

  if (origen === 'migrado') {
    anotar('info', 'ajustes', 'Se convirtieron los ajustes de la versión anterior; quedó una copia al lado del archivo.');
    await almacen.guardar('interno', almacen.leer('interno')).catch(alFallar);
  } else if (origen === 'invalido') {
    avisar('ajustes', 'El archivo de ajustes estaba dañado: se usan los valores iniciales y quedó una copia al lado.');
  } else if (origen === 'posterior') {
    avisar('ajustes', 'Los ajustes son de una versión más nueva de MixxMatch: quedó una copia al lado del archivo.');
  }

  preferencias = crearPreferencias({
    iniciales: almacen.leer('preferencias'),
    guardar: actuales => almacen.guardar('preferencias', actuales),
    alCambiar: aplicarPreferencias
  });
  control = crearControlDeAudio({
    ayudante: () => audioDeWindows,
    salidas: () => salidasDelAyudante,
    alCambiar: () => { if (controlador) controlador.notificar(); }
  });
  controlador = crearControlador({
    apo: equalizerApo,
    ajustes: almacen.leer('eq'),
    guardar: eq => almacen.guardar('eq', eq),
    alCambiar: publicarEstado,
    eqAutomatico: () => preferencias.valor('audio.eqAutomatico'),
    sinPerfil: () => ({ regla: preferencias.valor('audio.salidaSinPerfil'), perfilPorDefecto: preferencias.valor('audio.perfilPorDefecto') }),
    extras: estadoDeLaApp
  });
}

// Los errores que nadie atajó quedan en el registro local
function registrarErrores() {
  process.on('uncaughtException', error => {
    console.error('MixxMatch (principal):', error);
    anotar('error', 'principal', String(error && error.message || error), error && error.stack);
  });
  process.on('unhandledRejection', motivo => {
    console.error('MixxMatch (principal):', motivo);
    anotar('error', 'principal', String(motivo && motivo.message || motivo), motivo && motivo.stack);
  });
  app.on('render-process-gone', (_evento, _contenido, detalles) => {
    if (detalles.reason !== 'clean-exit') anotar('error', 'ventana', `El proceso de la ventana terminó (${detalles.reason}).`);
  });
  app.on('child-process-gone', (_evento, detalles) => {
    if (detalles.reason !== 'clean-exit') anotar('aviso', 'proceso', `Un proceso de la app terminó (${detalles.type}, ${detalles.reason}).`);
  });
}

// Arranque de la app (una sola instancia: abrirla de nuevo muestra la ventana que ya está)
function iniciar() {
  registrarErrores();
  app.on('second-instance', (_evento, argv) => alAbrirOtraVez(argv));
  // En macOS los enlaces y los archivos llegan por eventos en lugar de la línea de comandos
  app.on('open-url', (evento, url) => { evento.preventDefault(); alAbrirOtraVez([process.execPath, url]); });
  app.on('open-file', (evento, ruta) => { evento.preventDefault(); alAbrirOtraVez([process.execPath, ruta]); });
  app.on('before-quit', () => { saliendo = true; });
  app.on('will-quit', () => {
    if (actualizaciones) actualizaciones.detener();
    globalShortcut.unregisterAll();
    // Un formato sin confirmar vuelve al anterior antes de cerrar el ayudante
    if (control) control.alSalir();
    if (audioDeWindows) audioDeWindows.detener();
  });

  app.whenReady().then(async () => {
    if (process.platform === 'win32') app.setAppUserModelId('com.mixxmatch.escritorio');
    registro = crearRegistro({ carpeta: path.join(app.getPath('userData'), 'registros') });
    // En la app empaquetada no hay menú de Electron: tampoco sus atajos de recargar ni las
    // herramientas de desarrollo
    if (app.isPackaged) Menu.setApplicationMenu(null);

    protocol.handle('app', servirFrontend);

    // Permite ver los nombres de las salidas de audio (enumerateDevices) solo a la app
    session.defaultSession.setPermissionCheckHandler((_wc, permiso, origen) =>
      permiso === 'media' && origen.startsWith(ORIGEN));
    session.defaultSession.setPermissionRequestHandler((wc, permiso, callback) =>
      callback(permiso === 'media' && wc.getURL().startsWith(`${ORIGEN}/`)));

    await prepararAjustes();
    // El servidor elegido en las preferencias manda sobre el del build; la app solo se conecta a ese
    apiElegida = preferencias.valor('avanzado.apiUrl');
    csp = construirCsp(apiElegida || leerConfigWeb(CARPETA_WEB).apiUrl);
    registrarPuente();

    if (process.platform === 'win32') {
      bandeja = crearBandeja({
        alternar: () => controlador.alternar(),
        usarPerfil: id => controlador.usarPerfil(id),
        configurar,
        mini: alternarMini,
        abrir: mostrarVentana,
        salir,
        alError: error => avisar('bandeja', error && error.message)
      });
    }
    registrarAtajos();
    registrarProtocolo();
    if (process.platform === 'win32') {
      const icono = nombre => nativeImage.createFromPath(path.join(__dirname, 'recursos', `miniatura-${nombre}.png`));
      iconosMiniatura = { anterior: icono('anterior'), siguiente: icono('siguiente'), encendido: icono('encendido'), apagado: icono('apagado') };
    }

    // Arranca oculta solo si se pidió, hay un ícono en la bandeja para volver a abrirla y no llegó un
    // enlace o un archivo para mostrar
    const inicio = leerArgumentos(process.argv);
    const pideVentana = Boolean(inicio.enlace || inicio.archivo);
    crearVentana(inicio.oculta && !pideVentana && Boolean(bandeja) && preferencias.valor('general.iniciarOculta'));
    controlador.notificar();
    atenderArgumentos(process.argv);
    for (const argv of argumentosEnEspera.splice(0)) alAbrirOtraVez(argv);
    iniciarDeteccionDeSalida();
    prepararActualizaciones();
    powerMonitor.on('resume', alVolverDelSistema);
    powerMonitor.on('unlock-screen', alVolverDelSistema);

    app.on('activate', () => mostrarVentana());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

if (app.requestSingleInstanceLock()) iniciar();
else app.quit();
