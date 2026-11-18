// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LA SALIDA DE AUDIO, DEL AYUDANTE DE WINDOWS Y DE LA BANDEJA
// Líneas como las que escribe el ayudante nativo, listas como las que arma Chromium en Windows
// (con las entradas virtuales "default" y "communications"), el ayudante simulado con un script de
// Node y el menú del ícono para cada estado. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { limpiarDispositivos, nombresDeSalidas, salidaPredeterminada, desdeChromium, leerLineaAyudante } = require('./salidaDeAudio');
const { iniciarAudioDeWindows } = require('./audioDeWindows');
const { plantillaMenu, textoBandeja, etiqueta } = require('./menuBandeja');

// Línea real del ayudante en una PC con un DAC USB y una tele por HDMI
const LINEA_AYUDANTE = JSON.stringify({
  tipo: 'estado',
  predeterminada: '{0.0.0.00000000}.{9a5ab205}',
  apoInstalado: false,
  salidas: [
    { id: '{0.0.0.00000000}.{9a5ab205}', nombre: 'Speakers (USB Audio Device)', factorForma: 1, apo: false },
    { id: '{0.0.0.00000000}.{f996bc36}', nombre: '1 - TSB LEDTV (AMD High Definition Audio Device)', factorForma: 9, apo: false },
    { id: '{0.0.0.00000000}.{auris}', nombre: 'Auriculares (Moondrop Dawn Pro)', factorForma: 3, apo: true },
    { id: '{0.0.0.00000000}.{raro}', nombre: null, factorForma: 10, apo: null }
  ]
});

test('lee el estado que informa el ayudante de Windows', () => {
  const estado = leerLineaAyudante(LINEA_AYUDANTE);
  assert.equal(estado.tipo, 'estado');
  assert.deepEqual(estado.actual, { id: '{0.0.0.00000000}.{9a5ab205}', nombre: 'Speakers (USB Audio Device)', tipo: 'parlantes', apo: false });
  assert.deepEqual(estado.conectadas.map(s => [s.tipo, s.apo]), [['parlantes', false], ['hdmi', false], ['auriculares', true], [null, null]]);
  assert.equal(estado.conectadas[3].nombre, 'Salida sin nombre');

  // Sin salida predeterminada (no hay ninguna activa)
  assert.equal(leerLineaAyudante('{"tipo":"estado","predeterminada":null,"salidas":[]}').actual, null);
  // Errores y líneas que no son del ayudante
  assert.deepEqual(leerLineaAyudante('{"tipo":"error","mensaje":"falló"}'), { tipo: 'error', mensaje: 'falló' });
  assert.equal(leerLineaAyudante('no es JSON'), null);
  assert.equal(leerLineaAyudante('{"tipo":"otro"}'), null);
  assert.equal(leerLineaAyudante('[1,2]'), null);
});

test('la detección por Chromium usa el nombre como ID', () => {
  const { actual, conectadas } = desdeChromium(limpiarDispositivos([
    { id: 'default', nombre: 'Default - Speakers (USB)', grupo: 'g' },
    { id: 'a', nombre: 'Speakers (USB)', grupo: 'g' }
  ]));
  assert.deepEqual(actual, { id: 'Speakers (USB)', nombre: 'Speakers (USB)', tipo: null, apo: null });
  assert.deepEqual(conectadas, [actual]);
  assert.equal(desdeChromium([]).actual, null);
});

test('el ayudante simulado informa estados y, si se cae varias veces, se deja de abrir', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-ayudante-'));
  try {
    // Ayudante que contesta "estado" y termina cuando se le cierra la entrada
    const bueno = path.join(carpeta, 'bueno.js');
    fs.writeFileSync(bueno, `
      const linea = ${JSON.stringify(LINEA_AYUDANTE)};
      process.stdout.write(linea + '\\n');
      process.stdin.on('data', () => process.stdout.write('{"tipo":"error","mensaje":"pedido"}\\n' + linea + '\\n'));
      process.stdin.on('end', () => process.exit(0));
    `);
    const estados = [];
    const errores = [];
    const ayudante = iniciarAudioDeWindows({
      ruta: process.execPath, argumentos: [bueno],
      alEstado: e => estados.push(e), alError: m => errores.push(m)
    });
    await esperar(() => estados.length === 1);
    assert.equal(estados[0].actual.nombre, 'Speakers (USB Audio Device)');
    ayudante.pedirEstado();
    await esperar(() => estados.length === 2);
    assert.deepEqual(errores, ['pedido']);
    ayudante.detener();

    // Ayudante que se cierra enseguida: se reintenta y después se avisa
    const malo = path.join(carpeta, 'malo.js');
    fs.writeFileSync(malo, 'process.exit(3);');
    let seRindio = false;
    iniciarAudioDeWindows({ ruta: process.execPath, argumentos: [malo], alEstado: () => {}, alRendirse: () => { seRindio = true; } });
    await esperar(() => seRindio, 15000);
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
});

