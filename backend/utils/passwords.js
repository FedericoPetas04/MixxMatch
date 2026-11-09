const bcrypt = require('bcrypt');
const crypto = require('crypto');

const SALT_ROUNDS = 12;

// Hash ficticio para comparar cuando el usuario no existe y no revelar por tiempo de respuesta si el email está registrado
const HASH_FICTICIO = bcrypt.hashSync('mixxmatch-usuario-inexistente', SALT_ROUNDS);

const esHashBcrypt = (valor) => typeof valor === 'string' && /^\$2[aby]\$\d{2}\$/.test(valor);

const hashearPassword = (password) => bcrypt.hash(password, SALT_ROUNDS);

/**
 * Compara una contraseña con lo guardado en la base.
 * Soporta contraseñas heredadas en texto plano para poder migrarlas en el próximo login.
 * @returns {Promise<{ valida: boolean, requiereMigracion: boolean }>}
 */
const verificarPassword = async (password, guardado) => {
    if (!guardado) {
        await bcrypt.compare(password, HASH_FICTICIO);
        return { valida: false, requiereMigracion: false };
    }

    if (esHashBcrypt(guardado)) {
        return { valida: await bcrypt.compare(password, guardado), requiereMigracion: false };
    }

    // Contraseña heredada en texto plano: comparación en tiempo constante
    const a = Buffer.from(String(password), 'utf8');
    const b = Buffer.from(String(guardado), 'utf8');
    const valida = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { valida, requiereMigracion: valida };
};

module.exports = {
    esHashBcrypt,
    hashearPassword,
    verificarPassword
};
