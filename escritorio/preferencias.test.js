// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LAS PREFERENCIAS
// Esquema, valores iniciales, validación de cada cambio (rutas y valores), restablecer por sección
// y avisos de cambio. No tocan el disco. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { ATAJOS, ESQUEMA, preferenciasIniciales, normalizarPreferencias, crearPreferencias } = require('./preferencias');

// Las dos preferencias con las que se prueban los cambios
const dos = p => ({ audio: { eqAutomatico: p.audio.eqAutomatico }, atajos: { alternarEq: p.atajos.alternarEq } });

// Almacén de prueba: anota lo que se guarda y cada aviso de cambio
function preparar(iniciales) {
  const guardados = [];
  const avisos = [];
  const preferencias = crearPreferencias({
    iniciales,
    guardar: async p => { guardados.push(p); },
    alCambiar: async (p, cambios) => { avisos.push(cambios); }
  });
  return { preferencias, guardados, avisos };
}

test('cada preferencia del esquema tiene un valor inicial válido', () => {
  const iniciales = preferenciasIniciales();
  assert.deepEqual(dos(iniciales), { audio: { eqAutomatico: true }, atajos: { alternarEq: ATAJOS[0] } });
  assert.deepEqual(Object.keys(iniciales), ['general', 'apariencia', 'graficos', 'audio', 'atajos', 'notificaciones', 'actualizaciones', 'privacidad', 'avanzado']);
  assert.equal(iniciales.apariencia.tema, 'sistema');
  assert.equal(iniciales.avanzado.apiUrl, null);
  assert.equal(iniciales.avanzado.aceleracion, true);
  // Avisos: el cambio de perfil del EQ automático y los errores sí; el cambio de salida y el sonido, no
  assert.deepEqual(iniciales.notificaciones, { cambioSalida: false, perfilAutomatico: true, errores: true, sonido: false });
  // Actualizaciones automáticas, solo versiones estables
  assert.deepEqual(iniciales.actualizaciones, { automaticas: true, canal: 'estable' });
  assert.deepEqual(Object.keys(iniciales), Object.keys(ESQUEMA));
  assert.deepEqual(normalizarPreferencias(iniciales), iniciales);
});

test('lo que no tiene la forma esperada vuelve al valor inicial y lo desconocido se descarta', () => {
  assert.deepEqual(normalizarPreferencias(null), preferenciasIniciales());
  assert.deepEqual(normalizarPreferencias('texto'), preferenciasIniciales());
  assert.deepEqual(
    normalizarPreferencias({ audio: { eqAutomatico: 'no', otra: 1 }, atajos: { alternarEq: 'Ctrl+Alt+E' }, inventada: { x: 1 } }),
    preferenciasIniciales()
  );
  assert.deepEqual(
    dos(normalizarPreferencias({ audio: { eqAutomatico: false }, atajos: { alternarEq: null } })),
    { audio: { eqAutomatico: false }, atajos: { alternarEq: null } }
  );
  // Solo las preferencias que lo declaran aceptan null
  assert.equal(normalizarPreferencias({ audio: { eqAutomatico: null } }).audio.eqAutomatico, true);
});

test('cambiar guarda, avisa qué cambió y devuelve copias', async () => {
  const { preferencias, guardados, avisos } = preparar();
  await preferencias.cambiar('audio.eqAutomatico', false);
  await preferencias.cambiar('atajos.alternarEq', ATAJOS[2]);
  await preferencias.cambiar('atajos.alternarEq', null);

  assert.equal(preferencias.valor('audio.eqAutomatico'), false);
  assert.equal(preferencias.valor('atajos.alternarEq'), null);
  assert.deepEqual(dos(guardados.at(-1)), { audio: { eqAutomatico: false }, atajos: { alternarEq: null } });
  assert.deepEqual(avisos, [
    [{ ruta: 'audio.eqAutomatico', valor: false, anterior: true }],
    [{ ruta: 'atajos.alternarEq', valor: ATAJOS[2], anterior: ATAJOS[0] }],
    [{ ruta: 'atajos.alternarEq', valor: null, anterior: ATAJOS[2] }]
  ]);

  preferencias.leer().audio.eqAutomatico = true;
  assert.equal(preferencias.valor('audio.eqAutomatico'), false);
});

