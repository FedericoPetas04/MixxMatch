// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL MÓDULO DE EQUALIZER APO
// Usan una carpeta config temporal; no tocan el sistema. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const apo = require('./equalizerApo');

const EQ = 'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain -3.5 dB Q 0.7\nFilter 2: ON HSC Fc 8000 Hz Gain 2 dB Q 0.71';

test('acepta el paramétrico y el GraphicEQ de MixxMatch', () => {
  assert.ok(apo.validarTextoApo(EQ).includes('Filter 2: ON HSC'));
  assert.ok(apo.validarTextoApo('GraphicEQ: 20 -6.1; 21 -6.0; 22 -5.9'));
});

test('rechaza comandos de Equalizer APO que MixxMatch no genera', () => {
  assert.throws(() => apo.validarTextoApo(`${EQ}\nCopy: L=R`), /no admitida/);
  assert.throws(() => apo.validarTextoApo('Include: C:\\otro.txt\nFilter: ON PK Fc 100 Hz Gain 1 dB Q 1'), /no admitida/);
  assert.throws(() => apo.validarTextoApo('Preamp: -3 dB'), /ningún filtro/);
  assert.throws(() => apo.validarTextoApo(42), /texto/);
});

test('agrega el Include una sola vez y respeta la configuración existente', () => {
  const original = 'Device: all\r\nInclude: example.txt';
  const con = apo.conInclude(original);
  assert.ok(con.startsWith(original));
  assert.ok(con.includes(apo.LINEA_INCLUDE));
  assert.equal(apo.conInclude(con), con);
  assert.ok(apo.conInclude('').includes(apo.LINEA_INCLUDE));
});

test('aplica, informa el estado y quita el EQ en la carpeta de Equalizer APO', async () => {
  const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'mixxmatch-apo-'));
  process.env.MIXXMATCH_APO_CONFIG = carpeta;
  try {
    await fs.writeFile(path.join(carpeta, 'config.txt'), 'Include: example.txt\r\n');
    const ajenas = { ejemploDeFabrica: false, ejemploDesactivado: false, copiaOriginal: null, otrasLineas: ['Include: example.txt'] };
    assert.deepEqual(await apo.estado(), { disponible: true, ruta: carpeta, incluido: false, activo: false, ...ajenas });

    await apo.aplicar(EQ, 'Mi perfil');
    const config = await fs.readFile(path.join(carpeta, 'config.txt'), 'utf8');
    assert.ok(config.startsWith('Include: example.txt\r\n'));
    assert.equal(config.split(apo.LINEA_INCLUDE).length, 2);
    const eq = await fs.readFile(path.join(carpeta, apo.ARCHIVO_EQ), 'utf8');
    assert.ok(eq.includes('# MixxMatch: Mi perfil') && eq.includes('Filter 1: ON PK Fc 105 Hz'));
    // Lo que no es el ejemplo de fábrica no se toca: se informa porque se suma al perfil
    assert.deepEqual(await apo.estado(), { disponible: true, ruta: carpeta, incluido: true, activo: true, ...ajenas });

    await apo.aplicar(EQ, 'Otra vez');
    assert.equal((await fs.readFile(path.join(carpeta, 'config.txt'), 'utf8')).split(apo.LINEA_INCLUDE).length, 2);

    // Apagado para comparar: queda solo el preamp, sin filtros
    await apo.comparar(EQ, 'Mi perfil');
    const comparando = await fs.readFile(path.join(carpeta, apo.ARCHIVO_EQ), 'utf8');
    assert.match(comparando, /^Preamp: -6\.2 dB$/m);
    assert.doesNotMatch(comparando, /^Filter/m);
    assert.equal((await apo.estado()).activo, false);

    await apo.quitar();
    assert.equal((await apo.estado()).activo, false);
  } finally {
    delete process.env.MIXXMATCH_APO_CONFIG;
    await fs.rm(carpeta, { recursive: true, force: true });
  }
});

// El config.txt tal como lo deja el instalador de Equalizer APO
const DE_FABRICA = `${apo.CONFIG_DE_FABRICA.join('\r\n')}\r\n`;