// Espera hasta que se cumpla la condición (o falla al pasar el tiempo)
async function esperar(condicion, tiempo = 5000) {
  const limite = Date.now() + tiempo;
  while (!condicion()) {
    if (Date.now() > limite) throw new Error('Se agotó el tiempo de espera');
    await new Promise(r => setTimeout(r, 20));
  }
}

const WINDOWS = [
  { id: 'default', nombre: 'Predeterminado - Auriculares (Moondrop Dawn Pro)', grupo: 'g1' },
  { id: 'communications', nombre: 'Comunicaciones - Altavoces (Realtek(R) Audio)', grupo: 'g2' },
  { id: 'a1', nombre: 'Altavoces (Realtek(R) Audio)', grupo: 'g2' },
  { id: 'b2', nombre: 'Auriculares (Moondrop Dawn Pro)', grupo: 'g1' },
  { id: 'c3', nombre: 'Salida digital (Moondrop Dawn Pro)', grupo: 'g1' }
];

test('reconoce la salida predeterminada de Windows y las conectadas', () => {
  const dispositivos = limpiarDispositivos(WINDOWS);
  assert.equal(salidaPredeterminada(dispositivos), 'Auriculares (Moondrop Dawn Pro)');
  assert.deepEqual(nombresDeSalidas(dispositivos), [
    'Altavoces (Realtek(R) Audio)',
    'Auriculares (Moondrop Dawn Pro)',
    'Salida digital (Moondrop Dawn Pro)'
  ]);
  // Con el prefijo en inglés
  assert.equal(salidaPredeterminada(limpiarDispositivos([
    { id: 'default', nombre: 'Default - Speakers (Realtek(R) Audio)', grupo: 'g2' },
    { id: 'x', nombre: 'Speakers (Realtek(R) Audio)', grupo: 'g2' },
    { id: 'y', nombre: 'Headphones (USB)', grupo: 'g1' }
  ])), 'Speakers (Realtek(R) Audio)');
});

test('si un nombre termina como otro, gana el que coincide completo', () => {
  const dispositivos = limpiarDispositivos([
    { id: 'default', nombre: 'Default - Rear Speakers (USB)', grupo: 'g' },
    { id: 'a', nombre: 'Speakers (USB)', grupo: 'g' },
    { id: 'b', nombre: 'Rear Speakers (USB)', grupo: 'g' }
  ]);
  assert.equal(salidaPredeterminada(dispositivos), 'Rear Speakers (USB)');
});

test('sin coincidencias saca el prefijo; sin nombres no adivina', () => {
  assert.equal(salidaPredeterminada(limpiarDispositivos([{ id: 'default', nombre: 'Default - Auriculares Bluetooth', grupo: 'x' }])), 'Auriculares Bluetooth');
  // Sin permiso, Chromium no da nombres
  assert.equal(salidaPredeterminada(limpiarDispositivos([{ id: 'default', nombre: '', grupo: '' }, { id: 'a', nombre: '', grupo: '' }])), null);
  // Sin entrada "default": solo si hay una única salida
  assert.equal(salidaPredeterminada(limpiarDispositivos([{ id: 'a', nombre: 'Única', grupo: '' }])), 'Única');
  assert.equal(salidaPredeterminada(limpiarDispositivos([{ id: 'a', nombre: 'Una', grupo: '' }, { id: 'b', nombre: 'Otra', grupo: '' }])), null);
  assert.equal(salidaPredeterminada([]), null);
});

test('descarta lo que no tiene forma de dispositivo y acorta los nombres', () => {
  const limpios = limpiarDispositivos([null, 42, { id: 1, nombre: 'x' }, { id: 'a', nombre: `  Muy   largo ${'x'.repeat(300)}` }]);
  assert.equal(limpios.length, 1);
  assert.ok(limpios[0].nombre.startsWith('Muy largo'));
  assert.equal(limpios[0].nombre.length, 200);
  assert.deepEqual(limpiarDispositivos('no es una lista'), []);
});

