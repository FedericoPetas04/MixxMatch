// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL EQ DEL SISTEMA
// El controlador se prueba con un Equalizer APO de mentira que anota qué se escribió.
// No tocan el sistema. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { crearControlador, preampDe } = require('./eqSistema');
const { MAXIMO_PERFILES } = require('./ajustes');
const { validarTextoApo } = require('./equalizerApo');

const EQ_A = 'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain -3.5 dB Q 0.7';
const EQ_B = 'Preamp: -2 dB\nFilter 1: ON LSC Fc 100 Hz Gain 2 dB Q 0.71';

// Equalizer APO de mentira: guarda qué suena ("eq", "preamp" o "nada") y cada escritura
function apoDePrueba() {
  const apo = {
    falla: false,
    sonando: { modo: 'nada', nombre: null },
    escrituras: [],
    validarTextoApo,
    estado: async () => ({ disponible: true, ruta: 'C:\\prueba', incluido: true, activo: apo.sonando.modo === 'eq' }),
    aplicar: async (texto, nombre) => escribir('eq', nombre, texto),
    comparar: async (texto, nombre) => escribir('preamp', nombre, texto),
    quitar: async () => escribir('nada', null)
  };
  function escribir(modo, nombre, texto) {
    if (apo.falla) throw new Error('Windows no dejó escribir en la carpeta de Equalizer APO.');
    if (texto !== undefined) validarTextoApo(texto);
    apo.sonando = { modo, nombre };
    apo.escrituras.push(modo);
  }
  return apo;
}

// Controlador con el Equalizer APO de mentira; anota los avisos y lo que se guarda.
// "preferencias" hace de las preferencias de la app: el test cambia eqAutomatico ahí.
function preparar(ajustes) {
  const apo = apoDePrueba();
  const avisos = [];
  const guardados = [];
  const preferencias = { eqAutomatico: true, regla: 'nada', perfilPorDefecto: null };
  const c = crearControlador({
    apo,
    ajustes,
    guardar: async a => { guardados.push(a); },
    alCambiar: estado => avisos.push(estado),
    eqAutomatico: () => preferencias.eqAutomatico,
    sinPerfil: () => ({ regla: preferencias.regla, perfilPorDefecto: preferencias.perfilPorDefecto }),
    extras: () => ({ bandeja: true })
  });
  return { c, apo, avisos, guardados, preferencias };
}

// Id del perfil guardado con ese nombre
async function idDe(c, nombre) {
  return (await c.estado()).perfiles.find(p => p.nombre === nombre).id;
}

// Salidas de prueba como las informa el ayudante de Windows (ID fijo distinto del nombre)
const AURICULARES = {
  id: '{0.0.0.00000000}.{auriculares}', nombre: 'Auriculares (USB DAC)', tipo: 'auriculares', apo: true,
  formato: { hz: 96000, bits: 24, canales: 2, flotante: false }, volumen: 40, silencio: false
};
const IEM = { id: '{0.0.0.00000000}.{iem}', nombre: 'IEM (Dongle)', tipo: 'auriculares', apo: true, formato: null, volumen: null, silencio: null };
const PARLANTES = { id: '{0.0.0.00000000}.{parlantes}', nombre: 'Parlantes (Realtek)', tipo: 'parlantes', apo: false, formato: null, volumen: 100, silencio: true };
const TODAS = [AURICULARES, IEM, PARLANTES];

// La salida predeterminada pasa a ser "actual" (con todas conectadas)
const pasarA = (c, actual) => c.cambioDeSalida(actual, TODAS);

