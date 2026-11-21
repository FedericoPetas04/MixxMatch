// =========================================================================
// MIXXMATCH BACKEND - RECUPERAR LA CONTRASEÑA POR EMAIL (migración 007)
// 1. POST /usuarios/forgot-password { email }: si la cuenta existe, crea un token de un solo
//    uso (vence en 30 minutos) y manda el link por email. Responde siempre lo mismo, exista o
//    no la cuenta, para no revelar qué emails están registrados.
// 2. POST /usuarios/reset-password { token, password }: consume el token, cambia la contraseña
//    y cierra todas las sesiones abiertas (token_version + 1).
// En la base solo se guarda el hash SHA-256 del token.
// =========================================================================

const db = require('../db');
const { generarToken, hashToken } = require('../utils/tokens');
const { hashearPassword } = require('../utils/passwords');
const { validarEmail, validarPassword } = require('../utils/validaciones');
const { enviarEmailRecuperacion, explicarErrorSmtp } = require('../utils/email');

const MINUTOS_VALIDEZ = 30;
const RESPUESTA_GENERICA = {
    mensaje: 'Si el email está registrado, te enviamos un link para crear una contraseña nueva. Revisá también la carpeta de spam.'
};

// Paso 1: pedir el link de recuperación
const solicitarRecuperacion = async (req, res, next) => {
    const { email } = req.body;
    if (!validarEmail(email)) {
        return res.status(400).json({ error: 'Ingresá un email válido.' });
    }

    try {
        const resultado = await db.query('SELECT id, username, email FROM usuarios WHERE LOWER(email) = LOWER($1)', [email]);
        const usuario = resultado.rows[0];
        if (!usuario) return res.status(200).json(RESPUESTA_GENERICA);

        // Un pedido nuevo invalida los links anteriores del mismo usuario
        await db.query('UPDATE recuperaciones_password SET usado_en = now() WHERE usuario_id = $1 AND usado_en IS NULL', [usuario.id]);
        const token = generarToken();
        await db.query(
            `INSERT INTO recuperaciones_password (usuario_id, token_hash, expira_en)
             VALUES ($1, $2, now() + make_interval(mins => $3))`,
            [usuario.id, hashToken(token), MINUTOS_VALIDEZ]
        );
        console.log('[DB] Pedido de recuperación de contraseña registrado');

        // El envío no se espera: así la respuesta tarda lo mismo exista o no la cuenta
        enviarEmailRecuperacion({ email: usuario.email, username: usuario.username, token, minutos: MINUTOS_VALIDEZ })
            .catch(error => console.error(`[EMAIL] No se pudo enviar el email de recuperación. ${explicarErrorSmtp(error)}`));

        res.status(200).json(RESPUESTA_GENERICA);
    } catch (error) {
        next(error);
    }
};

// Paso 2: crear la contraseña nueva con el token del link
const restablecerPassword = async (req, res, next) => {
    const { token, password } = req.body;

    if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) {
        return res.status(400).json({ error: 'El link no es válido. Pedí uno nuevo desde "¿Olvidaste tu contraseña?".' });
    }
    const errorPassword = validarPassword(password);
    if (errorPassword) return res.status(400).json({ error: errorPassword });

    try {
        // Consumir el token es atómico: dos pedidos con el mismo link no pueden usarlo los dos
        const consumido = await db.query(
            `UPDATE recuperaciones_password SET usado_en = now()
             WHERE token_hash = $1 AND usado_en IS NULL AND expira_en > now()
             RETURNING usuario_id`,
            [hashToken(token)]
        );
        if (consumido.rowCount === 0) {
            return res.status(400).json({ error: 'El link venció o ya se usó. Pedí uno nuevo desde "¿Olvidaste tu contraseña?".' });
        }

        const usuarioId = consumido.rows[0].usuario_id;
        const nuevoHash = await hashearPassword(password);
        await db.query(
            'UPDATE usuarios SET password_hash = $1, token_version = token_version + 1 WHERE id = $2',
            [nuevoHash, usuarioId]
        );
        await db.query('UPDATE recuperaciones_password SET usado_en = now() WHERE usuario_id = $1 AND usado_en IS NULL', [usuarioId]);
        console.log('[DB] Contraseña restablecida desde el link de recuperación');

        res.status(200).json({ mensaje: 'Listo: ya podés iniciar sesión con tu contraseña nueva. Se cerraron las sesiones abiertas.' });
    } catch (error) {
        next(error);
    }
};

module.exports = { solicitarRecuperacion, restablecerPassword, MINUTOS_VALIDEZ };
