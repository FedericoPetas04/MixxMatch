// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LOS PEDIDOS AL AYUDANTE DE AUDIO
// Pedidos con respuesta al ayudante simulado (nativo/ayudanteSimulado.js, el mismo protocolo que
// nativo/MixxMatchAudio.exe): respuestas, rechazos, salidas que no listó, datos que no sirven,
// tiempo de espera y ayudante que se cierra con pedidos pendientes. No tocan el audio de la PC.
// Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { iniciarAudioDeWindows } = require('./audioDeWindows');

const SIMULADO = path.join(__dirname, 'nativo', 'ayudanteSimulado.js');
const AURICULARES = '{0.0.0.00000000}.{auriculares}';
const PARLANTES = '{0.0.0.00000000}.{parlantes}';
const ESTADO = {
  predeterminada: AURICULARES,
  cambios: true,
  salidas: [
    { id: AURICULARES, nombre: 'Auriculares (USB)', factorForma: 3, apo: true, formato: { hz: 48000, bits: 24, canales: 2, flotante: false }, volumen: 40, silencio: false, formatos: [{ hz: 44100, bits: 16 }, { hz: 48000, bits: 24 }] },
    { id: PARLANTES, nombre: 'Parlantes', factorForma: 1, apo: false, formato: { hz: 48000, bits: 16, canales: 2, flotante: false }, volumen: 80, silencio: false, exclusivo: true }
  ]
};

// Espera hasta que se cumpla la condición (o falla al pasar el tiempo)
async function esperar(condicion, tiempo = 5000) {
  const limite = Date.now() + tiempo;
  while (!condicion()) {
    if (Date.now() > limite) throw new Error('Se agotó el tiempo de espera');
    await new Promise(r => setTimeout(r, 20));
  }
}

