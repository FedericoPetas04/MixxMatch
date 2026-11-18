// =========================================================================
// MIXXMATCH BACKEND - TESTS DE VALIDACIONES
// Reglas de entrada y conversiones del catálogo. Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    validarEmail, validarUsername, validarPassword, validarBandasPEQ, validarNombre, validarBooleanoOpcional
} = require('../utils/validaciones');
const { validarCampos, REGLAS_AURICULAR, REGLAS_FUENTE, dbVaDbMw, dbMwaDbV } = require('../utils/catalogo');

test('validarEmail acepta formatos válidos y rechaza los demás', () => {
    assert.equal(validarEmail('usuario@ejemplo.com'), true);
    assert.equal(validarEmail('sin-arroba.com'), false);
    assert.equal(validarEmail(123), false);
    assert.equal(validarEmail('a@b.c' + 'x'.repeat(260)), false);
});

test('validarUsername exige 3 a 30 caracteres permitidos', () => {
    assert.equal(validarUsername('audiofilo_24'), true);
    assert.equal(validarUsername('ab'), false);
    assert.equal(validarUsername('con espacio'), false);
    assert.equal(validarUsername('x'.repeat(31)), false);
});

test('validarPassword pide entre 8 y 72 caracteres', () => {
    assert.equal(validarPassword('12345678'), null);
    assert.match(validarPassword('corta'), /8 caracteres/);
    assert.match(validarPassword('x'.repeat(73)), /72/);
    assert.notEqual(validarPassword(12345678), null);
});

test('validarBandasPEQ controla tipo, rangos y cantidad', () => {
    const ok = [{ band: 1, type: 'Peak', frequency: 1000, gain: -3, q_factor: 1.2 }];
    assert.equal(validarBandasPEQ(ok), null);
    assert.notEqual(validarBandasPEQ([]), null);
    assert.notEqual(validarBandasPEQ([{ ...ok[0], type: 'LowPass' }]), null);
    assert.notEqual(validarBandasPEQ([{ ...ok[0], frequency: 10 }]), null);
    assert.notEqual(validarBandasPEQ([{ ...ok[0], gain: 30 }]), null);
    assert.notEqual(validarBandasPEQ([{ ...ok[0], q_factor: 0 }]), null);
    assert.notEqual(validarBandasPEQ(Array.from({ length: 21 }, (_, i) => ({ ...ok[0], band: i + 1 }))), null);
});

test('validarNombre y validarBooleanoOpcional', () => {
    assert.equal(validarNombre('Mi perfil', 'config_name'), null);
    assert.notEqual(validarNombre('   ', 'config_name'), null);
    assert.notEqual(validarNombre('x'.repeat(101), 'config_name'), null);
    assert.equal(validarNombre('x'.repeat(100), 'config_name'), null);
    assert.equal(validarBooleanoOpcional(undefined, 'is_active'), null);
    assert.equal(validarBooleanoOpcional(true, 'is_active'), null);
    assert.notEqual(validarBooleanoOpcional('si', 'is_active'), null);
});

test('validarCampos aplica enums, rangos y tipos del catálogo', () => {
    assert.equal(validarCampos({ form_factor: 'in_ear', impedance_ohms: 32 }, REGLAS_AURICULAR), null);
    assert.notEqual(validarCampos({ form_factor: 'casco' }, REGLAS_AURICULAR), null);
    assert.notEqual(validarCampos({ sensitivity_db_mw: 200 }, REGLAS_AURICULAR), null);
    assert.notEqual(validarCampos({ needs_energizer: 'no' }, REGLAS_AURICULAR), null);
    assert.equal(validarCampos({ sensitivity_db_mw: null }, REGLAS_AURICULAR), null, 'null borra el valor');
    assert.notEqual(validarCampos({ dsd_max: 100 }, REGLAS_FUENTE), null);
    assert.equal(validarCampos({ dsd_max: 256, type: 'DAC/Amp' }, REGLAS_FUENTE), null);
});

test('conversión de sensibilidad dB/V <-> dB/mW', () => {
    // 300 Ω y 103 dB/V → 97,77 dB/mW (dB/mW = dB/V − 10·log10(1000 / Z))
    assert.equal(Number(dbVaDbMw(103, 300).toFixed(2)), 97.77);
    assert.equal(Number(dbMwaDbV(dbVaDbMw(103, 300), 300).toFixed(6)), 103);
    // A 1000 Ω las dos unidades coinciden
    assert.equal(dbVaDbMw(100, 1000), 100);
});
