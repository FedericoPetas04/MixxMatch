// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL REGISTRO LOCAL Y DE LA CSP
// El registro escribe en una carpeta temporal: formato de las entradas, datos personales ocultos,
// rotación por tamaño, tope por minuto y lectura de las últimas. La CSP: qué URL de API acepta y
// qué deja pasar la política. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { crearRegistro, ocultarDatos } = require('./registro');
const { ARCHIVO_CONFIG, API_POR_DEFECTO, origenDeApi, leerConfigWeb, construirCsp } = require('./csp');

// Corre el test con una carpeta temporal y la borra al terminar
function conCarpeta(funcion) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-registro-'));
  try {
    funcion(carpeta);
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
}

// Líneas del archivo, ya interpretadas
const leer = archivo => fs.readFileSync(archivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

test('anota una línea JSON por entrada, con nivel, origen y textos acortados', () => {
  conCarpeta(carpeta => {
    const registro = crearRegistro({ carpeta: path.join(carpeta, 'registros'), ahora: () => new Date('2026-11-16T10:00:00.000Z') });
    assert.equal(registro.error('principal', 'Se rompió algo', 'Error: x\n    at y'), true);
    assert.equal(registro.aviso('ayudante', 'm'.repeat(900)), true);
    assert.equal(registro.info('app', 'Arrancó'), true);

    const entradas = leer(path.join(carpeta, 'registros', 'mixxmatch.log'));
    assert.deepEqual(entradas[0], { t: '2026-11-16T10:00:00.000Z', nivel: 'error', origen: 'principal', mensaje: 'Se rompió algo', detalle: 'Error: x\n    at y' });
    assert.equal(entradas[1].nivel, 'aviso');
    assert.equal(entradas[1].mensaje.length, 500);
    assert.equal('detalle' in entradas[2], false);
    assert.deepEqual(registro.ultimas(2).map(e => e.mensaje), [entradas[1].mensaje, 'Arrancó']);
  });
});

test('oculta la carpeta del usuario, los emails y los tokens', () => {
  const casa = 'C:\\Users\\Federico';
  assert.equal(ocultarDatos('No se pudo leer C:\\Users\\Federico\\AppData\\Roaming\\MixxMatch\\a.json', casa), 'No se pudo leer ~\\AppData\\Roaming\\MixxMatch\\a.json');
  assert.equal(ocultarDatos('en file:///C:/Users/Federico/app/main.js:10', casa), 'en file:///~/app/main.js:10');
  assert.equal(ocultarDatos('C:\\Users\\Otra Persona\\x.txt', casa), 'C:\\Users\\[usuario]\\x.txt');
  assert.equal(ocultarDatos('/home/luz/code/x.js y /Users/ana/y.js', '/root'), '/home/[usuario]/code/x.js y /Users/[usuario]/y.js');
  assert.equal(ocultarDatos('Falló el pedido de fede.petas+1@gmail.com', casa), 'Falló el pedido de [email]');
  assert.equal(ocultarDatos('Authorization: Bearer abc.DEF-123_x', casa), 'Authorization: Bearer [token]');
  assert.equal(ocultarDatos('token eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.s3cr3t-firma', casa), 'token [token]');

  conCarpeta(carpeta => {
    const registro = crearRegistro({ carpeta, carpetaUsuario: casa });
    registro.error('ventana', 'En C:\\Users\\Federico\\x de a@b.com', 'at C:\\Users\\Federico\\y Bearer zzz');
    const [entrada] = registro.ultimas();
    assert.equal(entrada.mensaje, 'En ~\\x de [email]');
    assert.equal(entrada.detalle, 'at ~\\y Bearer [token]');
  });
});

test('rota al llegar al tamaño máximo y conserva solo los archivos indicados', () => {
  conCarpeta(carpeta => {
    const registro = crearRegistro({ carpeta, maximoBytes: 400, archivos: 3, maximoPorMinuto: 1000 });
    for (let i = 0; i < 12; i++) registro.info('app', `entrada ${i} ${'x'.repeat(80)}`);

    const archivos = fs.readdirSync(carpeta).sort();
    assert.deepEqual(archivos, ['mixxmatch.1.log', 'mixxmatch.2.log', 'mixxmatch.log']);
    for (const archivo of archivos) assert.ok(fs.statSync(path.join(carpeta, archivo)).size <= 400, archivo);

    // Las últimas se leen en orden aunque estén repartidas en varios archivos
    const ultimas = registro.ultimas(5).map(e => Number(e.mensaje.split(' ')[1]));
    assert.deepEqual(ultimas, [7, 8, 9, 10, 11]);

    // Un registro nuevo sobre la misma carpeta sigue donde quedó
    const otro = crearRegistro({ carpeta, maximoBytes: 400, archivos: 3 });
    otro.info('app', 'después de reabrir');
    assert.equal(otro.ultimas(1)[0].mensaje, 'después de reabrir');
  });
});

test('con demasiadas entradas en un minuto descarta las que sobran y lo anota', () => {
  conCarpeta(carpeta => {
    let fecha = new Date('2026-11-16T10:00:00.000Z');
    const registro = crearRegistro({ carpeta, maximoPorMinuto: 3, ahora: () => fecha });
    const resultados = Array.from({ length: 5 }, (_, i) => registro.error('ventana', `error ${i}`));
    assert.deepEqual(resultados, [true, true, true, false, false]);

    fecha = new Date('2026-11-16T10:01:05.000Z');
    registro.error('ventana', 'otro minuto');
    assert.deepEqual(registro.ultimas().map(e => e.mensaje), [
      'error 0', 'error 1', 'error 2', 'Se omitieron 2 entradas repetidas en un minuto.', 'otro minuto'
    ]);
  });
});

test('si no se puede escribir, anotar devuelve false y no lanza', () => {
  conCarpeta(carpeta => {
    const archivo = path.join(carpeta, 'ocupado');
    fs.writeFileSync(archivo, '');
    const registro = crearRegistro({ carpeta: path.join(archivo, 'registros') });
    assert.equal(registro.error('app', 'no entra'), false);
    assert.deepEqual(registro.ultimas(), []);
  });
});

test('la URL de la API tiene que ser http o https, sin usuario ni contraseña', () => {
  assert.equal(origenDeApi('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(origenDeApi('https://api.mixxmatch.app/v1/algo?x=1'), 'https://api.mixxmatch.app');
  for (const mala of ['file:///C:/x', 'javascript:alert(1)', 'app://mixxmatch', 'https://usuario:clave@api.com', 'no es una url', '', null, 7, `https://a.com/${'x'.repeat(2000)}`]) {
    assert.equal(origenDeApi(mala), null, String(mala).slice(0, 30));
  }
});

test('la configuración del build define la URL de la API; si falta o no sirve, la URL por defecto', () => {
  conCarpeta(carpeta => {
    assert.deepEqual(leerConfigWeb(carpeta), { apiUrl: API_POR_DEFECTO });
    fs.writeFileSync(path.join(carpeta, ARCHIVO_CONFIG), JSON.stringify({ apiUrl: 'https://api.mixxmatch.app' }));
    assert.deepEqual(leerConfigWeb(carpeta), { apiUrl: 'https://api.mixxmatch.app' });
    for (const contenido of ['{ roto', 'null', JSON.stringify({ apiUrl: 'javascript:alert(1)' }), JSON.stringify({ otra: 1 })]) {
      fs.writeFileSync(path.join(carpeta, ARCHIVO_CONFIG), contenido);
      assert.deepEqual(leerConfigWeb(carpeta), { apiUrl: API_POR_DEFECTO }, contenido);
    }
  });
});

test('la CSP solo deja correr el código propio y conectarse a la API', () => {
  const csp = construirCsp('https://api.mixxmatch.app/v1');
  const directivas = Object.fromEntries(csp.split('; ').map(d => [d.split(' ')[0], d.split(' ').slice(1).join(' ')]));
  assert.equal(directivas['default-src'], "'none'");
  assert.equal(directivas['script-src'], "'self'");
  assert.equal(directivas['connect-src'], "'self' https://api.mixxmatch.app");
  assert.equal(directivas['object-src'], "'none'");
  assert.equal(directivas['base-uri'], "'none'");
  assert.equal(directivas['frame-ancestors'], "'none'");
  assert.ok(!/unsafe-eval/.test(csp));
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp));

  // Una URL que no sirve no se cuela en la política
  for (const mala of ['https://a.com; script-src *', 'javascript:alert(1)', "https://a.com/x'; script-src *"]) {
    const politica = construirCsp(mala);
    assert.ok(!politica.includes('script-src *'), mala);
    assert.equal(politica.split('; ').filter(d => d.startsWith('script-src')).join(), "script-src 'self'", mala);
  }
  assert.match(construirCsp('javascript:alert(1)'), new RegExp(`connect-src 'self' ${API_POR_DEFECTO};`));
});
