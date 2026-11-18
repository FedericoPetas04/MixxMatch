// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL TAMAÑO, LA POSICIÓN Y LOS COLORES DE LA VENTANA
// Qué se guarda, qué se descarta y dónde abre la ventana según las pantallas conectadas.
// Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TAMANO_INICIAL, TAMANO_MINIMO, normalizarVentana, normalizarTema, temaDeArranque, limitesDeArranque, estadoParaGuardar
} = require('./estadoVentana');

// Áreas útiles de dos pantallas: la principal y otra a la derecha, más chica
const PRINCIPAL = { x: 0, y: 0, width: 1920, height: 1040 };
const SEGUNDA = { x: 1920, y: 0, width: 1366, height: 728 };

test('lo guardado de la ventana se descarta si no tiene la forma esperada', () => {
  assert.deepEqual(normalizarVentana({ x: 10, y: 20, ancho: 1200, alto: 800, maximizada: true, otra: 1 }), { x: 10, y: 20, ancho: 1200, alto: 800, maximizada: true });
  assert.equal(normalizarVentana({ x: -1900, y: -8, ancho: 1200, alto: 800 }).maximizada, false);
  for (const malo of [null, 'texto', [], {}, { x: 0, y: 0, ancho: 300, alto: 200 }, { x: 0.5, y: 0, ancho: 1200, alto: 800 }, { x: '0', y: 0, ancho: 1200, alto: 800 }, { x: 0, y: 0, ancho: 1e9, alto: 800 }, { x: NaN, y: 0, ancho: 1200, alto: 800 }]) {
    assert.equal(normalizarVentana(malo), null, JSON.stringify(malo));
  }
});

test('los colores de la ventana solo aceptan #rrggbb', () => {
  assert.deepEqual(normalizarTema({ fondo: '#4C0519', texto: '#FFE4E6', otra: 1 }), { fondo: '#4c0519', texto: '#ffe4e6' });
  for (const malo of [null, {}, { fondo: '#fff', texto: '#000000' }, { fondo: 'red', texto: '#000000' }, { fondo: '#000000' }, { fondo: 'rgba(0,0,0,1)', texto: '#000000' }, { fondo: '#000000; x', texto: '#000000' }]) {
    assert.equal(normalizarTema(malo), null, JSON.stringify(malo));
  }
  // Sin colores guardados, abre con el claro u oscuro del sistema
  assert.deepEqual(temaDeArranque(null, false), { fondo: '#FAFAFA', texto: '#1f2937' });
  assert.deepEqual(temaDeArranque({ fondo: 'x' }, true), { fondo: '#111118', texto: '#f3f4f6' });
  assert.deepEqual(temaDeArranque({ fondo: '#020617', texto: '#f8fafc' }, false), { fondo: '#020617', texto: '#f8fafc' });
});

test('la primera vez abre con el tamaño inicial, centrada y sin pasarse de la pantalla', () => {
  assert.deepEqual(limitesDeArranque(null, [PRINCIPAL]), { width: TAMANO_INICIAL.ancho, height: TAMANO_INICIAL.alto, maximizada: false });
  // Pantalla más chica que el tamaño inicial (una notebook): abre maximizada
  assert.deepEqual(limitesDeArranque(null, [{ x: 0, y: 0, width: 1280, height: 680 }]), { width: 1280, height: 680, maximizada: true });
  assert.equal(limitesDeArranque(null, [{ x: 0, y: 0, width: 1920, height: 860 }]).maximizada, true);
  // Con algo guardado manda lo guardado, aunque haya que achicarlo
  assert.equal(limitesDeArranque({ x: 0, y: 0, ancho: 1440, alto: 900, maximizada: false }, [{ x: 0, y: 0, width: 1280, height: 680 }]).maximizada, false);
  // Sin datos de pantallas igual devuelve un tamaño
  assert.deepEqual(limitesDeArranque(undefined, undefined), { width: TAMANO_INICIAL.ancho, height: TAMANO_INICIAL.alto, maximizada: false });
  assert.deepEqual(limitesDeArranque({ ancho: 'x' }, [null, 'x', { x: 0, y: 0, width: 0, height: 10 }]), { width: TAMANO_INICIAL.ancho, height: TAMANO_INICIAL.alto, maximizada: false });
});