test('aplicar guarda el perfil, lo hace sonar y lo asocia a la salida actual', async () => {
  const { c, apo, avisos, guardados } = preparar();
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'HD 600 · Harman');

  const estado = await c.estado();
  const id = estado.perfiles[0].id;
  assert.equal(estado.perfiles.length, 1);
  assert.equal(estado.perfilActivo, id);
  assert.equal(estado.encendido, true);
  assert.deepEqual(estado.asignaciones, [{ salidaId: AURICULARES.id, nombre: AURICULARES.nombre, perfilId: id }]);
  assert.deepEqual(estado.salidas, TODAS);
  assert.deepEqual(estado.salidaActual, AURICULARES);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'HD 600 · Harman' });
  assert.equal(estado.bandeja, true);
  assert.ok(!('textoApo' in estado.perfiles[0]), 'el estado no lleva el texto del EQ');
  assert.ok(guardados.at(-1).perfiles[0].textoApo.includes('Filter 1: ON PK Fc 105 Hz'));
  assert.equal(avisos.at(-1).perfilActivo, id);

  // El mismo nombre (sin importar mayúsculas ni espacios) actualiza el perfil en vez de duplicarlo
  await c.aplicarTexto(EQ_B, '  hd 600 ·   harman ');
  const despues = await c.estado();
  assert.equal(despues.perfiles.length, 1);
  assert.equal(despues.perfiles[0].id, id);
  assert.ok(guardados.at(-1).perfiles[0].textoApo.includes('LSC Fc 100 Hz'));
});

test('rechaza un EQ con líneas que MixxMatch no genera, sin guardar nada', async () => {
  const { c, apo } = preparar();
  await assert.rejects(c.aplicarTexto('Copy: L=R\nFilter 1: ON PK Fc 100 Hz Gain 1 dB Q 1', 'Malo'), /no admitida/);
  assert.equal((await c.estado()).perfiles.length, 0);
  assert.equal(apo.escrituras.length, 0);
});

test('al cambiar de salida suena el perfil de esa salida, o ninguno', async () => {
  const { c, apo } = preparar();
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'Over-ear');
  await pasarA(c, IEM);
  assert.equal((await c.estado()).perfilActivo, null, 'una salida sin perfil queda sin EQ');
  assert.equal(apo.sonando.modo, 'nada');

  await c.aplicarTexto(EQ_B, 'In-ear');
  await pasarA(c, AURICULARES);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'Over-ear' });
  await pasarA(c, IEM);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'In-ear' });

  // Elegir "sin EQ" con una salida también se recuerda
  await c.usarPerfil(null);
  await pasarA(c, AURICULARES);
  await pasarA(c, IEM);
  assert.equal(apo.sonando.modo, 'nada');
  assert.deepEqual((await c.estado()).asignaciones.map(a => a.salidaId), [AURICULARES.id]);
});

test('sin salida identificada o con la misma salida no escribe nada', async () => {
  const { c, apo, avisos } = preparar();
  await c.cambioDeSalida(AURICULARES, [AURICULARES]);
  await c.aplicarTexto(EQ_A, 'Over-ear');
  const escrituras = apo.escrituras.length;
  const cantidadAvisos = avisos.length;
  await c.cambioDeSalida(null, [AURICULARES]);
  await c.cambioDeSalida(AURICULARES, [AURICULARES]);
  assert.equal(apo.escrituras.length, escrituras);
  assert.equal(avisos.length, cantidadAvisos, 'sin cambios no avisa');
  await c.cambioDeSalida(AURICULARES, [AURICULARES, PARLANTES]);
  assert.equal(avisos.length, cantidadAvisos + 1, 'avisa si cambió la lista de salidas');
  // La misma salida con datos nuevos (por ejemplo, se instaló Equalizer APO) también avisa, sin escribir
  await c.cambioDeSalida({ ...AURICULARES, apo: false }, [AURICULARES, PARLANTES]);
  assert.equal(avisos.length, cantidadAvisos + 2);
  assert.equal((await c.estado()).salidaActual.apo, false);
  assert.equal(apo.escrituras.length, escrituras);
});

test('sin EQ automático no cambia al cambiar de salida; al activarlo recuerda lo que suena', async () => {
  const { c, apo, preferencias } = preparar();
  preferencias.eqAutomatico = false;
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'Over-ear');
  assert.deepEqual((await c.estado()).asignaciones, []);
  await pasarA(c, IEM);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'Over-ear' });

  preferencias.eqAutomatico = true;
  await c.asociarSalidaActual();
  const estado = await c.estado();
  assert.equal(estado.eqAutomatico, true);
  assert.deepEqual(estado.asignaciones, [{ salidaId: IEM.id, nombre: IEM.nombre, perfilId: estado.perfilActivo }]);
  assert.equal(apo.sonando.modo, 'eq', 'activarlo no cambia lo que suena');
});

