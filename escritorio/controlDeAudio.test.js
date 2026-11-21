// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL CONTROL DE LAS SALIDAS DE AUDIO
// El control se prueba con un ayudante falso que anota los pedidos y un reloj propio, así la vuelta
// atrás del formato se prueba sin esperar 10 s. No tocan el audio de la PC. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { crearControlDeAudio, limpiarFormatos } = require('./controlDeAudio');

const DAC = { id: '{0.0.0.00000000}.{dac}', nombre: 'DAC USB', formato: { hz: 48000, bits: 16, canales: 2, flotante: false } };
const TELE = { id: '{0.0.0.00000000}.{tele}', nombre: 'Tele', formato: { hz: 48000, bits: 32, canales: 2, flotante: true } };

// Control con un ayudante falso; "programados" son los temporizadores pendientes
function preparar({ conAyudante = true } = {}) {
  const pedidos = [];
  const respuestas = {};
  const programados = [];
  let avisos = 0;
  const ayudante = {
    falla: null,
    pedir: async (pedido, ...datos) => {
      pedidos.push([pedido, ...datos]);
      if (ayudante.falla) throw new Error(ayudante.falla);
      return respuestas[pedido] ?? null;
    }
  };
  const control = crearControlDeAudio({
    ayudante: () => (conAyudante ? ayudante : null),
    salidas: () => [DAC, TELE],
    alCambiar: () => { avisos++; },
    espera: 10000,
    ahora: () => 1000,
    programar: (funcion, ms) => { const t = { funcion, ms, cancelado: false }; programados.push(t); return t; },
    cancelar: t => { if (t) t.cancelado = true; }
  });
  return { control, ayudante, pedidos, respuestas, programados, avisos: () => avisos };
}

test('valida cada pedido contra la lista del ayudante antes de mandarlo', async () => {
  const { control, pedidos } = preparar();
  await assert.rejects(control.volumen('{0.0.0.00000000}.{otra}', 10), { message: 'Esa salida de audio ya no está conectada.' });
  await assert.rejects(control.volumen(DAC.id, 101), { message: 'El volumen tiene que ir de 0 a 100.' });
  await assert.rejects(control.volumen(DAC.id, 10.5), { message: 'El volumen tiene que ir de 0 a 100.' });
  await assert.rejects(control.silenciar(DAC.id, 'sí'), { message: 'El silencio tiene que ser verdadero o falso.' });
  assert.deepEqual(pedidos, []);

  await control.volumen(DAC.id, 35);
  await control.silenciar(DAC.id, true);
  assert.deepEqual(pedidos, [['volumen', DAC.id, 35], ['silenciar', DAC.id, 1]]);
});

test('sin el ayudante nada se puede controlar, y se explica', async () => {
  const { control } = preparar({ conAyudante: false });
  assert.deepEqual(control.estado(), { control: false, cambios: false, motivoCambios: null, formatoPendiente: null, ultimoError: null });
  await assert.rejects(control.volumen(DAC.id, 10), /necesita el ayudante de audio de Windows/);
});

test('salida predeterminada y formato solo si Windows deja hacerlos', async () => {
  const { control, pedidos, avisos } = preparar();
  // Hasta que el ayudante no lo informa, no se sabe
  assert.equal(control.estado().cambios, null);
  await assert.rejects(control.predeterminar(DAC.id), /configuración de sonido de Windows/);

  control.capacidades(false, 'Esta versión de Windows no tiene la función');
  assert.equal(avisos(), 1);
  // El mismo valor no vuelve a avisar
  control.capacidades(false, 'Esta versión de Windows no tiene la función');
  assert.equal(avisos(), 1);
  await assert.rejects(control.predeterminar(DAC.id), { message: 'Esta versión de Windows no tiene la función' });
  await assert.rejects(control.cambiarFormato(DAC.id, 44100, 16), { message: 'Esta versión de Windows no tiene la función' });
  assert.deepEqual(pedidos, []);

  control.capacidades(true, null);
  await control.predeterminar(TELE.id);
  assert.deepEqual(pedidos, [['predeterminar', TELE.id]]);
});