test('un cambio al mismo valor no guarda ni avisa', async () => {
  const { preferencias, guardados, avisos } = preparar();
  await preferencias.cambiar('audio.eqAutomatico', true);
  assert.equal(guardados.length, 0);
  assert.equal(avisos.length, 0);
});

test('rechaza las rutas que no existen y los valores que no corresponden, sin cambiar nada', async () => {
  const { preferencias, guardados } = preparar();
  for (const ruta of ['audio', 'audio.otra', 'inventada.clave', 'audio.eqAutomatico.mas', '__proto__.polluted', 'constructor.prototype', 'audio.__proto__', '', 7, null]) {
    await assert.rejects(preferencias.cambiar(ruta, true), /Esa preferencia no existe/, String(ruta));
  }
  await assert.rejects(preferencias.cambiar('audio.eqAutomatico', 'sí'), /no sirve para esta preferencia/);
  await assert.rejects(preferencias.cambiar('audio.eqAutomatico', null), /no sirve para esta preferencia/);
  await assert.rejects(preferencias.cambiar('atajos.alternarEq', 'Ctrl+Alt+E'), /equivale a AltGr/);
  await assert.rejects(preferencias.cambiar('atajos.alternarEq', { toString: () => ATAJOS[0] }), /no sirve para esta preferencia/);
  assert.throws(() => preferencias.valor('audio.otra'), /Esa preferencia no existe/);

  assert.equal(guardados.length, 0);
  assert.deepEqual(preferencias.leer(), preferenciasIniciales());
  assert.equal({}.polluted, undefined);
});

test('restablecer vuelve una sección o todas a los valores iniciales', async () => {
  const { preferencias, avisos } = preparar({ audio: { eqAutomatico: false }, atajos: { alternarEq: null } });

  await preferencias.restablecer('atajos');
  assert.deepEqual(dos(preferencias.leer()), { audio: { eqAutomatico: false }, atajos: { alternarEq: ATAJOS[0] } });
  assert.deepEqual(avisos.at(-1), [{ ruta: 'atajos.alternarEq', valor: ATAJOS[0], anterior: null }]);

  await preferencias.restablecer();
  assert.deepEqual(preferencias.leer(), preferenciasIniciales());
  await assert.rejects(preferencias.restablecer('inventada'), /Esa sección de preferencias no existe/);
  await assert.rejects(preferencias.restablecer('__proto__'), /Esa sección de preferencias no existe/);
});

test('los cambios se aplican de a uno y en orden; si no se puede guardar, el cambio queda igual', async () => {
  const orden = [];
  const preferencias = crearPreferencias({
    guardar: async () => { throw new Error('disco lleno'); },
    alCambiar: async (p, cambios) => {
      await new Promise(resolver => setTimeout(resolver, cambios[0].valor === ATAJOS[1] ? 20 : 0));
      orden.push(cambios[0].valor);
    }
  });
  await Promise.all([
    preferencias.cambiar('atajos.alternarEq', ATAJOS[1]),
    preferencias.cambiar('atajos.alternarEq', ATAJOS[2]),
    preferencias.cambiar('atajos.alternarEq', null)
  ]);
  assert.deepEqual(orden, [ATAJOS[1], ATAJOS[2], null]);
  assert.equal(preferencias.valor('atajos.alternarEq'), null);
});

