// =========================================================================
// MIXXMATCH BACKEND - REGLAS DEL CATÁLOGO DE HARDWARE
// Enums válidos (iguales a los tipos de PostgreSQL), reglas de validación de auriculares y fuentes,
// y conversiones de sensibilidad entre dB/mW y dB/V.
// =========================================================================

const ENUMS = {
    form_factor_auricular: ['over_ear', 'on_ear', 'in_ear', 'earbud'],
    acoustic_design: ['abierto', 'semi_abierto', 'cerrado'],
    driver_type: ['dinamico', 'planar_magnetico', 'balanced_armature', 'electrostatico', 'hibrido', 'otro'],
    sound_signature: ['analitico', 'calido', 'V', 'neutro', 'brillante', 'oscuro'],
    tipo_fuente: ['DAC', 'amplificador', 'DAP', 'interfaz_audio', 'DAC/Amp', 'receptor_bluetooth'],
    form_factor_fuente: ['desktop', 'portable', 'dongle'],
    rated_output: ['se', 'bal'],
    dsd_max: [64, 128, 256, 512, 1024]
};

// Sensibilidad: dB/mW = dB/V − 10·log10(1000 / Z)
const dbVaDbMw = (dbV, ohms) => Math.round((dbV - 10 * Math.log10(1000 / ohms)) * 100) / 100;
const dbMwaDbV = (dbMw, ohms) => Math.round((dbMw + 10 * Math.log10(1000 / ohms)) * 100) / 100;

// true si es un número finito (descarta NaN e Infinity)
const esNumero = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Valida los campos presentes en `datos` según `reglas` ({ campo: { enum } | { min, max } | { tipo: 'potencia' | 'curva' | 'booleano' | 'texto', max } }).
 * Devuelve un mensaje de error o null. Los campos ausentes (undefined) no se validan; null se acepta para borrar el valor.
 */
function validarCampos(datos, reglas) {
    for (const [campo, regla] of Object.entries(reglas)) {
        const valor = datos[campo];
        if (valor === undefined || valor === null) continue;

        if (regla.enum && !regla.enum.includes(valor)) {
            return `Valor inválido para "${campo}". Permitidos: ${regla.enum.join(', ')}.`;
        }
        if (regla.min !== undefined && (!esNumero(valor) || valor < regla.min || valor > regla.max)) {
            return `"${campo}" debe ser un número entre ${regla.min} y ${regla.max}.`;
        }
        if (regla.tipo === 'booleano' && typeof valor !== 'boolean') {
            return `"${campo}" debe ser true o false.`;
        }
        if (regla.tipo === 'texto' && (typeof valor !== 'string' || valor.length > (regla.max || 1000))) {
            return `"${campo}" debe ser un texto de hasta ${regla.max || 1000} caracteres.`;
        }
        if (regla.tipo === 'potencia') {
            // { "32": 250, "300": 40, "bal_32": 600 }: claves con la impedancia en ohms, valores en mW
            if (typeof valor !== 'object' || Array.isArray(valor) || Object.keys(valor).length === 0) {
                return `"${campo}" debe ser un objeto { "<ohms>": <mW> }.`;
            }
            for (const [k, mw] of Object.entries(valor)) {
                if (!/^(bal_)?\d+(\.\d+)?$/.test(k) || !esNumero(mw) || mw <= 0 || mw > 100000) {
                    return `"${campo}": cada clave debe ser una impedancia en ohms (ej. "32" o "bal_32") y cada valor una potencia en mW mayor a 0.`;
                }
            }
        }
        if (regla.tipo === 'curva') {
            const { freq, db } = valor || {};
            if (!Array.isArray(freq) || !Array.isArray(db) || freq.length !== db.length || freq.length < 2 || freq.length > 2000) {
                return `"${campo}" debe ser { "freq": [...], "db": [...] } con la misma cantidad de puntos (2 a 2000).`;
            }
            if (!freq.every(f => esNumero(f) && f > 0) || !db.every(esNumero)) {
                return `"${campo}" solo puede contener números (frecuencias positivas).`;
            }
        }
    }
    return null;
}

const REGLAS_AURICULAR = {
    brand: { tipo: 'texto', max: 100 },
    model: { tipo: 'texto', max: 100 },
    impedance_ohms: { min: 1, max: 9999999 },
    sensitivity_db_mw: { min: 60, max: 140 },
    sensitivity_db_v: { min: 60, max: 160 },
    sensitivity_basis: { tipo: 'texto', max: 40 },
    form_factor: { enum: ENUMS.form_factor_auricular },
    acoustic_design: { enum: ENUMS.acoustic_design },
    driver_type: { enum: ENUMS.driver_type },
    sound_signature: { enum: ENUMS.sound_signature },
    needs_energizer: { tipo: 'booleano' },
    dac_integrado: { tipo: 'booleano' },
    source_url: { tipo: 'texto', max: 2000 }
};

const REGLAS_FUENTE = {
    brand: { tipo: 'texto', max: 100 },
    model: { tipo: 'texto', max: 100 },
    type: { enum: ENUMS.tipo_fuente },
    form_factor: { enum: ENUMS.form_factor_fuente },
    sound_profile: { enum: ENUMS.sound_signature },
    power_output_mw: { tipo: 'potencia' },
    power_rated_output: { enum: ENUMS.rated_output },
    output_impedance_ohms: { min: 0, max: 9999 },
    max_output_vrms: { min: 0, max: 9999 },
    output_noise_uv: { min: 0, max: 999999 },
    snr_db: { min: 0, max: 200 },
    sinad_db: { min: 0, max: 200 },
    dynamic_range_db: { min: 0, max: 200 },
    thd_n_percent: { min: 0, max: 100 },
    pcm_max_khz: { min: 8, max: 3072 },
    pcm_max_bits: { min: 8, max: 64 },
    dsd_max: { enum: ENUMS.dsd_max },
    exclusive_mode: { tipo: 'booleano' },
    source_url: { tipo: 'texto', max: 2000 }
};

module.exports = { ENUMS, REGLAS_AURICULAR, REGLAS_FUENTE, validarCampos, dbVaDbMw, dbMwaDbV };
