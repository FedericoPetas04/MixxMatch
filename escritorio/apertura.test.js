// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE ENLACES, ARGUMENTOS Y ARCHIVOS
// Qué enlaces mixxmatch:// se aceptan, qué se toma de la línea de comandos y cómo se lee un archivo
// de EQ (extensión, tamaño, codificación y binarios). Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { SECCIONES, leerEnlace } = require('./enlaces');
const { leerArgumentos, soloAcciones } = require('./argumentos');
const { MAXIMO_BYTES, leerArchivoEq } = require('./archivos');

const ID = '3f2b6c1e-8d4a-4b7e-9c2f-1a2b3c4d5e6f';
// En los tests las rutas de Windows y de Linux cuentan como absolutas
const esAbsoluta = ruta => /^[A-Za-z]:\\/.test(ruta) || ruta.startsWith('/');

test('acepta las tres formas de enlace, con o sin barra al final', () => {
  assert.deepEqual(leerEnlace('mixxmatch://abrir/seccion/sistema'), { tipo: 'seccion', valor: 'sistema' });
  assert.deepEqual(leerEnlace('mixxmatch://abrir/seccion/configuracion/'), { tipo: 'seccion', valor: 'configuracion' });
  assert.deepEqual(leerEnlace(`mixxmatch://abrir/auricular/${ID}`), { tipo: 'auricular', valor: ID });
  assert.deepEqual(leerEnlace(`MixxMatch://ABRIR/perfil/${ID.toUpperCase()}`), { tipo: 'perfil', valor: ID });
  for (const seccion of SECCIONES) assert.equal(leerEnlace(`mixxmatch://abrir/seccion/${seccion}`)?.valor, seccion);
});

test('descarta cualquier otro enlace', () => {
  const malos = [
    'mixxmatch://abrir/seccion/admin',
    'mixxmatch://abrir/seccion',
    'mixxmatch://abrir/perfil/123',
    `mixxmatch://abrir/perfil/${ID}/aplicar`,
    `mixxmatch://aplicar/perfil/${ID}`,
    `mixxmatch://abrir/perfil/${ID}?aplicar=1`,
    `mixxmatch://abrir/perfil/${ID}#x`,
    `mixxmatch://usuario:clave@abrir/perfil/${ID}`,
    `https://abrir/perfil/${ID}`,
    `mixxmatch://abrir/seccion/inicio${'/x'.repeat(120)}`,
    'mixxmatch:', '', null, 42
  ];
  for (const enlace of malos) assert.equal(leerEnlace(enlace), null, String(enlace));
});

test('de la línea de comandos toma la lista cerrada e ignora lo demás', () => {
  const leidos = leerArgumentos([
    'C:\\MixxMatch\\MixxMatch.exe', '--allow-file-access-from-files', '--oculta', '--alternar', `--perfil=${ID}`,
    'mixxmatch://abrir/seccion/inicio', 'C:\\Users\\vos\\Descargas\\HD 600.mixxeq', 'C:\\otro.txt'
  ], { esAbsoluta });
  assert.deepEqual(leidos, {
    oculta: true, alternar: true, perfil: ID, enlace: { tipo: 'seccion', valor: 'inicio' },
    archivo: 'C:\\Users\\vos\\Descargas\\HD 600.mixxeq', descartados: 0
  });
});

test('"--perfil=ninguno" es sin EQ; un perfil o un enlace con otra forma se descarta y se cuenta', () => {
  assert.equal(leerArgumentos(['app', '--perfil=ninguno']).perfil, null);
  const leidos = leerArgumentos(['app', '--perfil=../../x', 'mixxmatch://abrir/seccion/admin'], { esAbsoluta });
  assert.equal(leidos.perfil, undefined);
  assert.equal(leidos.enlace, null);
  assert.equal(leidos.descartados, 2);
});