test('apagar deja solo el preamp y el atajo alterna', async () => {
  const { c, apo } = preparar();
  assert.equal(await c.alternar(), null, 'sin EQ el atajo no hace nada');
  await assert.rejects(c.encender(false), /No hay ningún EQ/);

  await c.aplicarTexto(EQ_A, 'Over-ear');
  await c.encender(false);
  assert.equal(apo.sonando.modo, 'preamp');
  assert.equal((await c.estado()).encendido, false);
  assert.equal(await c.alternar(), true);
  assert.equal(apo.sonando.modo, 'eq');
  assert.equal(await c.alternar(), false);
  assert.equal(apo.sonando.modo, 'preamp');

  // Elegir otro perfil lo deja encendido
  await c.aplicarTexto(EQ_B, 'In-ear');
  assert.equal((await c.estado()).encendido, true);
});

test('el estado informa el preamp del perfil que suena', async () => {
  const { c } = preparar();
  assert.equal((await c.estado()).preampDb, null);
  await c.aplicarTexto(EQ_A, 'A');
  assert.equal((await c.estado()).preampDb, -6.2);
  // Apagado para comparar el preamp sigue puesto
  await c.encender(false);
  assert.equal((await c.estado()).preampDb, -6.2);
  await c.usarPerfil(null);
  assert.equal((await c.estado()).preampDb, null);

  assert.equal(preampDe('# Comentario\r\npreamp: 3 dB\r\nFilter 1: ON PK Fc 100 Hz Gain 1 dB Q 1'), 3);
  assert.equal(preampDe('GraphicEQ: 20 0; 100 1'), null);
  assert.equal(preampDe(undefined), null);
});

test('si Equalizer APO falla no cambia nada y el error queda en el estado', async () => {
  const { c, apo } = preparar();
  await c.aplicarTexto(EQ_A, 'Over-ear');
  const id = await idDe(c, 'Over-ear');
  apo.falla = true;
  await assert.rejects(c.usarPerfil(null), /no dejó escribir/);
  let estado = await c.estado();
  assert.equal(estado.perfilActivo, id);
  assert.match(estado.ultimoError, /no dejó escribir/);

  // Un cambio de salida que falla tampoco rompe nada
  await pasarA(c, IEM);
  assert.equal((await c.estado()).perfilActivo, id);

  apo.falla = false;
  await c.usarPerfil(null);
  estado = await c.estado();
  assert.equal(estado.perfilActivo, null);
  assert.equal(estado.ultimoError, null);
});

test('borrar un perfil quita sus asociaciones y, si sonaba, deja sin EQ', async () => {
  const { c, apo } = preparar();
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'Over-ear');
  await c.aplicarTexto(EQ_B, 'In-ear');
  const overEar = await idDe(c, 'Over-ear');
  const inEar = await idDe(c, 'In-ear');
  await c.asignar(IEM.id, inEar);

  const escrituras = apo.escrituras.length;
  await c.borrarPerfil(overEar);
  assert.equal(apo.escrituras.length, escrituras, 'borrar uno que no suena no escribe');

  await c.borrarPerfil(inEar);
  const estado = await c.estado();
  assert.equal(estado.perfiles.length, 0);
  assert.equal(estado.perfilActivo, null);
  assert.deepEqual(estado.asignaciones, []);
  assert.equal(apo.sonando.modo, 'nada');
  await assert.rejects(c.usarPerfil(inEar), /ya no está guardado/);
});

test('asignar un perfil a la salida actual lo hace sonar al instante', async () => {
  const { c, apo } = preparar();
  await c.aplicarTexto(EQ_A, 'Over-ear');
  await c.aplicarTexto(EQ_B, 'In-ear');
  const overEar = await idDe(c, 'Over-ear');
  await pasarA(c, AURICULARES);
  // La salida recién detectada no tenía perfil: quedó sin EQ
  assert.equal(apo.sonando.modo, 'nada');

  await c.asignar(PARLANTES.id, overEar);
  assert.equal(apo.sonando.modo, 'nada', 'otra salida no cambia lo que suena');
  assert.equal((await c.estado()).asignaciones.find(a => a.salidaId === PARLANTES.id).nombre, PARLANTES.nombre);
  await c.asignar(AURICULARES.id, overEar);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'Over-ear' });
  await assert.rejects(c.asignar('', overEar), /Falta la salida/);
  await assert.rejects(c.asignar('{no-conectada}', overEar), /no está conectada/);
  await assert.rejects(c.asignar(AURICULARES.id, 'no-existe'), /ya no está guardado/);

  // Una salida desconectada con perfil se puede cambiar (por ejemplo, dejarla sin EQ)
  await c.cambioDeSalida(AURICULARES, [AURICULARES]);
  await c.asignar(PARLANTES.id, null);
  assert.ok(!(await c.estado()).asignaciones.some(a => a.salidaId === PARLANTES.id));
});

