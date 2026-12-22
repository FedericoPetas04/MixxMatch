// =========================================================================
// MIXXMATCH BACKEND - TESTS DE VALIDACIONES
// Reglas de entrada y conversiones del catálogo. Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    validarEmail, validarUsername, validarPassword, validarBandasPEQ, validarNombre, validarBooleanoOpcional, validarFuenteDelSetup
} = require('../utils/validaciones');
const { AURICULARES_AGREGADOS } = require('../scripts/importarDatos/agregados');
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

test('la fuente de un setup es obligatoria salvo con DAC integrado, y sin fuente no hay amplificador', () => {
    const FUENTE = '11111111-1111-4111-8111-111111111111';
    const AMP = '22222222-2222-4222-8222-222222222222';
    assert.match(validarFuenteDelSetup({ dacIntegrado: false, sourceId: null, ampId: null }), /Elegí una fuente/);
    assert.equal(validarFuenteDelSetup({ dacIntegrado: false, sourceId: FUENTE, ampId: AMP }), null);
    assert.equal(validarFuenteDelSetup({ dacIntegrado: true, sourceId: null, ampId: null }), null);
    assert.equal(validarFuenteDelSetup({ dacIntegrado: true, sourceId: FUENTE, ampId: null }), null);
    assert.match(validarFuenteDelSetup({ dacIntegrado: true, sourceId: null, ampId: AMP }), /amplificador aparte/);
});

test('los auriculares agregados a mano cumplen las reglas del catálogo', () => {
    assert.ok(AURICULARES_AGREGADOS.length > 0);
    for (const h of AURICULARES_AGREGADOS) {
        const nombre = `${h.brand} ${h.model}`;
        assert.equal(validarCampos(h, REGLAS_AURICULAR), null, nombre);
        assert.ok(h.brand && h.model && h.impedance_ohms > 0, `${nombre}: marca, modelo e impedancia`);
        assert.equal(typeof h.dac_integrado, 'boolean', `${nombre}: dac_integrado`);
        assert.match(h.source_url, /^https:\/\//, `${nombre}: documento del fabricante`);
        assert.ok(!h.impedance_published || h.impedance_published.length <= 100, `${nombre}: impedance_published`);
        assert.ok(!h.sensitivity_published || h.sensitivity_published.length <= 150, `${nombre}: sensitivity_published`);
    }
    const zeus = AURICULARES_AGREGADOS.find(h => h.brand === 'Redragon' && h.model === 'H510 Zeus-X');
    assert.ok(zeus && zeus.dac_integrado, 'el Zeus-X por USB trae su propio DAC');
});
