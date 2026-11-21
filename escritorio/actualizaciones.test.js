// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LAS ACTUALIZACIONES
// La firma Ed25519 de los manifiestos (lo firmado, manifiestos tocados, claves que no son), las notas
// en texto, las claves que crea el script y el control de las actualizaciones con un electron-updater
// de mentira: no descarga sin firma válida, canal estable o beta, automáticas o a mano, errores,
// búsqueda programada e instalar. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { CAMPO_FIRMA, firmar, verificar, notasEnTexto, mensajeDeActualizacion } = require('./firmaActualizaciones');
const { crearActualizaciones, textoDelError, ESPERA_INICIAL_MS, INTERVALO_MS } = require('./actualizaciones');
const { crearClaves } = require('./scripts/clavesActualizacion');
const { avisosDelCambio } = require('./notificaciones');

const claves = crypto.generateKeyPairSync('ed25519');
const PRIVADA = claves.privateKey.export({ type: 'pkcs8', format: 'pem' });
const PUBLICA = claves.publicKey.export({ type: 'spki', format: 'pem' });
const OTRA_PUBLICA = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });

// Manifiesto como el que deja electron-builder, firmado
function manifiesto(cambios = {}) {
  const info = {
    version: '1.0.1',
    files: [{ url: 'MixxMatch-Setup-1.0.1.exe', sha512: crypto.createHash('sha512').update('instalador').digest('base64'), size: 123456 }],
    path: 'MixxMatch-Setup-1.0.1.exe',
    releaseDate: '2026-11-18T12:00:00.000Z',
    releaseNotes: 'Arreglos de la mini ventana.',
    ...cambios
  };
  return { ...info, [CAMPO_FIRMA]: firmar(info, PRIVADA) };
}

test('la firma de un manifiesto se verifica con la clave pública', () => {
  assert.deepEqual(verificar(manifiesto(), PUBLICA), { valida: true, motivo: null });
  // Lo que no se firma (la fecha) puede cambiar
  assert.equal(verificar({ ...manifiesto(), releaseDate: 'otra' }, PUBLICA).valida, true);
});

test('cualquier cambio en lo firmado, otra clave o ninguna firma se rechazan', () => {
  const bueno = manifiesto();
  const tocados = [
    { ...bueno, version: '9.9.9' },
    { ...bueno, releaseNotes: 'Notas cambiadas' },
    { ...bueno, files: [{ ...bueno.files[0], url: 'otro.exe' }] },
    { ...bueno, files: [{ ...bueno.files[0], sha512: crypto.createHash('sha512').update('malo').digest('base64') }] },
    { ...bueno, files: [{ ...bueno.files[0], size: 1 }] },
    { ...bueno, files: [...bueno.files, { url: 'extra.exe', sha512: bueno.files[0].sha512, size: 5 }] }
  ];
  for (const info of tocados) assert.deepEqual(verificar(info, PUBLICA), { valida: false, motivo: 'La firma de la actualización no es de MixxMatch.' });
  assert.equal(verificar(bueno, OTRA_PUBLICA).motivo, 'La firma de la actualización no es de MixxMatch.');
  assert.equal(verificar({ ...bueno, [CAMPO_FIRMA]: undefined }, PUBLICA).motivo, 'La actualización no está firmada.');
  assert.equal(verificar({ ...bueno, [CAMPO_FIRMA]: 'corta' }, PUBLICA).motivo, 'La actualización no está firmada.');
  assert.equal(verificar(bueno, null).motivo, 'Falta la clave para verificar las actualizaciones.');
  for (const malo of [null, { version: '1.0.1', files: [] }, { version: 'x', files: bueno.files }, { ...bueno, files: [{ url: 'a.exe', sha512: 'x', size: 1 }] }]) {
    assert.equal(verificar(malo, PUBLICA).motivo, 'El manifiesto de la actualización no tiene la forma esperada.');
  }
  assert.throws(() => firmar({ version: '1.0.1', files: [] }, PRIVADA), /forma esperada/);
});

