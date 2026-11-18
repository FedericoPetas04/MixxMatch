// =========================================================================
// MIXXMATCH BACKEND - AUTENTICACIÓN (JWT)
// requerirAutenticacion: exige un token Bearer válido y vigente (compara la versión de sesión
// "tv" con usuarios.token_version) y deja el usuario en req.usuario.
// autenticacionOpcional: igual, pero si no hay token sigue como anónimo (rutas públicas).
// =========================================================================

const db = require('../db');
const jwt = require('jsonwebtoken');

// Rutas protegidas: sin token válido responde 401
const requerirAutenticacion = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')){
        res.set('WWW-Authenticate', 'Bearer realm="MixxMatch API protegido"');
        return res.status(401).json({ error: 'Autenticación requerida. Falta el token.'});
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

        const usuarioCheck = await db.query('SELECT id, username, email, role, token_version FROM usuarios WHERE id = $1', [decoded.id]);

        if (usuarioCheck.rowCount === 0) {
            return res.status(401).json({ error: 'El usuario dueño de este token ya no existe.'});
        }

        const { token_version, ...usuario } = usuarioCheck.rows[0];

        // Token emitido antes de un logout o de un cambio de contraseña (o antes de la migración 003, sin "tv")
        if (decoded.tv !== token_version) {
            return res.status(401).json({ error: 'La sesión fue cerrada. Por favor, inicia sesión nuevamente.' });
        }

        req.usuario = usuario;

        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'El token ha expirado. Por favor, inicia sesión nuevamente.' });
        }
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ error: 'Token inválido. Por favor, inicia sesión nuevamente.' });
        }
        if (error.code === '22P02') {
            return res.status(401).json({ error: 'Token inválido. Por favor, inicia sesión nuevamente.' });
        }
        next(error);
    }
}

// Para rutas públicas que muestran algo más a su dueño (por ejemplo, la ficha de un equipo propio):
// si llega un token válido deja el usuario en req.usuario; si no llega o no es válido, sigue como anónimo
const autenticacionOpcional = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return next();
    try {
        const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
        const { rows } = await db.query('SELECT id, username, email, role, token_version FROM usuarios WHERE id = $1', [decoded.id]);
        if (rows.length > 0 && rows[0].token_version === decoded.tv) {
            const { token_version, ...usuario } = rows[0];
            req.usuario = usuario;
        }
    } catch {
        // Token vencido o inválido: la ruta es pública, se atiende como anónimo
    }
    next();
};

module.exports = { requerirAutenticacion, autenticacionOpcional };
