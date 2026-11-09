const db = require('../db');
const jwt = require('jsonwebtoken');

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

module.exports = { requerirAutenticacion };
