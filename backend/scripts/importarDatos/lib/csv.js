// =========================================================================
// MIXXMATCH BACKEND - IMPORTADOR: LECTOR CSV
// Parser CSV mínimo (RFC 4180): comillas, comillas escapadas, saltos de línea dentro de campos y BOM.
// Devuelve un array de objetos usando la primera fila como encabezado.
// =========================================================================

// Texto CSV → array de objetos (una clave por columna del encabezado)
function parsearCSV(texto, separador = ',') {
    const filas = [];
    let fila = [];
    let campo = '';
    let enComillas = false;
    const t = texto.replace(/^﻿/, '');

    for (let i = 0; i < t.length; i++) {
        const c = t[i];
        if (enComillas) {
            if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
            else if (c === '"') enComillas = false;
            else campo += c;
        } else if (c === '"') {
            enComillas = true;
        } else if (c === separador) {
            fila.push(campo); campo = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && t[i + 1] === '\n') i++;
            fila.push(campo); campo = '';
            if (fila.length > 1 || fila[0] !== '') filas.push(fila);
            fila = [];
        } else {
            campo += c;
        }
    }
    if (campo !== '' || fila.length > 0) { fila.push(campo); filas.push(fila); }

    const [encabezado, ...datos] = filas;
    return datos.map(f => Object.fromEntries(encabezado.map((col, idx) => [col.trim(), (f[idx] ?? '').trim()])));
}

module.exports = { parsearCSV };