test('las asociaciones guardadas con el nombre pasan al ID fijo de la salida', async () => {
  // Como quedan con la detección por Chromium o con ajustes de antes ({ salida: nombre })
  const { c, apo, guardados } = preparar({
    perfiles: [{ id: 'a', nombre: 'Over-ear', textoApo: EQ_A, actualizado: '2026-11-01T10:00:00.000Z' }],
    asignaciones: [{ salida: AURICULARES.nombre, perfilId: 'a' }]
  });
  await pasarA(c, AURICULARES);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'Over-ear' });
  assert.deepEqual(guardados.at(-1).asignaciones, [{ salidaId: AURICULARES.id, nombre: AURICULARES.nombre, perfilId: 'a' }]);

  // Y si después se vuelve a la detección por Chromium (ID = nombre), se reconoce por el nombre
  await c.cambioDeSalida({ id: PARLANTES.nombre, nombre: PARLANTES.nombre }, []);
  assert.equal(apo.sonando.modo, 'nada');
  await c.cambioDeSalida({ id: AURICULARES.nombre, nombre: AURICULARES.nombre }, []);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'Over-ear' });
});

test('las operaciones se hacen de a una y en el orden en que llegan', async () => {
  const { c, apo } = preparar();
  await Promise.all([
    c.aplicarTexto(EQ_A, 'Over-ear'),
    c.alternar(),
    c.alternar(),
    c.usarPerfil(null)
  ]);
  assert.deepEqual(apo.escrituras, ['eq', 'preamp', 'eq', 'nada']);
});

test('con demasiados perfiles descarta los más viejos que no se usan', async () => {
  const perfiles = Array.from({ length: MAXIMO_PERFILES }, (_, i) => ({
    id: `p${i}`, nombre: `Perfil ${i}`, textoApo: EQ_A, actualizado: new Date(Date.UTC(2026, 0, i + 1)).toISOString()
  }));
  // El más viejo (p0) está asociado a una salida: se descarta el siguiente (p1)
  const { c } = preparar({ perfiles, asignaciones: [{ salidaId: '{iem}', nombre: 'IEM', perfilId: 'p0' }] });
  await c.aplicarTexto(EQ_B, 'Nuevo');
  const ids = (await c.estado()).perfiles.map(p => p.id);
  assert.equal(ids.length, MAXIMO_PERFILES);
  assert.ok(ids.includes('p0'));
  assert.ok(!ids.includes('p1'));
});

test('en una salida sin perfil suena lo que diga la preferencia', async () => {
  const { c, apo, preferencias } = preparar();
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'A');
  await c.aplicarTexto(EQ_B, 'B');
  const idA = await idDe(c, 'A');
  const idB = await idDe(c, 'B');

  // Por defecto: ninguno
  await pasarA(c, PARLANTES);
  assert.equal((await c.estado()).perfilActivo, null);

  // Mantener lo que venía sonando (y no queda asociado a la salida nueva por haber pasado)
  preferencias.regla = 'mantener';
  await pasarA(c, AURICULARES);
  assert.equal((await c.estado()).perfilActivo, idB);
  const escriturasAntes = apo.escrituras.length;
  await pasarA(c, IEM);
  assert.equal((await c.estado()).perfilActivo, idB);
  assert.equal(apo.escrituras.length, escriturasAntes);
  assert.equal((await c.estado()).asignaciones.some(a => a.salidaId === IEM.id), false);

  // Perfil por defecto; si ya no existe, ninguno
  preferencias.regla = 'porDefecto';
  preferencias.perfilPorDefecto = idA;
  await pasarA(c, PARLANTES);
  assert.equal((await c.estado()).perfilActivo, idA);
  preferencias.perfilPorDefecto = 'borrado';
  await pasarA(c, IEM);
  assert.equal((await c.estado()).perfilActivo, null);
  // Una salida con perfil propio no depende de la regla
  await pasarA(c, AURICULARES);
  assert.equal((await c.estado()).perfilActivo, idB);
});

