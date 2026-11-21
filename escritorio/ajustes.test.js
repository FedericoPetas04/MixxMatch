// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LOS AJUSTES GUARDADOS
// Validación de lo que se lee, conversión del archivo de la versión anterior (con su copia),
// archivos dañados o de una versión más nueva y el almacén con un solo escritor.
// Todo en una carpeta temporal. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { VERSION, normalizarEq, normalizarDocumento, leerDocumento, preferenciaAlArrancar, guardarDocumento, crearAlmacen } = require('./ajustes');
const { ATAJOS, preferenciasIniciales } = require('./preferencias');

const EQ_A = 'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain -3.5 dB Q 0.7';
const PERFIL = { id: 'a', nombre: 'Over-ear', textoApo: EQ_A, actualizado: '2026-11-01T10:00:00.000Z' };

// Archivo como lo escribía la versión anterior: sin "version" y todo en un solo nivel
const ARCHIVO_V1 = {
  perfiles: [PERFIL],
  perfilActivo: 'a',
  encendido: false,
  eqAutomatico: false,
  asignaciones: [{ salidaId: '{auriculares}', nombre: 'Auriculares', perfilId: 'a' }],
  atajo: null,
  avisoBandeja: true
};

// Las dos preferencias que ya existían en la versión anterior del archivo
const deAntes = p => ({ audio: { eqAutomatico: p.audio.eqAutomatico }, atajos: { alternarEq: p.atajos.alternarEq } });

// Corre el test con una carpeta temporal y la borra al terminar
async function conCarpeta(funcion) {
  const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'mixxmatch-ajustes-'));
  try {
    await funcion(path.join(carpeta, 'sub', 'ajustes-escritorio.json'), carpeta);
  } finally {
    await fs.rm(carpeta, { recursive: true, force: true });
  }
}

test('la parte del EQ descarta lo que no tiene la forma esperada', () => {
  const eq = normalizarEq({
    perfiles: [
      PERFIL,
      { id: 'a', nombre: 'Repetido', textoApo: EQ_A },
      { id: 'b', nombre: '', textoApo: EQ_A },
      { id: 'c', nombre: 'Sin texto' },
      null
    ],
    perfilActivo: 'b',
    encendido: 'sí',
    asignaciones: [
      { salidaId: '{iem}', nombre: 'IEM', perfilId: 'a' },
      { salidaId: '{iem}', nombre: 'Repetida', perfilId: 'a' },
      { salida: 'Parlantes', perfilId: 'a' },
      { salidaId: '{otra}', nombre: 'Otra', perfilId: 'x' },
      { perfilId: 'a' }
    ]
  });
  assert.deepEqual(eq.perfiles.map(p => p.id), ['a']);
  assert.equal(eq.perfilActivo, null);
  assert.equal(eq.encendido, true);
  assert.deepEqual(eq.asignaciones, [
    { salidaId: '{iem}', nombre: 'IEM', perfilId: 'a' },
    { salidaId: 'Parlantes', nombre: 'Parlantes', perfilId: 'a' }
  ]);
  assert.deepEqual(normalizarEq('cualquier cosa'), { perfiles: [], perfilActivo: null, encendido: true, asignaciones: [] });
});

test('un documento de la versión anterior pasa a la forma actual sin perder nada', () => {
  const documento = normalizarDocumento(ARCHIVO_V1);
  assert.equal(documento.version, VERSION);
  assert.deepEqual(documento.eq, {
    perfiles: [PERFIL],
    perfilActivo: 'a',
    encendido: false,
    asignaciones: [{ salidaId: '{auriculares}', nombre: 'Auriculares', perfilId: 'a' }]
  });
  assert.deepEqual(deAntes(documento.preferencias), { audio: { eqAutomatico: false }, atajos: { alternarEq: null } });
  assert.deepEqual(documento.interno, { avisoBandeja: true, ventana: null, tema: null, mini: null, primerArranqueHecho: false });

  // Un atajo que ya no existe vuelve al inicial; lo que no estaba toma el valor inicial
  const conAtajoViejo = normalizarDocumento({ perfiles: [], atajo: 'Ctrl+Alt+E' });
  assert.deepEqual(deAntes(conAtajoViejo.preferencias), { audio: { eqAutomatico: true }, atajos: { alternarEq: ATAJOS[0] } });
  assert.deepEqual(normalizarDocumento(null).preferencias, preferenciasIniciales());
  assert.deepEqual(normalizarDocumento([1, 2]).eq.perfiles, []);
});

test('antes de arrancar lee una preferencia guardada, o la inicial si no hay archivo o está dañado', async () => {
  await conCarpeta(async ruta => {
    assert.equal(preferenciaAlArrancar(ruta, 'avanzado', 'aceleracion'), true);
    await guardarDocumento(ruta, normalizarDocumento({ version: VERSION, preferencias: { avanzado: { aceleracion: false } } }));
    assert.equal(preferenciaAlArrancar(ruta, 'avanzado', 'aceleracion'), false);
    for (const danado of ['{', '[1]', '"x"', '{"version":2,"preferencias":{"avanzado":{"aceleracion":"no"}}}']) {
      await fs.writeFile(ruta, danado);
      assert.equal(preferenciaAlArrancar(ruta, 'avanzado', 'aceleracion'), true, danado);
    }
  });
});

