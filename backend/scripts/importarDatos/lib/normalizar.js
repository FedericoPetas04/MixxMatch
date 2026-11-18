// =========================================================================
// MIXXMATCH BACKEND - IMPORTADOR: NORMALIZACIÓN
// Nombres y unidades para unir datasets distintos: claves de comparación, marca y modelo,
// sensibilidad, potencia, voltaje y distorsión.
// =========================================================================

// Clave de comparación: "Audio-Technica ATH-M50x" y "audio technica ath m50x" dan lo mismo.
// Es deliberadamente estricta (sin coincidencias aproximadas): "HD 600" y "HD 650" son equipos distintos.
function clave(texto) {
    return String(texto || '')
        .replace(/[ΩΩ]/g, 'ohm')          // "250Ω" = "250 Ohm"
        .normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/\+/g, 'plus')
        .replace(/[^a-z0-9]/g, '');
}

// Clave sin las aclaraciones entre paréntesis: "T1 2nd Gen (600Ω)" → "t12ndgen", "K7XX (Drop)" → "akgk7xx".
// Se usa solo como segundo intento y solo del lado del catálogo, para no unir variantes con pads modificados.
const claveSinVariante = (texto) => clave(String(texto || '').replace(/\([^)]*\)/g, ' '));

// The Phone Path publica las fuentes con un único campo "name": se separa la marca del modelo.
const MARCAS_COMPUESTAS = [
    'Cambridge Audio', 'Fosi Audio', 'Grace Design', 'Holo Audio', 'IK Multimedia', 'JDS Labs',
    'Lake People', 'Little Dot', 'Luxury & Precision', 'Rupert Neve', 'Universal Audio',
    'Woo Audio', 'Wells Audio', 'Kiwi Ears'
];
const ALIAS_MARCA = { Headamp: 'HeadAmp', Tempotec: 'TempoTec' };

// Separa "Marca Modelo" respetando marcas de varias palabras y alias
function separarMarcaModelo(nombre) {
    const compuesta = MARCAS_COMPUESTAS.find(m => nombre === m || nombre.startsWith(m + ' '));
    if (compuesta) return { brand: compuesta, model: nombre.slice(compuesta.length).trim() || nombre };
    const [primera, ...resto] = nombre.split(/\s+/);
    return { brand: ALIAS_MARCA[primera] || primera, model: resto.join(' ') || nombre };
}

// Sensibilidad: dB/mW = dB/V − 10·log10(1000 / Z)
const dbVaDbMw = (dbV, ohms) => dbV - 10 * Math.log10(1000 / ohms);
const dbMwaDbV = (dbMw, ohms) => dbMw + 10 * Math.log10(1000 / ohms);

// Potencia y voltaje: P = V² / Z  →  V = √(P·Z)
const vrmsDesdeMw = (mw, ohms) => Math.sqrt((mw / 1000) * ohms);
const mwDesdeVrms = (vrms, ohms) => (vrms * vrms / ohms) * 1000;

// Distorsión: THD+N en % → SINAD en dB
const sinadDesdeThdN = (porcentaje) => -20 * Math.log10(porcentaje / 100);

// Interpreta "16ohm=90mW; 32ohm=80mW; 300ohm=1.2W" → { "16": 90, "32": 80, "300": 1200 }
function parsearPuntosPotencia(texto) {
    const puntos = {};
    for (const m of String(texto || '').matchAll(/(\d+(?:\.\d+)?)\s*ohms?\s*=\s*(\d+(?:\.\d+)?)\s*(mW|W)\b/gi)) {
        const mw = Number(m[2]) * (m[3].toLowerCase() === 'w' ? 1000 : 1);
        puntos[String(Number(m[1]))] = mw;
    }
    return puntos;
}

// Convierte a número; vacío o inválido → null
const numeroONull = (v) => {
    if (v === undefined || v === null || String(v).trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

module.exports = {
    clave,
    claveSinVariante,
    separarMarcaModelo,
    dbVaDbMw,
    dbMwaDbV,
    vrmsDesdeMw,
    mwDesdeVrms,
    sinadDesdeThdN,
    parsearPuntosPotencia,
    numeroONull
};
