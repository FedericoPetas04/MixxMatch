// =========================================================================
// MIXXMATCH BACKEND - VALIDACIONES DE ENTRADA
// Funciones puras que revisan lo que llega en los pedidos (email, usuario, contraseña, bandas PEQ,
// nombres y booleanos opcionales). Devuelven true/false o un mensaje de error listo para responder.
// =========================================================================

const TIPOS_BANDA = ['Peak', 'LowShelf', 'HighShelf'];
const MAX_BANDAS = 20;

// Formato básico de email y largo máximo de 254 caracteres
const validarEmail = (email) =>
    typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Nombre de usuario: 3 a 30 letras, números, punto, guion o guion bajo
const validarUsername = (username) =>
    typeof username === 'string' && /^[\w.-]{3,30}$/.test(username);

// Devuelve un mensaje de error o null si la contraseña es válida
const validarPassword = (password) => {
    if (typeof password !== 'string' || password.length < 8) {
        return 'La contraseña debe tener al menos 8 caracteres.';
    }
    // bcrypt solo usa los primeros 72 bytes
    if (Buffer.byteLength(password, 'utf8') > 72) {
        return 'La contraseña no puede superar los 72 caracteres.';
    }
    return null;
};

// Devuelve un mensaje de error o null si el array de bandas PEQ es válido
const validarBandasPEQ = (bandas) => {
    if (!Array.isArray(bandas) || bandas.length === 0 || bandas.length > MAX_BANDAS) {
        return `Las bandas PEQ deben ser un array de 1 a ${MAX_BANDAS} elementos.`;
    }

    for (const b of bandas) {
        if (!b || typeof b !== 'object') return 'Cada banda PEQ debe ser un objeto.';
        if (!Number.isInteger(b.band) || b.band < 1) return 'Cada banda debe tener un número "band" entero positivo.';
        if (!TIPOS_BANDA.includes(b.type)) return `Tipo de banda inválido. Valores permitidos: ${TIPOS_BANDA.join(', ')}.`;
        if (typeof b.frequency !== 'number' || b.frequency < 20 || b.frequency > 20000) return 'La frecuencia debe estar entre 20 y 20000 Hz.';
        if (typeof b.gain !== 'number' || b.gain < -24 || b.gain > 24) return 'La ganancia debe estar entre -24 y 24 dB.';
        if (typeof b.q_factor !== 'number' || b.q_factor <= 0 || b.q_factor > 20) return 'El factor Q debe ser mayor a 0 y menor o igual a 20.';
    }

    return null;
};

// Nombres que el usuario elige (perfiles, setups): texto no vacío de hasta `max` caracteres (varchar de la base)
const validarNombre = (valor, campo, max = 100) => {
    if (typeof valor !== 'string' || valor.trim().length === 0) return `"${campo}" debe ser un texto no vacío.`;
    if (valor.length > max) return `"${campo}" no puede superar los ${max} caracteres.`;
    return null;
};

// Campos booleanos opcionales: undefined se ignora, cualquier otra cosa que no sea true/false es un error
const validarBooleanoOpcional = (valor, campo) =>
    valor === undefined || typeof valor === 'boolean' ? null : `"${campo}" debe ser true o false.`;

// Fuente de un setup: obligatoria salvo que el auricular tenga DAC integrado (migración 008).
// Sin fuente tampoco puede haber amplificador aparte.
const validarFuenteDelSetup = ({ dacIntegrado, sourceId, ampId }) => {
    if (!sourceId && !dacIntegrado) return 'Elegí una fuente (DAC, DAC/Amp o DAP): este auricular no tiene DAC propio.';
    if (!sourceId && ampId) return 'Sin fuente no puede haber un amplificador aparte: el auricular ya trae el suyo.';
    return null;
};

module.exports = {
    validarFuenteDelSetup,
    validarEmail,
    validarUsername,
    validarPassword,
    validarBandasPEQ,
    validarNombre,
    validarBooleanoOpcional
};