// Carpeta temporal con el estado simulado y el registro de pedidos
function preparar(t) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-pedidos-'));
  t.after(() => fs.rmSync(carpeta, { recursive: true, force: true }));
  const archivo = path.join(carpeta, 'estado.json');
  const registro = path.join(carpeta, 'pedidos.txt');
  fs.writeFileSync(archivo, JSON.stringify(ESTADO));
  return { carpeta, archivo, registro, pedidos: () => (fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8').trim().split('\n') : []) };
}

// Abre el ayudante simulado y anota cada estado que informa
function abrirSimulado(t, { archivo, registro }) {
  const estados = [];
  const ayudante = iniciarAudioDeWindows({
    ruta: process.execPath,
    argumentos: [SIMULADO],
    entorno: { MIXXMATCH_SIMULADO_ARCHIVO: archivo, MIXXMATCH_SIMULADO_REGISTRO: registro },
    alEstado: e => estados.push(e)
  });
  t.after(() => ayudante.detener());
  return { ayudante, estados };
}

test('los pedidos van numerados y cada uno recibe su respuesta', async t => {
  const datos = preparar(t);
  const { ayudante, estados } = abrirSimulado(t, datos);
  await esperar(() => estados.length === 1);
  assert.equal(estados[0].actual.id, AURICULARES);
  assert.equal(estados[0].cambios, true);
  assert.equal(estados[0].conectadas[0].formato.bits, 24);

  // Varios pedidos a la vez: cada respuesta llega a quien la pidió
  const [formatos, exclusivoA, exclusivoB] = await Promise.all([
    ayudante.pedir('formatos', AURICULARES),
    ayudante.pedir('exclusivo', AURICULARES),
    ayudante.pedir('exclusivo', PARLANTES)
  ]);
  assert.deepEqual(formatos, { formatos: [{ hz: 44100, bits: 16 }, { hz: 48000, bits: 24 }] });
  assert.deepEqual([exclusivoA, exclusivoB], [{ exclusivo: false }, { exclusivo: true }]);

  // Un cambio publica el estado nuevo
  await ayudante.pedir('volumen', AURICULARES, 25);
  await esperar(() => estados.at(-1).actual.volumen === 25);
  await ayudante.pedir('predeterminar', PARLANTES);
  await esperar(() => estados.at(-1).actual.id === PARLANTES);
  assert.deepEqual(datos.pedidos().slice(0, 4), [`1 formatos ${AURICULARES}`, `2 exclusivo ${AURICULARES}`, `3 exclusivo ${PARLANTES}`, `4 volumen ${AURICULARES} 25`]);

  // Lo que el ayudante rechaza llega como error, con su motivo
  await assert.rejects(ayudante.pedir('volumen', '{0.0.0.00000000}.{inventada}', 10), { message: 'Esa salida de audio ya no está conectada.' });
  await assert.rejects(ayudante.pedir('volumen', AURICULARES, 101), { message: 'El pedido trae un número fuera de rango.' });
  await assert.rejects(ayudante.pedir('formato', AURICULARES, 96000, 24), { message: 'Esa salida no acepta ese formato.' });
});

test('los pedidos que no existen o con datos raros no llegan al ayudante', async t => {
  const datos = preparar(t);
  const { ayudante, estados } = abrirSimulado(t, datos);
  await esperar(() => estados.length === 1);
  await assert.rejects(ayudante.pedir('borrar', AURICULARES), { message: 'Ese pedido no existe.' });
  await assert.rejects(ayudante.pedir('volumen', `${AURICULARES} 1\n9 predeterminar`, 1), { message: 'El pedido trae datos que no sirven.' });
  await assert.rejects(ayudante.pedir('volumen', '', 1), { message: 'El pedido trae datos que no sirven.' });
  await assert.rejects(ayudante.pedir('volumen', 'ñandú', 1), { message: 'El pedido trae datos que no sirven.' });
  await ayudante.pedir('estado');
  assert.deepEqual(datos.pedidos(), ['1 estado']);
});

test('sin cambios disponibles, la salida predeterminada y el formato se rechazan con el motivo', async t => {
  const datos = preparar(t);
  fs.writeFileSync(datos.archivo, JSON.stringify({ ...ESTADO, cambios: false, motivoCambios: 'Sin la función de Windows' }));
  const { ayudante, estados } = abrirSimulado(t, datos);
  await esperar(() => estados.length === 1);
  assert.equal(estados[0].cambios, false);
  assert.equal(estados[0].motivoCambios, 'Sin la función de Windows');
  await assert.rejects(ayudante.pedir('predeterminar', PARLANTES), { message: 'Sin la función de Windows' });
  // El volumen no depende de esa función
  await ayudante.pedir('silenciar', PARLANTES, 1);
  await esperar(() => estados.at(-1).conectadas[1].silencio === true);
});

test('un cambio de Windows se informa solo', async t => {
  const datos = preparar(t);
  const { estados } = abrirSimulado(t, datos);
  await esperar(() => estados.length === 1);
  await new Promise(r => setTimeout(r, 50));
  fs.writeFileSync(datos.archivo, JSON.stringify({ ...ESTADO, predeterminada: PARLANTES }));
  await esperar(() => estados.at(-1).actual.id === PARLANTES);
});

test('si el ayudante no contesta o se cierra, el pedido falla con un mensaje claro', async t => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-mudo-'));
  t.after(() => fs.rmSync(carpeta, { recursive: true, force: true }));

  // Ayudante que publica el estado y nunca contesta
  const mudo = path.join(carpeta, 'mudo.js');
  fs.writeFileSync(mudo, `process.stdout.write('{"tipo":"estado","salidas":[]}\\n'); process.stdin.resume();`);
  const lento = iniciarAudioDeWindows({ ruta: process.execPath, argumentos: [mudo], alEstado: () => {}, tiempoPedido: 200 });
  t.after(() => lento.detener());
  await new Promise(r => setTimeout(r, 300));
  await assert.rejects(lento.pedir('estado'), { message: 'El audio de Windows no contestó a tiempo.' });

  // Ayudante que se cierra al recibir el primer pedido
  const cerrado = path.join(carpeta, 'cerrado.js');
  fs.writeFileSync(cerrado, `process.stdout.write('{"tipo":"estado","salidas":[]}\\n'); process.stdin.once('data', () => process.exit(2));`);
  let seRindio = false;
  const fragil = iniciarAudioDeWindows({ ruta: process.execPath, argumentos: [cerrado], alEstado: () => {}, alRendirse: () => { seRindio = true; } });
  t.after(() => fragil.detener());
  await new Promise(r => setTimeout(r, 300));
  await assert.rejects(fragil.pedir('exclusivo', AURICULARES), { message: 'El ayudante de audio de Windows se cerró antes de contestar.' });
  // Mientras se vuelve a abrir, los pedidos fallan enseguida
  await assert.rejects(fragil.pedir('estado'), { message: 'El ayudante de audio de Windows no está andando.' });
  assert.equal(seRindio, false);
});