test('vuelve a donde estaba si esa pantalla sigue conectada', () => {
  const guardado = { x: 2000, y: 20, ancho: 1100, alto: 700, maximizada: false };
  assert.deepEqual(limitesDeArranque(guardado, [PRINCIPAL, SEGUNDA]), { x: 2000, y: 20, width: 1100, height: 700, maximizada: false });
  // Maximizada: se recuerda también el tamaño sin maximizar
  assert.deepEqual(limitesDeArranque({ ...guardado, maximizada: true }, [PRINCIPAL, SEGUNDA]), { x: 2000, y: 20, width: 1100, height: 700, maximizada: true });
});

test('si la pantalla donde estaba ya no está, vuelve a la principal', () => {
  const guardado = { x: 2000, y: 20, ancho: 1100, alto: 700, maximizada: false };
  assert.deepEqual(limitesDeArranque(guardado, [PRINCIPAL]), { width: 1100, height: 700, maximizada: false });
  // Una posición muy fuera de todas las pantallas tampoco se usa
  assert.deepEqual(limitesDeArranque({ ...guardado, x: -5000, y: 4000 }, [PRINCIPAL, SEGUNDA]), { width: 1100, height: 700, maximizada: false });
  // Con la barra de título apenas asomando por abajo, tampoco
  assert.equal(limitesDeArranque({ ...guardado, x: 100, y: 1030 }, [PRINCIPAL]).x, undefined);
});

test('si no entra en su pantalla, se achica y se corre para quedar entera', () => {
  // Estaba en la segunda pantalla con un tamaño que ahora no entra (cambió la resolución)
  const grande = { x: 2100, y: 100, ancho: 1500, alto: 900, maximizada: false };
  assert.deepEqual(limitesDeArranque(grande, [PRINCIPAL, SEGUNDA]), { x: 1920, y: 0, width: 1366, height: 728, maximizada: false });
  // Asomaba por la izquierda y por arriba de la principal: se corre adentro
  assert.deepEqual(limitesDeArranque({ x: -300, y: -10, ancho: 1200, alto: 800 }, [PRINCIPAL]), { x: 0, y: 0, width: 1200, height: 800, maximizada: false });
  // Se pasaba por la derecha y por abajo
  assert.deepEqual(limitesDeArranque({ x: 1000, y: 500, ancho: 1200, alto: 800 }, [PRINCIPAL]), { x: 720, y: 240, width: 1200, height: 800, maximizada: false });
});

test('lo que se guarda sale de los límites sin maximizar', () => {
  assert.deepEqual(estadoParaGuardar({ x: 10.4, y: 20.6, width: 1280, height: 720 }, false), { x: 10, y: 21, ancho: 1280, alto: 720, maximizada: false });
  assert.deepEqual(estadoParaGuardar({ x: 0, y: 0, width: 800, height: 500 }, true), { x: 0, y: 0, ancho: TAMANO_MINIMO.ancho, alto: TAMANO_MINIMO.alto, maximizada: true });
  assert.equal(estadoParaGuardar(null, false), null);
  assert.equal(estadoParaGuardar({ x: 0, y: 0 }, false), null);
});

test('la mini ventana vuelve a su lugar si sigue entera en una pantalla; si no, abajo a la derecha', () => {
  const { limitesDeMini, normalizarMini, TAMANO_MINI } = require('./estadoVentana');
  const tamano = { width: TAMANO_MINI.ancho, height: TAMANO_MINI.alto };
  assert.deepEqual(limitesDeMini({ x: 100, y: 200 }, [PRINCIPAL]), { ...tamano, x: 100, y: 200 });
  assert.deepEqual(limitesDeMini({ x: 2000, y: 100 }, [PRINCIPAL, SEGUNDA]), { ...tamano, x: 2000, y: 100 });
  const porDefecto = { ...tamano, x: 1920 - tamano.width - 24, y: 1040 - tamano.height - 24 };
  assert.deepEqual(limitesDeMini(null, [PRINCIPAL]), porDefecto);
  // La pantalla donde estaba ya no está, o quedaba cortada por un borde
  assert.deepEqual(limitesDeMini({ x: 2000, y: 100 }, [PRINCIPAL]), porDefecto);
  assert.deepEqual(limitesDeMini({ x: 1800, y: 100 }, [PRINCIPAL]), porDefecto);
  assert.deepEqual(limitesDeMini({ x: 10, y: 20 }, []), tamano);
  for (const malo of [null, {}, { x: 1.5, y: 0 }, { x: '1', y: 2 }, 'x']) assert.equal(normalizarMini(malo), null);
});