test('sin archivo devuelve los valores iniciales; lo guardado se lee igual', async () => {
  await conCarpeta(async ruta => {
    const nuevo = await leerDocumento(ruta);
    assert.equal(nuevo.origen, 'nuevo');
    assert.deepEqual(nuevo.documento, normalizarDocumento(null));

    const documento = normalizarDocumento({
      version: VERSION,
      eq: { perfiles: [PERFIL], perfilActivo: 'a', encendido: false, asignaciones: [] },
      preferencias: { audio: { eqAutomatico: false }, atajos: { alternarEq: ATAJOS[2] } },
      interno: { avisoBandeja: true }
    });
    await guardarDocumento(ruta, documento);
    assert.deepEqual(await leerDocumento(ruta), { documento, origen: 'actual' });
    assert.equal(JSON.parse(await fs.readFile(ruta, 'utf8')).version, VERSION);
  });
});

test('el archivo de la versión anterior se convierte y queda una copia, que no se pisa', async () => {
  await conCarpeta(async ruta => {
    const copia = ruta.replace('.json', '.v1.json');
    const original = JSON.stringify(ARCHIVO_V1);
    await fs.mkdir(path.dirname(ruta), { recursive: true });
    await fs.writeFile(ruta, original);

    const leido = await leerDocumento(ruta);
    assert.equal(leido.origen, 'migrado');
    assert.equal(leido.documento.eq.perfilActivo, 'a');
    assert.equal(leido.documento.preferencias.audio.eqAutomatico, false);
    assert.equal(await fs.readFile(copia, 'utf8'), original);

    // Mientras no se guarde, el archivo sigue siendo el viejo: leerlo de nuevo no cambia la copia
    await fs.writeFile(ruta, JSON.stringify({ ...ARCHIVO_V1, perfilActivo: null }));
    assert.equal((await leerDocumento(ruta)).origen, 'migrado');
    assert.equal(await fs.readFile(copia, 'utf8'), original);

    await guardarDocumento(ruta, leido.documento);
    assert.deepEqual(await leerDocumento(ruta), { documento: leido.documento, origen: 'actual' });
  });
});

test('un archivo dañado vuelve a los iniciales y queda una copia para recuperarlo', async () => {
  await conCarpeta(async ruta => {
    await fs.mkdir(path.dirname(ruta), { recursive: true });
    for (const contenido of ['{ esto no es JSON', '"un texto"', '[1, 2]']) {
      await fs.writeFile(ruta, contenido);
      const leido = await leerDocumento(ruta);
      assert.equal(leido.origen, 'invalido');
      assert.deepEqual(leido.documento, normalizarDocumento(null));
      assert.equal(await fs.readFile(ruta.replace('.json', '.invalido.json'), 'utf8'), contenido);
    }
  });
});

test('de un archivo de una versión más nueva queda una copia antes de usarlo', async () => {
  await conCarpeta(async ruta => {
    const futuro = JSON.stringify({ version: VERSION + 1, eq: { perfiles: [PERFIL], perfilActivo: 'a' }, algoNuevo: { x: 1 } });
    await fs.mkdir(path.dirname(ruta), { recursive: true });
    await fs.writeFile(ruta, futuro);

    const leido = await leerDocumento(ruta);
    assert.equal(leido.origen, 'posterior');
    assert.equal(leido.documento.version, VERSION);
    assert.equal(leido.documento.eq.perfilActivo, 'a');
    assert.equal(await fs.readFile(ruta.replace('.json', `.v${VERSION + 1}.json`), 'utf8'), futuro);
  });
});

test('el almacén guarda cada parte sin pisar las otras, aunque lleguen juntas', async () => {
  await conCarpeta(async ruta => {
    const almacen = crearAlmacen({ ruta, documento: normalizarDocumento(null) });
    await Promise.all([
      almacen.guardar('eq', { perfiles: [PERFIL], perfilActivo: 'a', encendido: true, asignaciones: [] }),
      almacen.guardar('preferencias', { audio: { eqAutomatico: false }, atajos: { alternarEq: null } }),
      almacen.guardar('interno', { avisoBandeja: true })
    ]);

    const { documento, origen } = await leerDocumento(ruta);
    assert.equal(origen, 'actual');
    assert.equal(documento.eq.perfilActivo, 'a');
    assert.deepEqual(deAntes(documento.preferencias), { audio: { eqAutomatico: false }, atajos: { alternarEq: null } });
    assert.deepEqual(documento.interno, { avisoBandeja: true, ventana: null, tema: null, mini: null, primerArranqueHecho: false });

    // Lo que devuelve es una copia: cambiarla no cambia lo guardado; lo inválido se descarta al guardar
    almacen.leer('eq').perfiles.length = 0;
    assert.equal(almacen.leer('eq').perfiles.length, 1);
    await almacen.guardar('preferencias', { audio: { eqAutomatico: 'no' }, otra: { cosa: 1 } });
    assert.deepEqual(almacen.leer('preferencias'), preferenciasIniciales());
  });
});

test('si no se puede escribir, el almacén avisa y sigue sirviendo para la escritura siguiente', async () => {
  await conCarpeta(async (ruta, carpeta) => {
    // La "carpeta" del archivo es en realidad un archivo: no se puede crear nada adentro
    const bloqueada = path.join(carpeta, 'bloqueo');
    await fs.writeFile(bloqueada, '');
    const roto = crearAlmacen({ ruta: path.join(bloqueada, 'ajustes-escritorio.json'), documento: null });
    await assert.rejects(roto.guardar('interno', { avisoBandeja: true }));
    assert.deepEqual(roto.leer('interno'), { avisoBandeja: true, ventana: null, tema: null, mini: null, primerArranqueHecho: false });

    const sano = crearAlmacen({ ruta, documento: null });
    await sano.guardar('interno', { avisoBandeja: true });
    assert.equal((await leerDocumento(ruta)).documento.interno.avisoBandeja, true);
  });
});