test('cada tipo de preferencia valida su valor', async () => {
  const { preferencias } = preparar();
  // Números: dentro del rango y en pasos
  await preferencias.cambiar('apariencia.escala', 120);
  for (const malo of [70, 160, 125, '110', NaN]) await assert.rejects(preferencias.cambiar('apariencia.escala', malo), /no sirve/);
  // Opciones, también numéricas
  await preferencias.cambiar('graficos.suavizado', 6);
  await assert.rejects(preferencias.cambiar('graficos.suavizado', 5), /no sirve/);
  await assert.rejects(preferencias.cambiar('apariencia.tema', 'inventado'), /no sirve/);
  // Texto de una línea, con null permitido
  await preferencias.cambiar('audio.perfilPorDefecto', 'id-de-perfil');
  await preferencias.cambiar('audio.perfilPorDefecto', null);
  for (const malo of ['', 'x'.repeat(65), 'a\nb', 7]) await assert.rejects(preferencias.cambiar('audio.perfilPorDefecto', malo), /no sirve/);
  // Dirección del servidor: se guarda solo el origen
  await preferencias.cambiar('avanzado.apiUrl', 'https://api.example.test/');
  assert.equal(preferencias.valor('avanzado.apiUrl'), 'https://api.example.test');
  await preferencias.cambiar('avanzado.apiUrl', 'http://localhost:3000');
  for (const mala of ['ftp://x.test', 'https://x.test/ruta', 'https://usuario:clave@x.test', 'javascript:alert(1)', "https://x.test; script-src *", 'x']) {
    await assert.rejects(preferencias.cambiar('avanzado.apiUrl', mala), /dirección del servidor/, mala);
  }
  assert.equal(preferencias.valor('avanzado.apiUrl'), 'http://localhost:3000');
});

test('los atajos se ordenan, explican por qué no sirven y no se repiten entre acciones', async () => {
  const { preferencias } = preparar();
  await preferencias.cambiar('atajos.perfilSiguiente', 'shift+ctrl+f11');
  assert.equal(preferencias.valor('atajos.perfilSiguiente'), 'Ctrl+Shift+F11');
  await assert.rejects(preferencias.cambiar('atajos.perfilAnterior', 'Ctrl+Shift+F11'), /ya lo usa otra acción/);
  await assert.rejects(preferencias.cambiar('atajos.perfilAnterior', ATAJOS[0]), /ya lo usa otra acción/);
  await assert.rejects(preferencias.cambiar('atajos.perfilAnterior', 'F5'), /tiene que llevar Ctrl, Alt o Shift/);
  await assert.rejects(preferencias.cambiar('atajos.perfilAnterior', 'Ctrl+C'), /dos modificadores/);
  await assert.rejects(preferencias.cambiar('atajos.perfilAnterior', 'Alt+F4'), /Windows ya usa/);
  // Volver a poner el mismo atajo en la misma acción no es un conflicto
  await preferencias.cambiar('atajos.perfilSiguiente', 'Ctrl+Shift+F11');
  // Al leer del disco, si dos acciones comparten atajo lo conserva la primera
  const leidas = normalizarPreferencias({ atajos: { alternarEq: 'Ctrl+Shift+F9', perfilSiguiente: 'Ctrl+Shift+F9', mostrarVentana: 'Ctrl+Shift+M' } });
  assert.deepEqual(leidas.atajos, { alternarEq: 'Ctrl+Shift+F9', perfilSiguiente: null, perfilAnterior: null, mostrarVentana: 'Ctrl+Shift+M', miniVentana: null });
});

test('importar cambia lo que el archivo trae bien, deja lo demás y avisa solo lo que cambió', async () => {
  const { preferencias, avisos } = preparar();
  await preferencias.cambiar('apariencia.escala', 120);
  await preferencias.cambiar('graficos.rejilla', false);
  await preferencias.importar({ apariencia: { tema: 'dark', escala: 999 }, audio: { eqAutomatico: false }, inventada: { x: 1 }, __proto__: { y: 1 } });
  assert.equal(preferencias.valor('apariencia.tema'), 'dark');
  // El valor que no sirve y lo que el archivo no trae quedan como estaban
  assert.equal(preferencias.valor('apariencia.escala'), 120);
  assert.equal(preferencias.valor('graficos.rejilla'), false);
  assert.equal(preferencias.valor('audio.eqAutomatico'), false);
  assert.deepEqual(avisos.at(-1).map(c => c.ruta).sort(), ['apariencia.tema', 'audio.eqAutomatico']);
  for (const malo of [null, 'texto', [1]]) await assert.rejects(preferencias.importar(malo), /no tiene preferencias/);
});
