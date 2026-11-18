// =========================================================================
// MIXXMATCH ESCRITORIO - MENÚ DEL CLIC DERECHO
// La app no tiene el menú de Electron, así que el clic derecho no ofrecería nada. Acá se arma el
// menú mínimo que se espera de una app: cortar, copiar, pegar y seleccionar todo en los campos de
// texto, y copiar cuando hay texto seleccionado. No usa Electron (main.js lo convierte en menú).
// =========================================================================

/**
 * Plantilla del menú (formato de Menu.buildFromTemplate) para un clic derecho, o [] si no hay nada
 * que ofrecer. "datos" es lo que informa Electron en el evento context-menu.
 */
function plantillaContextual(datos) {
  const d = datos && typeof datos === 'object' ? datos : {};
  const puede = d.editFlags && typeof d.editFlags === 'object' ? d.editFlags : {};
  const haySeleccion = typeof d.selectionText === 'string' && d.selectionText.trim() !== '';

  if (d.isEditable === true) {
    return [
      { label: 'Cortar', role: 'cut', enabled: puede.canCut === true },
      { label: 'Copiar', role: 'copy', enabled: puede.canCopy === true },
      { label: 'Pegar', role: 'paste', enabled: puede.canPaste === true },
      { type: 'separator' },
      { label: 'Seleccionar todo', role: 'selectAll', enabled: puede.canSelectAll === true }
    ];
  }
  return haySeleccion ? [{ label: 'Copiar', role: 'copy' }] : [];
}

module.exports = { plantillaContextual };
