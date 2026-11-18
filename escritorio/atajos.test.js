// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DE LOS ATAJOS GLOBALES
// Qué atajos se aceptan, cómo se ordenan y por qué se rechazan los demás. Los casos están en
// atajos.casos.json: el frontend prueba su copia de la regla con los mismos.
// Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { revisarAtajo, validarAtajo } = require('./atajos');
const casos = require('./atajos.casos.json');

test('acepta y ordena los atajos válidos', () => {
  for (const [entrada, esperado] of casos.validos) assert.deepEqual(revisarAtajo(entrada), { atajo: esperado }, entrada);
});

test('rechaza los demás explicando el motivo', () => {
  for (const [entrada, parteDelMotivo] of casos.invalidos) {
    const { atajo, motivo } = revisarAtajo(entrada);
    assert.equal(atajo, undefined, String(entrada));
    assert.match(motivo, new RegExp(parteDelMotivo), String(entrada));
  }
  for (const raro of [null, undefined, 7, {}, ['Ctrl+F9']]) assert.equal(revisarAtajo(raro).atajo, undefined);
  assert.throws(() => validarAtajo('Ctrl+C'), { name: 'ErrorDeValidacion' });
  assert.equal(validarAtajo('alt+shift+p'), 'Alt+Shift+P');
});