test('rotar pasa al perfil siguiente o anterior dando la vuelta', async () => {
  const { c, apo } = preparar();
  assert.equal(await c.rotar(1), null);
  await c.aplicarTexto(EQ_A, 'A');
  await c.aplicarTexto(EQ_B, 'B');
  await c.aplicarTexto(EQ_A, 'C');

  assert.equal(await c.rotar(1), 'A');
  assert.equal(await c.rotar(1), 'B');
  assert.equal(await c.rotar(-1), 'A');
  assert.equal(await c.rotar(-1), 'C');
  assert.equal(apo.sonando.nombre, 'C');
  // Sin EQ, siguiente arranca por el primero y anterior por el último
  await c.usarPerfil(null);
  assert.equal(await c.rotar(-1), 'C');
  await c.usarPerfil(null);
  assert.equal(await c.rotar(1), 'A');
  // Si estaba apagado para comparar, queda encendido
  await c.encender(false);
  await c.rotar(1);
  assert.equal((await c.estado()).encendido, true);
});

test('el volumen o el formato de una salida que cambian se avisan sin tocar el EQ', async () => {
  const { c, apo, avisos } = preparar();
  await pasarA(c, AURICULARES);
  await c.aplicarTexto(EQ_A, 'A');
  const escrituras = apo.escrituras.length;
  const antes = avisos.length;
  await c.cambioDeSalida({ ...AURICULARES, volumen: 55 }, [{ ...AURICULARES, volumen: 55 }, IEM, PARLANTES]);
  const estado = await c.estado();
  assert.equal(estado.salidaActual.volumen, 55);
  assert.equal(estado.salidas[0].volumen, 55);
  assert.equal(avisos.length, antes + 1);
  assert.equal(apo.escrituras.length, escrituras);
  // Lo que no tiene la forma esperada queda en null
  await c.cambioDeSalida({ ...AURICULARES, volumen: 140, formato: { hz: 'x' }, silencio: 'no' }, TODAS);
  assert.deepEqual(
    (({ formato, volumen, silencio }) => ({ formato, volumen, silencio }))((await c.estado()).salidaActual),
    { formato: null, volumen: null, silencio: null }
  );
});

test('al volver de la suspensión solo reescribe si Equalizer APO no tiene lo que tiene que sonar', async () => {
  const { c, apo } = preparar();
  // Sin perfil y sin filtros: nada que hacer
  assert.equal(await c.reaplicar(), false);
  await c.aplicarTexto(EQ_A, 'A');
  const escrituras = apo.escrituras.length;
  assert.equal(await c.reaplicar(), false);
  assert.equal(apo.escrituras.length, escrituras);

  // Alguien vació el archivo mientras la PC dormía: vuelve a sonar
  apo.sonando = { modo: 'nada', nombre: null };
  assert.equal(await c.reaplicar(), true);
  assert.deepEqual(apo.sonando, { modo: 'eq', nombre: 'A' });

  // Apagado para comparar, el archivo no tiene que tener filtros
  await c.encender(false);
  apo.sonando = { modo: 'eq', nombre: 'A' };
  assert.equal(await c.reaplicar(), true);
  assert.equal(apo.sonando.modo, 'preamp');

  // MixxMatch fuera de la configuración de Equalizer APO: se vuelve a incluir
  await c.encender(true);
  const estadoReal = apo.estado;
  apo.estado = async () => ({ ...(await estadoReal()), incluido: false });
  assert.equal(await c.reaplicar(), true);

  // Sin Equalizer APO no hace nada; si escribir falla, el error queda en el estado
  apo.estado = async () => ({ disponible: false, motivo: 'No está' });
  assert.equal(await c.reaplicar(), false);
  apo.estado = estadoReal;
  apo.sonando = { modo: 'nada', nombre: null };
  apo.falla = true;
  assert.equal(await c.reaplicar(), true);
  assert.match((await c.estado()).ultimoError, /no dejó escribir/);
});
