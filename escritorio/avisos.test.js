// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE AVISOS, BARRA DE TAREAS Y DIAGNÓSTICO
// Qué avisos salen de cada cambio de estado, la lista de saltos y los botones de la miniatura, y el
// texto de "Copiar diagnóstico" (sin datos personales). Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { avisosDelCambio } = require('./notificaciones');
const { PERFILES_RECIENTES, listaDeSaltos, claveDeSaltos, botonesMiniatura } = require('./barraTareas');
const { armarDiagnostico, ERRORES_INCLUIDOS } = require('./diagnostico');

const DAC = { id: 'dac', nombre: 'Speakers (USB Audio Device)', tipo: 'parlantes', apo: true, formato: { hz: 48000, bits: 24, canales: 2, flotante: false }, volumen: 80, silencio: false };
const TELE = { id: 'tele', nombre: 'Tele (HDMI)', tipo: 'hdmi', apo: false, formato: null, volumen: null, silencio: null };
const PERFILES = [
  { id: 'a', nombre: 'HD 600 Harman', actualizado: '2026-11-10T10:00:00Z' },
  { id: 'b', nombre: 'Parlantes', actualizado: '2026-11-17T10:00:00Z' }
];
const base = { perfiles: PERFILES, perfilActivo: 'a', encendido: true, salidaActual: DAC, ultimoError: null };
const TODOS = { cambioSalida: true, perfilAutomatico: true, errores: true };
const NINGUNO = { cambioSalida: false, perfilAutomatico: false, errores: false };

test('al arrancar no avisa nada, ni cuando aparece la primera salida', () => {
  assert.deepEqual(avisosDelCambio(null, base, TODOS), []);
  assert.deepEqual(avisosDelCambio({ ...base, salidaActual: null }, base, TODOS), []);
});

test('el EQ automático que cambia de perfil al cambiar de salida da un solo aviso', () => {
  const avisos = avisosDelCambio(base, { ...base, salidaActual: TELE, perfilActivo: 'b' }, { ...NINGUNO, perfilAutomatico: true });
  assert.deepEqual(avisos, [{ clave: 'perfilAutomatico', titulo: 'Ahora suena por Tele (HDMI)', texto: 'El EQ automático puso «Parlantes».' }]);
  const sinPerfil = avisosDelCambio(base, { ...base, salidaActual: TELE, perfilActivo: null }, TODOS);
  assert.equal(sinPerfil[0].texto, 'Esta salida no tiene perfil: quedó sin EQ.');
});

test('el cambio de salida sin cambio de perfil solo avisa si se pidió', () => {
  const nuevo = { ...base, salidaActual: TELE };
  assert.deepEqual(avisosDelCambio(base, nuevo, { ...NINGUNO, perfilAutomatico: true }), []);
  assert.deepEqual(avisosDelCambio(base, nuevo, { ...NINGUNO, cambioSalida: true }).map(a => a.texto), ['Sigue sonando «HD 600 Harman».']);
  // Misma salida con otro volumen: nada
  assert.deepEqual(avisosDelCambio(base, { ...base, salidaActual: { ...DAC, volumen: 20 } }, TODOS), []);
});

test('un error nuevo de Equalizer APO avisa una vez', () => {
  const conError = { ...base, ultimoError: 'No se pudo escribir en la carpeta de Equalizer APO.' };
  assert.deepEqual(avisosDelCambio(base, conError, TODOS), [{ clave: 'errores', titulo: 'No se pudo aplicar el EQ', texto: conError.ultimoError }]);
  assert.deepEqual(avisosDelCambio(conError, conError, TODOS), []);
  assert.deepEqual(avisosDelCambio(base, conError, NINGUNO), []);
});

test('la lista de saltos lleva las tareas fijas y los perfiles usados hace menos tiempo', () => {
  const lista = listaDeSaltos({ perfiles: PERFILES }, 'C:\\MixxMatch\\MixxMatch.exe');
  assert.equal(lista[0].name, 'Perfiles recientes');
  assert.deepEqual(lista[0].items.map(i => [i.title, i.args]), [['Parlantes', '--perfil=b'], ['HD 600 Harman', '--perfil=a']]);
  assert.deepEqual(lista[1].items.map(i => [i.title, i.args]), [['Encender o apagar el EQ', '--alternar'], ['Sin EQ', '--perfil=ninguno']]);
  for (const item of [...lista[0].items, ...lista[1].items]) assert.equal(item.program, 'C:\\MixxMatch\\MixxMatch.exe');

  const muchos = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, nombre: `Perfil ${i}`, actualizado: `2026-11-0${i + 1}T00:00:00Z` }));
  assert.equal(listaDeSaltos({ perfiles: muchos }, 'x')[0].items.length, PERFILES_RECIENTES);
  // Sin perfiles, o si Windows no deja categorías propias, solo las tareas
  assert.deepEqual(listaDeSaltos({ perfiles: [] }, 'x').map(c => c.type), ['tasks']);
  assert.deepEqual(listaDeSaltos({ perfiles: PERFILES }, 'x', { conRecientes: false }).map(c => c.type), ['tasks']);
});