test('solo toma archivos .mixxeq y .txt con ruta absoluta', () => {
  const archivo = argv => leerArgumentos(['app', ...argv], { esAbsoluta }).archivo;
  assert.equal(archivo(['C:\\EQ\\perfil.TXT']), 'C:\\EQ\\perfil.TXT');
  assert.equal(archivo(['/home/vos/eq.mixxeq']), '/home/vos/eq.mixxeq');
  for (const malo of ['perfil.txt', 'C:\\Windows\\notepad.exe', 'C:\\EQ\\perfil.mixxeq.exe', '--perfil.txt', '.']) assert.equal(archivo([malo]), null, malo);
  // En desarrollo el segundo argumento es la carpeta de la app: no es un archivo de EQ
  assert.equal(leerArgumentos(['electron', '/home/vos/mixxmatch/escritorio'], { esAbsoluta }).archivo, null);
});

test('la lista de saltos no muestra la ventana; un enlace, un archivo o abrirla de nuevo sí', () => {
  assert.equal(soloAcciones(leerArgumentos(['app', '--alternar'])), true);
  assert.equal(soloAcciones(leerArgumentos(['app', `--perfil=${ID}`])), true);
  assert.equal(soloAcciones(leerArgumentos(['app', '--alternar', 'mixxmatch://abrir/seccion/inicio'])), false);
  assert.equal(soloAcciones(leerArgumentos(['app'])), false);
});

// Corre el test con una carpeta temporal y la borra al terminar
async function conCarpeta(funcion) {
  const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'mixxmatch-archivos-'));
  try {
    await funcion(carpeta);
  } finally {
    await fs.rm(carpeta, { recursive: true, force: true });
  }
}

test('lee un archivo de EQ en UTF-8, con BOM, en UTF-16 y en Latin-1', async () => {
  await conCarpeta(async carpeta => {
    const texto = 'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain 5.5 dB Q 0.70\n';
    const casos = {
      'HD 600 ParametricEQ.txt': Buffer.from(texto, 'utf8'),
      'con bom.txt': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(texto, 'utf8')]),
      'bloc de notas.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(texto, 'utf16le')]),
      'viejo.txt': Buffer.from(`# Ecualización\n${texto}`, 'latin1')
    };
    for (const [nombre, bytes] of Object.entries(casos)) {
      await fs.writeFile(path.join(carpeta, nombre), bytes);
      const leido = await leerArchivoEq(path.join(carpeta, nombre));
      assert.equal(leido.extension, '.txt');
      assert.equal(leido.nombre, path.basename(nombre, '.txt'));
      assert.ok(leido.texto.endsWith(texto), nombre);
      assert.notEqual(leido.texto.charCodeAt(0), 0xfeff, nombre);
    }
    const latin = await leerArchivoEq(path.join(carpeta, 'viejo.txt'));
    assert.ok(latin.texto.startsWith('# Ecualización'));
  });
});

test('rechaza otras extensiones, carpetas, archivos grandes, binarios y rutas que no existen', async () => {
  await conCarpeta(async carpeta => {
    await fs.writeFile(path.join(carpeta, 'grande.txt'), Buffer.alloc(MAXIMO_BYTES + 1, 0x41));
    await fs.writeFile(path.join(carpeta, 'binario.mixxeq'), Buffer.from([0x50, 0x4b, 0x00, 0x03]));
    await fs.mkdir(path.join(carpeta, 'carpeta.txt'));
    await fs.writeFile(path.join(carpeta, 'programa.exe'), 'MZ');
    const motivo = async nombre => (await leerArchivoEq(path.join(carpeta, nombre)).then(() => null, e => e.message));
    assert.match(await motivo('programa.exe'), /abre perfiles \.mixxeq y textos de EQ \.txt/);
    assert.match(await motivo('grande.txt'), /demasiado grande/);
    assert.match(await motivo('binario.mixxeq'), /no es un archivo de texto/);
    assert.match(await motivo('carpeta.txt'), /no es un archivo/);
    assert.match(await motivo('no-existe.txt'), /No se encontró el archivo «no-existe\.txt»/);
  });
});
