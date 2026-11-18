// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL PUENTE Y DE LA VALIDACIÓN
// El puente se prueba con un registro de canales de mentira (sin Electron): origen del pedido,
// validador obligatorio, datos de más, canales repetidos y avisos que no pasan la validación.
// Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { crearPuente, sinArgumentos, argumentos } = require('./puente');
const v = require('./validar');

// Puente con un registro de mentira: guarda el manejador de cada canal para llamarlo desde el test
function preparar() {
  const pedidos = new Map();
  const avisos = new Map();
  const errores = [];
  const puente = crearPuente({
    registrar: (canal, manejador) => pedidos.set(canal, manejador),
    escuchar: (canal, manejador) => avisos.set(canal, manejador),
    origenValido: evento => evento.propio === true,
    alError: (canal, error) => errores.push(`${canal}: ${error.message}`)
  });
  return { puente, pedidos, avisos, errores };
}

const PROPIO = { propio: true };
const AJENO = { propio: false };

test('los validadores devuelven el valor limpio o explican qué está mal', () => {
  assert.equal(v.texto('hola', { max: 10 }), 'hola');
  assert.throws(() => v.texto(7), /tiene que ser texto/);
  assert.throws(() => v.texto('   '), /no puede estar vacío/);
  assert.equal(v.texto('', { permitirVacio: true }), '');
  assert.throws(() => v.texto('x'.repeat(11), { nombre: 'El nombre', max: 10 }), /El nombre es demasiado largo \(máximo 10/);
  assert.throws(() => v.texto({ toString: () => 'x' }), v.ErrorDeValidacion);

  assert.equal(v.textoOpcional(undefined), undefined);
  assert.equal(v.textoOpcional(null), undefined);
  assert.equal(v.textoOpcional('a'), 'a');
  assert.equal(v.idOpcional(undefined), null);
  assert.equal(v.idOpcional(null), null);
  assert.throws(() => v.idOpcional(5), /tiene que ser texto/);

  assert.equal(v.booleano(false), false);
  assert.throws(() => v.booleano('true'), /verdadero o falso/);
  assert.throws(() => v.booleano(1), /verdadero o falso/);

  assert.equal(v.numero(0.5, { min: 0, max: 1 }), 0.5);
  assert.throws(() => v.numero(NaN), /tiene que ser un número/);
  assert.throws(() => v.numero('3'), /tiene que ser un número/);
  assert.throws(() => v.numero(2, { min: 0, max: 1 }), /entre 0 y 1/);
  assert.equal(v.entero(3, { min: 1, max: 5 }), 3);
  assert.throws(() => v.entero(3.5), /tiene que ser entero/);

  assert.equal(v.opcion('b', ['a', 'b']), 'b');
  assert.throws(() => v.opcion('c', ['a', 'b']), /no está entre las opciones/);

  assert.deepEqual(v.objeto({ a: 1 }, ['a', 'b']), { a: 1 });
  assert.throws(() => v.objeto({ a: 1, c: 2 }, ['a', 'b']), /campo que no se reconoce: "c"/);
  for (const noObjeto of [null, undefined, 'texto', 3, [1], new Date(), new Map()]) {
    assert.throws(() => v.objeto(noObjeto, ['a']), /tiene que ser un objeto/);
  }
});

test('atiende un pedido del frontend propio con los datos validados', async () => {
  const { puente, pedidos } = preparar();
  puente.atender('app:saludar', argumentos(x => v.texto(x, { max: 20 }), v.idOpcional), (nombre, id) => `hola ${nombre} (${id})`);

  assert.equal(await pedidos.get('app:saludar')(PROPIO, 'Fede', 'a1'), 'hola Fede (a1)');
  // El dato que falta llega como undefined a su validador
  assert.equal(await pedidos.get('app:saludar')(PROPIO, 'Fede'), 'hola Fede (null)');
  assert.deepEqual(puente.canales(), ['app:saludar']);
});

test('rechaza los pedidos de otro origen, los datos inválidos y los datos de más', async () => {
  const { puente, pedidos } = preparar();
  let llamadas = 0;
  puente.atender('app:encender', argumentos(v.booleano), () => { llamadas += 1; });
  puente.atender('app:estado', sinArgumentos, () => { llamadas += 1; return 'estado'; });

  await assert.rejects(pedidos.get('app:encender')(AJENO, true), /Origen no permitido/);
  await assert.rejects(pedidos.get('app:encender')(PROPIO, 'true'), /verdadero o falso/);
  await assert.rejects(pedidos.get('app:encender')(PROPIO), /verdadero o falso/);
  await assert.rejects(pedidos.get('app:encender')(PROPIO, true, 'de más'), /datos de más/);
  await assert.rejects(pedidos.get('app:estado')(PROPIO, 1), /no lleva datos/);
  assert.equal(llamadas, 0);

  await pedidos.get('app:encender')(PROPIO, true);
  assert.equal(await pedidos.get('app:estado')(PROPIO), 'estado');
  assert.equal(llamadas, 2);
});

test('no deja registrar un canal sin validador, repetido o con un nombre raro', () => {
  const { puente } = preparar();
  puente.atender('app:uno', sinArgumentos, () => {});
  assert.throws(() => puente.atender('app:uno', sinArgumentos, () => {}), /ya está registrado/);
  assert.throws(() => puente.alAviso('app:uno', sinArgumentos, () => {}), /ya está registrado/);
  assert.throws(() => puente.atender('app:dos', undefined, () => {}), /no declara cómo validar/);
  assert.throws(() => puente.atender('app:tres', sinArgumentos), /no tiene quién lo atienda/);
  for (const canal of ['sin-dominio', 'App:Mayusculas', 'app:', ':accion', 'app:con espacio', 7]) {
    assert.throws(() => puente.atender(canal, sinArgumentos, () => {}), /Nombre de canal inválido/);
  }
  assert.deepEqual(puente.canales(), ['app:uno']);
});

test('los avisos sin respuesta descartan lo que no sirve y nunca lanzan', async () => {
  const { puente, avisos, errores } = preparar();
  const recibidos = [];
  puente.alAviso('salida:dispositivos', argumentos(x => v.texto(x, { max: 5 })), dato => {
    if (dato === 'falla') throw new Error('se rompió');
    recibidos.push(dato);
  });
  const avisar = avisos.get('salida:dispositivos');

  avisar(AJENO, 'ajeno');
  avisar(PROPIO, 'bien');
  avisar(PROPIO, 'demasiado largo');
  avisar(PROPIO, 'falla');
  await new Promise(resolver => setImmediate(resolver));

  assert.deepEqual(recibidos, ['bien']);
  assert.deepEqual(errores, [
    'salida:dispositivos: El texto es demasiado largo (máximo 5 caracteres).',
    'salida:dispositivos: se rompió'
  ]);
});