test('el formato nuevo espera confirmación y, si no llega, vuelve solo al anterior', async () => {
  const { control, pedidos, programados } = preparar();
  control.capacidades(true, null);
  await control.cambiarFormato(DAC.id, 44100, 16);
  assert.deepEqual(pedidos, [['formato', DAC.id, 44100, 16]]);
  assert.deepEqual(control.estado().formatoPendiente, { salidaId: DAC.id, nombre: 'DAC USB', anterior: { hz: 48000, bits: 16 }, nuevo: { hz: 44100, bits: 16 }, vence: 11000 });
  assert.equal(programados[0].ms, 10000);

  // Mientras espera, no se puede pedir otro
  await assert.rejects(control.cambiarFormato(DAC.id, 48000, 24), { message: 'Primero confirmá o deshacé el cambio de formato anterior.' });

  // Pasan los 10 s
  await programados[0].funcion();
  assert.deepEqual(pedidos.at(-1), ['formato', DAC.id, 48000, 16]);
  assert.equal(control.estado().formatoPendiente, null);
});

test('confirmar deja el formato nuevo; deshacer vuelve enseguida', async () => {
  const { control, pedidos, programados } = preparar();
  control.capacidades(true, null);
  await control.cambiarFormato(DAC.id, 44100, 16);
  control.confirmarFormato();
  assert.equal(control.estado().formatoPendiente, null);
  assert.equal(programados[0].cancelado, true);
  assert.equal(pedidos.length, 1);

  await control.cambiarFormato(DAC.id, 44100, 16);
  await control.deshacerFormato();
  assert.deepEqual(pedidos.at(-1), ['formato', DAC.id, 48000, 16]);
  assert.equal(programados[1].cancelado, true);
  // Deshacer sin nada pendiente no hace nada
  await control.deshacerFormato();
  assert.equal(pedidos.length, 3);
});

test('no cambia lo que no podría devolver, ni lo que ya está así', async () => {
  const { control, pedidos } = preparar();
  control.capacidades(true, null);
  // La tele está en coma flotante: MixxMatch no sabría volver a ese formato
  await assert.rejects(control.cambiarFormato(TELE.id, 48000, 24), /no se puede restaurar/);
  await assert.rejects(control.cambiarFormato(DAC.id, 22050, 16), /no está entre los que MixxMatch puede elegir/);
  await control.cambiarFormato(DAC.id, 48000, 16);
  assert.deepEqual(pedidos, []);
  assert.equal(control.estado().formatoPendiente, null);
});

test('si volver al formato anterior falla, el error queda en el estado', async () => {
  const { control, ayudante, programados } = preparar();
  control.capacidades(true, null);
  await control.cambiarFormato(DAC.id, 44100, 16);
  ayudante.falla = 'Esa salida de audio ya no está conectada.';
  await programados[0].funcion();
  assert.equal(control.estado().ultimoError, 'No se pudo volver al formato anterior de «DAC USB»: Esa salida de audio ya no está conectada.');
  // Un cambio que sale bien lo limpia
  ayudante.falla = null;
  await control.cambiarFormato(DAC.id, 44100, 16);
  assert.equal(control.estado().ultimoError, null);
});

test('al cerrar la app con un formato sin confirmar, se manda la vuelta atrás', async () => {
  const { control, pedidos } = preparar();
  control.capacidades(true, null);
  control.alSalir();
  assert.equal(pedidos.length, 0);
  await control.cambiarFormato(DAC.id, 44100, 16);
  control.alSalir();
  assert.deepEqual(pedidos.at(-1), ['formato', DAC.id, 48000, 16]);
  assert.equal(control.estado().formatoPendiente, null);
});

test('formatos y modo exclusivo vienen limpios del ayudante', async () => {
  const { control, respuestas } = preparar();
  respuestas.formatos = { formatos: [{ hz: 48000, bits: 24 }, { hz: 44100, bits: 16 }, { hz: 48000, bits: 24 }, { hz: 22050, bits: 16 }, { hz: 44100, bits: '16' }, null] };
  assert.deepEqual(await control.formatos(DAC.id), [{ hz: 44100, bits: 16 }, { hz: 48000, bits: 24 }]);
  respuestas.exclusivo = { exclusivo: true };
  assert.equal(await control.exclusivo(DAC.id), true);
  respuestas.exclusivo = { exclusivo: 'quizás' };
  assert.equal(await control.exclusivo(DAC.id), null);
  assert.deepEqual(limpiarFormatos(null), []);
});