test('reconoce el ejemplo de fábrica aunque cambien los espacios, las mayúsculas o ya esté MixxMatch', () => {
  assert.equal(apo.esConfigDeFabrica(DE_FABRICA), true);
  assert.equal(apo.esConfigDeFabrica(DE_FABRICA.replace(/\r\n/g, '\n').replace('Preamp: -6 dB', '  preamp:  -6 dB ').replace(/; /g, ' ;')), true);
  assert.equal(apo.esConfigDeFabrica(`# comentario\r\n${apo.conInclude(DE_FABRICA)}`), true);
  // Cualquier cambio ya es configuración del usuario
  assert.equal(apo.esConfigDeFabrica(DE_FABRICA.replace('-6 dB', '-3 dB')), false);
  assert.equal(apo.esConfigDeFabrica(`${DE_FABRICA}Filter: ON PK Fc 100 Hz Gain 2 dB Q 1\r\n`), false);
  assert.equal(apo.esConfigDeFabrica('Include: example.txt'), false);
  assert.equal(apo.esConfigDeFabrica(''), false);
});

test('comenta solo las líneas del ejemplo y deja el resto igual', () => {
  const salida = apo.sinEjemplo(`# mío\r\n${DE_FABRICA}`);
  assert.ok(salida.startsWith('# mío\r\n'));
  for (const linea of apo.CONFIG_DE_FABRICA) assert.ok(salida.includes(`${apo.MARCA_DESACTIVADA}${linea}`));
  assert.deepEqual(apo.lineasAjenas(salida), []);
});

test('al aplicar el primer EQ desactiva el ejemplo de fábrica y guarda una copia', async () => {
  const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'mixxmatch-apo-fabrica-'));
  process.env.MIXXMATCH_APO_CONFIG = carpeta;
  const rutaConfig = path.join(carpeta, 'config.txt');
  const rutaCopia = path.join(carpeta, apo.COPIA_ORIGINAL);
  try {
    await fs.writeFile(rutaConfig, DE_FABRICA);
    assert.deepEqual(await apo.estado(), {
      disponible: true, ruta: carpeta, incluido: false, activo: false,
      ejemploDeFabrica: true, ejemploDesactivado: false, copiaOriginal: null, otrasLineas: []
    });

    await apo.aplicar(EQ, 'Mi perfil');
    assert.equal(await fs.readFile(rutaCopia, 'utf8'), DE_FABRICA);
    const config = await fs.readFile(rutaConfig, 'utf8');
    assert.deepEqual(apo.lineasAjenas(config), []);
    assert.equal(config.split(apo.LINEA_INCLUDE).length, 2);
    assert.deepEqual(await apo.estado(), {
      disponible: true, ruta: carpeta, incluido: true, activo: true,
      ejemploDeFabrica: false, ejemploDesactivado: true, copiaOriginal: apo.COPIA_ORIGINAL, otrasLineas: []
    });

    // Aplicar otra vez no cambia config.txt
    await apo.aplicar(EQ, 'Otra vez');
    assert.equal(await fs.readFile(rutaConfig, 'utf8'), config);

    // Si config.txt vuelve a quedar de fábrica (por ejemplo, al reinstalar), se vuelve a desactivar
    // sin pisar la primera copia
    await fs.writeFile(rutaCopia, 'copia de antes');
    await fs.writeFile(rutaConfig, DE_FABRICA);
    await apo.comparar(EQ, 'Mi perfil');
    assert.deepEqual(apo.lineasAjenas(await fs.readFile(rutaConfig, 'utf8')), []);
    assert.equal(await fs.readFile(rutaCopia, 'utf8'), 'copia de antes');
  } finally {
    delete process.env.MIXXMATCH_APO_CONFIG;
    await fs.rm(carpeta, { recursive: true, force: true });
  }
});

test('la fecha de MixxMatch.txt va con la hora de 0 a 23', () => {
  assert.equal(apo.fechaAplicado(new Date(2026, 11, 2, 18, 51, 29)), '2/12/2026, 18:51:29');
  assert.equal(apo.fechaAplicado(new Date(2026, 11, 2, 6, 5, 0)), '2/12/2026, 06:05:00');
});

test('sin Equalizer APO avisa en vez de escribir', async () => {
  process.env.MIXXMATCH_APO_CONFIG = path.join(os.tmpdir(), 'mixxmatch-no-existe-apo');
  try {
    const info = await apo.estado();
    assert.equal(info.disponible, false);
    await assert.rejects(apo.aplicar(EQ), /No encontramos Equalizer APO/);
  } finally {
    delete process.env.MIXXMATCH_APO_CONFIG;
  }
});
