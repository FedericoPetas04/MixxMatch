// =========================================================================
// MIXXMATCH ESCRITORIO - TESTS DEL MENÚ DEL CLIC DERECHO
// Qué ofrece el clic derecho según dónde se hace. Correr con: npm test
// =========================================================================

const test = require('node:test');
const assert = require('node:assert/strict');
const { plantillaContextual } = require('./menuContextual');

test('en un campo de texto ofrece cortar, copiar, pegar y seleccionar todo, según lo que se pueda', () => {
  const menu = plantillaContextual({ isEditable: true, selectionText: '', editFlags: { canCut: false, canCopy: false, canPaste: true, canSelectAll: true } });
  assert.deepEqual(menu.filter(i => i.role).map(i => [i.label, i.role, i.enabled]), [
    ['Cortar', 'cut', false], ['Copiar', 'copy', false], ['Pegar', 'paste', true], ['Seleccionar todo', 'selectAll', true]
  ]);
});

test('con texto seleccionado fuera de un campo ofrece copiar; si no, nada', () => {
  assert.deepEqual(plantillaContextual({ isEditable: false, selectionText: 'HD 600' }), [{ label: 'Copiar', role: 'copy' }]);
  for (const sinNada of [{ isEditable: false, selectionText: '   ' }, {}, null, 'x']) assert.deepEqual(plantillaContextual(sinNada), []);
});