// Estado de ejemplo para el menú
const ESTADO = {
  perfiles: [{ id: 'a', nombre: 'HD 600 · Harman', actualizado: '' }, { id: 'b', nombre: 'R&B', actualizado: '' }],
  perfilActivo: 'a',
  encendido: true,
  eqAutomatico: true,
  salidaActual: { id: '{auris}', nombre: 'Auriculares (USB)', tipo: 'auriculares', apo: true },
  atajo: 'Ctrl+Alt+F9',
  atajoRegistrado: true,
  arranqueDisponible: true,
  arrancarConSistema: false
};

test('el menú de la bandeja refleja lo que suena y las opciones', () => {
  const llamadas = [];
  const acciones = {
    alternar: () => llamadas.push('alternar'),
    usarPerfil: id => llamadas.push(`usar:${id}`),
    configurar: o => llamadas.push(`configurar:${JSON.stringify(o)}`),
    abrir: () => llamadas.push('abrir'),
    salir: () => llamadas.push('salir')
  };
  const menu = plantillaMenu(ESTADO, acciones);
  const por = texto => menu.find(i => i.label === texto);

  assert.equal(menu[0].label, 'Suena: HD 600 · Harman');
  assert.equal(menu[1].label, 'Salida: Auriculares (USB)');
  const sinApo = plantillaMenu({ ...ESTADO, salidaActual: { ...ESTADO.salidaActual, apo: false } }, acciones);
  assert.equal(sinApo[1].label, 'Salida: Auriculares (USB) (sin Equalizer APO)');
  assert.equal(por('EQ encendido').checked, true);
  assert.equal(por('EQ encendido').accelerator, 'Ctrl+Alt+F9');
  assert.equal(por('EQ encendido').registerAccelerator, false);
  const perfiles = por('Perfil').submenu;
  assert.deepEqual(perfiles.filter(i => i.type === 'radio').map(i => [i.label, i.checked]), [['Sin EQ', false], ['HD 600 · Harman', true], ['R&&B', false]]);
  assert.equal(por('EQ automático por salida').checked, true);
  assert.equal(por('Arrancar con Windows').checked, false);

  return (async () => {
    por('EQ encendido').click();
    perfiles.at(-1).click();
    por('EQ automático por salida').click();
    por('Arrancar con Windows').click();
    por('Abrir MixxMatch').click();
    por('Salir').click();
    await new Promise(r => setImmediate(r));
    assert.deepEqual(llamadas, [
      'alternar', 'usar:b', 'configurar:{"eqAutomatico":false}', 'configurar:{"arrancarConSistema":true}', 'abrir', 'salir'
    ]);
  })();
});

test('sin EQ, sin atajo y sin arranque el menú se simplifica', async () => {
  const errores = [];
  const estado = { ...ESTADO, perfilActivo: null, salidaActual: null, atajoRegistrado: false, arranqueDisponible: false };
  const menu = plantillaMenu(estado, { usarPerfil: () => { throw new Error('falló'); }, alError: e => errores.push(e.message) });
  assert.equal(menu[0].label, 'Sin EQ');
  assert.ok(!menu.some(i => i.label && i.label.startsWith('Salida:')));
  const encendido = menu.find(i => i.label === 'EQ encendido');
  assert.equal(encendido.enabled, false);
  assert.equal(encendido.checked, false);
  assert.equal(encendido.accelerator, undefined);
  assert.ok(!menu.some(i => i.label === 'Arrancar con Windows'));

  // Los errores de una acción se informan, no rompen el menú
  menu.find(i => i.label === 'Perfil').submenu[0].click();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(errores, ['falló']);
});

test('el texto del ícono dice qué suena y se acorta', () => {
  assert.equal(textoBandeja(ESTADO), 'MixxMatch · HD 600 · Harman');
  assert.equal(textoBandeja({ ...ESTADO, encendido: false }), 'MixxMatch · HD 600 · Harman (apagado)');
  assert.equal(textoBandeja({ ...ESTADO, perfilActivo: null }), 'MixxMatch · sin EQ');
  const largo = textoBandeja({ ...ESTADO, perfiles: [{ id: 'a', nombre: 'x'.repeat(300) }] });
  assert.equal(largo.length, 127);
  assert.equal(etiqueta('y'.repeat(100)).length, 70);
});
