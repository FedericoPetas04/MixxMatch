// =========================================================================
// MIXXMATCH BACKEND - TESTS DEL IMPORTADOR
// Funciones puras de normalización y curvas (sin base de datos). Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clave, claveSinVariante, separarMarcaModelo, mwDesdeVrms, vrmsDesdeMw, sinadDesdeThdN } = require('../scripts/importarDatos/lib/normalizar');
const { GRILLA, remuestrear, clasificarFirma } = require('../scripts/importarDatos/lib/curvas');
const { parsearCSV } = require('../scripts/importarDatos/lib/csv');

test('clave normaliza nombres para unir datasets', () => {
    assert.equal(clave('DT 770 Pro (250Ω)'), clave('DT 770 Pro (250 Ohm)'));
    assert.equal(clave('Mr. Speakers Ether 2'), 'mrspeakersether2');
    assert.equal(clave('Sennheiser HD 600'), 'sennheiserhd600');
    assert.notEqual(clave('HD 600'), clave('HD 650'));
    assert.equal(clave('B&O'), 'bando');
    assert.equal(clave('KZ ZS10+'), 'kzzs10plus');
});

test('claveSinVariante quita las aclaraciones entre paréntesis', () => {
    assert.equal(claveSinVariante('AKG K7XX (Drop)'), clave('AKG K7XX'));
});

test('separarMarcaModelo respeta las marcas compuestas', () => {
    assert.deepEqual(separarMarcaModelo('JDS Labs Atom Amp+'), { brand: 'JDS Labs', model: 'Atom Amp+' });
    assert.equal(separarMarcaModelo('Topping L30 II').brand, 'Topping');
});

test('conversiones de potencia, tensión y SINAD', () => {
    assert.equal(Number(mwDesdeVrms(1, 32).toFixed(2)), 31.25);
    assert.equal(Number(vrmsDesdeMw(31.25, 32).toFixed(4)), 1);
    assert.equal(Number(sinadDesdeThdN(0.001).toFixed(1)), 100);
});

test('GRILLA tiene 240 puntos logarítmicos entre 20 Hz y 20 kHz', () => {
    assert.equal(GRILLA.length, 240);
    assert.equal(Math.round(GRILLA[0]), 20);
    assert.equal(Math.round(GRILLA[GRILLA.length - 1]), 20000);
});

test('remuestrear lleva la curva a la grilla y la normaliza a 0 dB en 1 kHz', () => {
    // Curva de 12 puntos que cae 1 dB por octava, con +5 dB en 1 kHz
    const freq = [20, 40, 80, 160, 320, 640, 1000, 1280, 2560, 5120, 10240, 20000];
    const db = freq.map(f => 5 - Math.log2(f / 1000));
    const curva = remuestrear({ freq, db });
    assert.equal(curva.db.length, GRILLA.length);
    const iMil = GRILLA.reduce((mejor, f, i) => (Math.abs(f - 1000) < Math.abs(GRILLA[mejor] - 1000) ? i : mejor), 0);
    assert.ok(Math.abs(curva.db[iMil]) < 0.1, `en 1 kHz debería quedar en 0 dB y quedó ${curva.db[iMil]}`);
    assert.equal(remuestrear({ freq: [20, 1000, 20000], db: [1, 0, -1] }), null, 'con menos de 10 puntos no se remuestrea');
});

test('clasificarFirma aplica las reglas en orden', () => {
    assert.equal(clasificarFirma({ graves: 3, presencia: 0, agudos: 2 }), 'V');
    assert.equal(clasificarFirma({ graves: 3, presencia: 0, agudos: -2 }), 'calido');
    assert.equal(clasificarFirma({ graves: 0, presencia: 0, agudos: 3 }), 'brillante');
    assert.equal(clasificarFirma({ graves: -3, presencia: 0, agudos: 0 }), 'analitico');
    assert.equal(clasificarFirma({ graves: 0, presencia: 0, agudos: -3 }), 'oscuro');
    assert.equal(clasificarFirma({ graves: 0, presencia: 0, agudos: 0 }), 'neutro');
});

test('parsearCSV maneja comillas, comas internas y BOM', () => {
    const filas = parsearCSV('﻿nombre,nota\n"Sony, MDR-7506","dice ""hola"""\nHD 600,ok\n');
    assert.equal(filas.length, 2);
    assert.equal(filas[0].nombre, 'Sony, MDR-7506');
    assert.equal(filas[0].nota, 'dice "hola"');
    assert.equal(filas[1].nombre, 'HD 600');
});