test('lo firmado es siempre el mismo texto', () => {
  assert.equal(mensajeDeActualizacion(manifiesto()), mensajeDeActualizacion({ ...manifiesto(), path: 'x', releaseDate: 'y' }));
  assert.match(mensajeDeActualizacion(manifiesto()), /^\{"app":"MixxMatch","version":"1\.0\.1","archivos":\[\["MixxMatch-Setup-1\.0\.1\.exe",/);
});

test('las notas se muestran como texto, sin HTML', () => {
  assert.equal(notasEnTexto('<p>Arreglos:</p><ul><li>Mini ventana</li><li>Atajos</li></ul>'), 'Arreglos:\nMini ventana\nAtajos');
  assert.equal(notasEnTexto([{ version: '1.0.1', note: 'Uno' }, { version: '1.0.2', note: 'Dos' }]), '1.0.1\nUno\n\n1.0.2\nDos');
  assert.equal(notasEnTexto(null), null);
  assert.equal(notasEnTexto('   '), null);
});

test('el script de claves crea el par y no pisa una privada que ya existe', () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-claves-'));
  try {
    const rutas = { privada: path.join(carpeta, 'privada', 'clave.pem'), publica: path.join(carpeta, 'publica.pem') };
    crearClaves(rutas);
    const privada = fs.readFileSync(rutas.privada, 'utf8');
    if (process.platform !== 'win32') assert.equal(fs.statSync(rutas.privada).mode & 0o777, 0o600);
    const info = { version: '1.0.0', files: manifiesto().files };
    assert.equal(verificar({ ...info, [CAMPO_FIRMA]: firmar(info, privada) }, fs.readFileSync(rutas.publica, 'utf8')).valida, true);
    assert.throws(() => crearClaves(rutas), /Ya hay una clave privada/);
    crearClaves({ ...rutas, nueva: true });
    assert.notEqual(fs.readFileSync(rutas.privada, 'utf8'), privada);
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
});

// electron-updater de mentira: guarda lo que se le pide y emite lo que el test diga
function actualizadorDePrueba() {
  const a = new EventEmitter();
  a.pedidos = [];
  a.checkForUpdates = async () => { a.pedidos.push(['buscar', a.channel, a.allowPrerelease]); };
  a.downloadUpdate = async () => { a.pedidos.push(['descargar']); };
  a.quitAndInstall = (...args) => { a.pedidos.push(['instalar', ...args]); };
  return a;
}

// Control de actualizaciones con el actualizador de mentira y temporizadores manuales
function armar({ canal = 'estable', automaticas = true, actualizador = actualizadorDePrueba() } = {}) {
  const prefs = { canal, automaticas };
  const timers = [];
  const registro = [];
  let instalando = false;
  const control = crearActualizaciones({
    actualizador,
    clavePublica: PUBLICA,
    versionActual: '1.0.0',
    canal: () => prefs.canal,
    automaticas: () => prefs.automaticas,
    anotar: (nivel, mensaje) => registro.push([nivel, mensaje]),
    antesDeInstalar: () => { instalando = true; },
    // Un temporizador que se dispara sale de la lista, como uno real
    programar: (funcion, ms) => {
      const t = { ms };
      t.funcion = () => { timers.splice(timers.indexOf(t), 1); return funcion(); };
      timers.push(t);
      return t;
    },
    cancelar: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    ahora: () => 1000
  });
  return { control, actualizador, prefs, timers, registro, instalando: () => instalando };
}

test('sin actualizador queda inactiva con el motivo y buscar lo explica', async () => {
  const control = crearActualizaciones({ actualizador: null, motivo: 'Esta es la copia portable (zip).', versionActual: '1.0.0' });
  assert.deepEqual(control.estado(), {
    disponible: false, motivo: 'Esta es la copia portable (zip).', versionActual: '1.0.0', canal: 'estable', automaticas: true,
    fase: 'inactiva', version: null, notas: null, progreso: null, error: null, ultimaBusqueda: null
  });
  await assert.rejects(control.buscar(), /copia portable/);
});

test('configura electron-updater: sin descarga sola, instala al salir y el canal de las preferencias', () => {
  const { actualizador } = armar();
  assert.deepEqual([actualizador.autoDownload, actualizador.autoInstallOnAppQuit, actualizador.allowDowngrade, actualizador.allowPrerelease, actualizador.channel], [false, true, false, false, 'latest']);
  const beta = armar({ canal: 'beta' }).actualizador;
  assert.deepEqual([beta.allowPrerelease, beta.channel], [true, 'beta']);
});

test('con las automáticas, una versión bien firmada se descarga sola y queda lista', async () => {
  const { control, actualizador } = armar();
  await control.buscar();
  actualizador.emit('checking-for-update');
  assert.equal(control.estado().fase, 'buscando');
  actualizador.emit('update-available', manifiesto());
  assert.deepEqual(actualizador.pedidos.at(-1), ['descargar']);
  assert.equal(control.estado().fase, 'descargando');
  actualizador.emit('download-progress', { percent: 42.7 });
  assert.deepEqual([control.estado().fase, control.estado().progreso, control.estado().version, control.estado().notas], ['descargando', 42, '1.0.1', 'Arreglos de la mini ventana.']);
  actualizador.emit('update-downloaded', manifiesto());
  assert.deepEqual([control.estado().fase, control.estado().progreso, control.estado().ultimaBusqueda], ['lista', 100, 1000]);
});

test('una versión sin firma válida no se descarga y queda anotada', async () => {
  const { control, actualizador, registro } = armar();
  await control.buscar();
  actualizador.emit('update-available', { ...manifiesto(), version: '6.6.6' });
  assert.equal(actualizador.pedidos.some(p => p[0] === 'descargar'), false);
  assert.deepEqual([control.estado().fase, control.estado().error], ['error', 'La firma de la actualización no es de MixxMatch. No se descargó.']);
  assert.match(registro.at(-1)[1], /Se rechazó la versión 6\.6\.6/);
  await assert.rejects(control.descargar(), /ninguna versión verificada/);
});

test('sin las automáticas, avisa que hay versión y descarga recién cuando se pide', async () => {
  const { control, actualizador } = armar({ automaticas: false });
  await control.buscar();
  actualizador.emit('update-available', manifiesto());
  assert.deepEqual([control.estado().fase, control.estado().version], ['disponible', '1.0.1']);
  assert.equal(actualizador.pedidos.some(p => p[0] === 'descargar'), false);
  await control.descargar();
  assert.deepEqual(actualizador.pedidos.at(-1), ['descargar']);
});

test('lo descargado tiene que ser la versión verificada; instalar cierra la app recién con eso', async () => {
  const { control, actualizador, instalando } = armar();
  assert.throws(() => control.instalar(), /Todavía no hay una versión descargada/);
  await control.buscar();
  actualizador.emit('update-available', manifiesto());
  actualizador.emit('update-downloaded', manifiesto({ version: '1.0.2' }));
  assert.equal(control.estado().fase, 'error');
  assert.throws(() => control.instalar(), /Todavía no hay/);

  await control.buscar();
  actualizador.emit('update-available', manifiesto());
  actualizador.emit('update-downloaded', manifiesto());
  control.instalar();
  assert.equal(instalando(), true);
  assert.deepEqual(actualizador.pedidos.at(-1), ['instalar', true, true]);
});

test('al día, errores con mensaje claro y búsquedas que no se pisan con una descarga', async () => {
  const { control, actualizador } = armar();
  await control.buscar();
  actualizador.emit('update-not-available', { version: '1.0.0' });
  assert.deepEqual([control.estado().fase, control.estado().ultimaBusqueda], ['al-dia', 1000]);
  actualizador.emit('error', new Error('net::ERR_CONNECTION_REFUSED'));
  assert.deepEqual([control.estado().fase, control.estado().error], ['error', 'No se pudo conectar con el servidor de actualizaciones.']);
  assert.equal(textoDelError(new Error('sha512 checksum mismatch')), 'Lo descargado no coincide con la versión publicada: se descartó.');
  assert.equal(textoDelError(new Error('HttpError: 404 Cannot find latest.yml')), 'El servidor de actualizaciones todavía no tiene ninguna versión publicada.');
  assert.equal(textoDelError('cualquier cosa'), 'No se pudo completar la actualización.');

  await control.buscar();
  actualizador.emit('update-available', manifiesto());
  const pedidos = actualizador.pedidos.length;
  await control.buscar();
  assert.equal(actualizador.pedidos.length, pedidos, 'con una descarga en curso no vuelve a buscar');
});

test('busca al rato de abrir y cada 6 horas; apagar las automáticas lo cancela', async () => {
  const { control, actualizador, prefs, timers } = armar();
  control.iniciar();
  assert.deepEqual(timers.map(t => t.ms), [ESPERA_INICIAL_MS]);
  await timers[0].funcion();
  await new Promise(resolver => setImmediate(resolver));
  assert.deepEqual(actualizador.pedidos[0], ['buscar', 'latest', false]);
  assert.deepEqual(timers.map(t => t.ms), [INTERVALO_MS]);

  prefs.automaticas = false;
  control.alCambiarPreferencias(['actualizaciones.automaticas']);
  assert.equal(timers.length, 0);
  const manual = armar({ automaticas: false });
  manual.control.iniciar();
  assert.equal(manual.timers.length, 0);
});

test('cambiar al canal beta vuelve a buscar en ese canal', async () => {
  const { control, actualizador, prefs } = armar();
  prefs.canal = 'beta';
  control.alCambiarPreferencias(['actualizaciones.canal']);
  await new Promise(resolver => setImmediate(resolver));
  assert.deepEqual(actualizador.pedidos.at(-1), ['buscar', 'beta', true]);
  assert.equal(control.estado().canal, 'beta');
});

test('avisa una vez cuando una versión nueva queda lista para instalar', () => {
  const base = { perfiles: [], perfilActivo: null, salidaActual: null, ultimoError: null, actualizaciones: { fase: 'descargando', version: '1.0.1' } };
  const lista = { ...base, actualizaciones: { fase: 'lista', version: '1.0.1' } };
  const ninguno = { cambioSalida: false, perfilAutomatico: false, errores: false };
  assert.deepEqual(avisosDelCambio(base, lista, ninguno), [{ clave: 'actualizacion', titulo: 'MixxMatch 1.0.1 está lista', texto: 'Se instala al salir de la app, o ya mismo desde Configuración › Actualizaciones.' }]);
  assert.deepEqual(avisosDelCambio(lista, lista, ninguno), []);
  assert.deepEqual(avisosDelCambio({ ...base, actualizaciones: null }, { ...base, actualizaciones: null }, ninguno), []);
});
