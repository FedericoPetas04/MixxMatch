// =========================================================================
// MIXXMATCH BACKEND - IMPORTADOR: CURVAS DE RESPUESTA EN FRECUENCIA
// Lee mediciones y curvas objetivo, las remuestrea a una grilla común, normaliza el nivel y
// estima la firma sonora comparando la medición con su curva objetivo.
// =========================================================================

const fs = require('fs');
const { parsearCSV } = require('./csv');

const F_MIN = 20;
const F_MAX = 20000;
const PUNTOS = 240; // ≈ 1/24 de octava entre 20 Hz y 20 kHz
const F_NORMALIZACION = 1000;

// Grilla logarítmica fija: todas las curvas guardadas comparten las mismas frecuencias
const GRILLA = Array.from({ length: PUNTOS }, (_, i) =>
    Number((F_MIN * Math.pow(F_MAX / F_MIN, i / (PUNTOS - 1))).toPrecision(4))
);

// Lee un CSV de AutoEq ("frequency,raw") y devuelve los pares válidos ordenados por frecuencia
function leerCsvAutoEq(ruta) {
    const filas = parsearCSV(fs.readFileSync(ruta, 'utf8'));
    const puntos = filas
        .map(f => [Number(f.frequency), Number(f.raw)])
        .filter(([f, db]) => Number.isFinite(f) && Number.isFinite(db) && f > 0)
        .sort((a, b) => a[0] - b[0]);
    return { freq: puntos.map(p => p[0]), db: puntos.map(p => p[1]) };
}

// Interpolación lineal en escala logarítmica de frecuencia (fuera de rango se toma el extremo)
function interpolar(freq, db, f) {
    if (f <= freq[0]) return db[0];
    if (f >= freq[freq.length - 1]) return db[db.length - 1];
    let lo = 0, hi = freq.length - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (freq[mid] <= f) lo = mid; else hi = mid;
    }
    const t = (Math.log(f) - Math.log(freq[lo])) / (Math.log(freq[hi]) - Math.log(freq[lo]));
    return db[lo] + t * (db[hi] - db[lo]);
}

// Re-muestrea a la grilla común y normaliza a 0 dB en 1 kHz
function remuestrear(curva) {
    if (curva.freq.length < 10) return null;
    const ref = interpolar(curva.freq, curva.db, F_NORMALIZACION);
    return {
        freq: GRILLA,
        db: GRILLA.map(f => Math.round((interpolar(curva.freq, curva.db, f) - ref) * 100) / 100)
    };
}

// Promedio de la curva (dB) entre dos frecuencias
const promedioEnRango = (curva, desde, hasta) => {
    const valores = curva.freq.map((f, i) => [f, curva.db[i]]).filter(([f]) => f >= desde && f <= hasta).map(p => p[1]);
    return valores.reduce((a, b) => a + b, 0) / valores.length;
};

// Redondeo a un decimal
const r1 = (x) => Math.round(x * 10) / 10;

/**
 * Desvío promedio (dB) de la medición respecto de la curva objetivo del mismo tipo de rig, por zona:
 * graves 60-250 Hz (se excluye el sub-grave, que en los abiertos cae por diseño), presencia 1-4 kHz
 * y agudos 4-10 kHz, centrado en los medios (500 Hz - 1,5 kHz). Ambas curvas deben estar en la grilla común.
 */
function bandasDesvio(medicion, objetivo) {
    const desvio = { freq: GRILLA, db: GRILLA.map((_, i) => medicion.db[i] - objetivo.db[i]) };
    const centro = promedioEnRango(desvio, 500, 1500);
    return {
        graves: r1(promedioEnRango(desvio, 60, 250) - centro),
        presencia: r1(promedioEnRango(desvio, 1000, 4000) - centro),
        agudos: r1(promedioEnRango(desvio, 4000, 10000) - centro)
    };
}

/**
 * HEURÍSTICA de firma sonora. Recibe los desvíos RELATIVOS a la mediana de auriculares de la misma
 * forma (casi ningún auricular real alcanza el realce de graves y agudos del target Harman, así que
 * comparar en absoluto clasificaría casi todo como "oscuro").
 */
function clasificarFirma({ graves, presencia, agudos }) {
    if (graves >= 2 && agudos >= 1.5) return 'V';
    if (graves >= 2 && agudos <= -1.5) return 'calido';
    if (agudos >= 2.5) return 'brillante';
    if (graves <= -2.5 && agudos > -1.5) return 'analitico';
    if (agudos <= -2.5) return 'oscuro';
    if (graves >= 2.5) return 'calido';
    if (presencia >= 2) return 'analitico';
    return 'neutro';
}

module.exports = { GRILLA, F_NORMALIZACION, leerCsvAutoEq, remuestrear, bandasDesvio, clasificarFirma };