test('la lista de saltos solo cambia si cambian los perfiles recientes', () => {
  const clave = claveDeSaltos({ perfiles: PERFILES, perfilActivo: 'a' });
  assert.equal(claveDeSaltos({ perfiles: PERFILES, perfilActivo: 'b', encendido: false }), clave);
  assert.notEqual(claveDeSaltos({ perfiles: [{ ...PERFILES[0], nombre: 'Otro' }, PERFILES[1]] }), clave);
});

test('los botones de la miniatura siguen al EQ que suena', () => {
  const iconos = { anterior: 'A', siguiente: 'S', encendido: 'E', apagado: 'O' };
  const acciones = { anterior: () => {}, alternar: () => {}, siguiente: () => {} };
  const encendido = botonesMiniatura(base, iconos, acciones);
  assert.deepEqual(encendido.map(b => [b.tooltip, b.icon, b.flags]), [
    ['Perfil anterior', 'A', []], ['Apagar el EQ', 'E', []], ['Perfil siguiente', 'S', []]
  ]);
  assert.equal(encendido[1].click, acciones.alternar);
  assert.deepEqual(botonesMiniatura({ ...base, encendido: false }, iconos, acciones)[1].tooltip, 'Encender el EQ');
  const vacio = botonesMiniatura({ perfiles: [], perfilActivo: null, encendido: true }, iconos, acciones);
  assert.deepEqual(vacio.map(b => b.flags), [['disabled'], ['disabled'], ['disabled']]);
});

test('el diagnóstico resume la app y el audio sin nombres de perfiles ni datos personales', () => {
  const texto = armarDiagnostico({
    app: { version: '1.0.0', electron: '45.2.3', chromium: '140.0', empaquetada: true },
    sistema: { plataforma: 'Windows', version: 'Windows 11 Pro (10.0.26200)', arquitectura: 'x64' },
    aceleracion: { activada: false, gpu: 'disabled_software' },
    estado: {
      ...base, salidas: [DAC, TELE], eqAutomatico: true, asignaciones: [{ salidaId: 'dac', nombre: DAC.nombre, perfilId: 'a' }],
      apo: { disponible: true, ruta: 'C:\\Program Files\\EqualizerAPO\\config', incluido: true, activo: true },
      deteccion: 'windows', audio: { control: true, cambios: true, motivoCambios: null }, atajosFallidos: ['perfilSiguiente'],
      bandeja: true, arrancarConSistema: false
    },
    errores: [{ t: '2026-11-18T10:00:00Z', nivel: 'error', origen: 'ventana', mensaje: 'Falló C:\\Users\\Fede\\x.js para fede@ejemplo.com' }],
    fecha: new Date('2026-11-18T12:00:00Z'),
    carpetaUsuario: 'C:\\Users\\Fede'
  });
  assert.match(texto, /^Diagnóstico de MixxMatch \(2026-11-18T12:00:00.000Z\)/);
  assert.match(texto, /App: 1\.0\.0 · Electron 45\.2\.3/);
  assert.match(texto, /Aceleración por hardware: desactivada \(composición: disabled_software\)/);
  assert.match(texto, /Perfiles guardados en la app: 2 · suena uno: sí/);
  assert.match(texto, /Speakers \(USB Audio Device\) \[predeterminada\]: parlantes · Equalizer APO: sí · 24 bits · 48 kHz · 2 canales · volumen 80 %/);
  assert.match(texto, /Tele \(HDMI\): hdmi · Equalizer APO: no · s\/d/);
  assert.match(texto, /no se pudieron registrar: perfilSiguiente/);
  assert.match(texto, /\[error\] ventana: Falló ~\\x\.js para \[email\]/);
  for (const privado of ['HD 600 Harman', 'Parlantes»', 'Fede', 'fede@ejemplo.com']) assert.ok(!texto.includes(privado), privado);
});

test('el diagnóstico respeta el registro apagado y limita los errores', () => {
  const datos = {
    app: { version: '1', electron: '1', chromium: '1', empaquetada: false },
    sistema: { plataforma: 'Linux', version: '6.6', arquitectura: 'x64' },
    aceleracion: { activada: true, gpu: null },
    estado: null,
    errores: Array.from({ length: 30 }, (_, i) => ({ t: `t${i}`, nivel: 'aviso', origen: 'x', mensaje: `m${i}` }))
  };
  const apagado = armarDiagnostico({ ...datos, registroActivo: false });
  assert.match(apagado, /Registro local de errores: apagado/);
  assert.ok(!apagado.includes('m29'));
  const prendido = armarDiagnostico(datos);
  assert.equal((prendido.match(/\[aviso\] x: m/g) || []).length, ERRORES_INCLUIDOS);
  assert.ok(prendido.includes('m29') && !prendido.includes('m9\n'));
  assert.match(prendido, /Equalizer APO: no se sabe/);
  assert.match(prendido, /\(ninguna\)/);
});
