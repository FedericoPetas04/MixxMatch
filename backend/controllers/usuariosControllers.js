// =========================================================================
// MIXXMATCH BACKEND - CUENTAS DE USUARIO (/usuarios)
// Registro, inicio y cierre de sesión (JWT con versión de sesión), perfil, cambio de contraseña,
// borrado de la cuenta, preferencias y setup activo.
// =========================================================================

const db = require('../db');
const jwt = require('jsonwebtoken');
const { hashearPassword, verificarPassword } = require('../utils/passwords');
const { validarEmail, validarUsername, validarPassword } = require('../utils/validaciones');

// "tv" es la versión de sesión del usuario: si cambia en la base (logout o cambio de contraseña),
// requerirAutenticacion rechaza el token aunque todavía no haya expirado.
const firmarToken = (usuario) =>
    jwt.sign({ id: usuario.id, role: usuario.role, tv: usuario.token_version }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '24h' });

//Registrar nuevo usuario /register
const registrarUsuario = async (req, res, next) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        return res.status(400).json({ error: 'Faltan campos requeridos' });
    }
    if (!validarUsername(username)) {
        return res.status(400).json({ error: 'El nombre de usuario debe tener entre 3 y 30 caracteres (letras, números, punto, guion o guion bajo).' });
    }
    if (!validarEmail(email)) {
        return res.status(400).json({ error: 'El email no tiene un formato válido.' });
    }
    const errorPassword = validarPassword(password);
    if (errorPassword) {
        return res.status(400).json({ error: errorPassword });
    }

    try {
        console.log('[DB] Registrando nuevo usuario');
        const passwordHash = await hashearPassword(password);

        const queryText = `
        INSERT INTO usuarios (username, email, password_hash)
        VALUES ($1, $2, $3)
        RETURNING id, username, email, role, created_at, token_version`;

        const resultado = await db.query(queryText, [username, email.toLowerCase(), passwordHash]);
        const { token_version, ...nuevoUsuario } = resultado.rows[0];

        res.status(201).json({
            mensaje: "Usuario registrado con éxito.",
            usuario: nuevoUsuario,
            token: firmarToken({ ...nuevoUsuario, token_version })
        });

    } catch (error) {
        if(error.code === '23505') {
            return res.status(409).json({ error: 'El nombre de usuario o el mail ya se encuentran registrados'})
        }
        next(error);
    }
};

//Inicio de sesión /login
const iniciarSesion = async (req, res, next) => {
    const {email, password} = req.body;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Faltan campos requeridos o campos incorrectos.' });
    }

    try {
        console.log('[DB] Intentando iniciar sesión');

        const queryText = 'SELECT id, username, email, password_hash, role, token_version FROM usuarios WHERE LOWER(email) = LOWER($1)';
        const resultado = await db.query(queryText, [email]);
        const usuario = resultado.rows[0];

        const { valida, requiereMigracion } = await verificarPassword(password, usuario?.password_hash);

        if (!usuario || !valida) {
            return res.status(401).json({ error: 'Credenciales incorrectas.' });
        }

        // Migración transparente de contraseñas heredadas en texto plano
        if (requiereMigracion) {
            const nuevoHash = await hashearPassword(password);
            await db.query('UPDATE usuarios SET password_hash = $1 WHERE id = $2', [nuevoHash, usuario.id]);
            console.log('[DB] Contraseña heredada migrada a bcrypt');
        }

        res.status(200).json({
            mensaje: 'Inicio de sesión exitoso',
            usuario: {
                id: usuario.id,
                username: usuario.username,
                email: usuario.email,
                role: usuario.role
            },
            token: firmarToken(usuario)
        });

    } catch (error) {
        next(error);
    }
};

//Obtener perfil del usuario actual
const obtenerPerfil = async (req, res, next) => {
    const usuarioID = req.params.id;

    try{
    console.log(`[DB] Obteniendo perfil para usuario ID: ${usuarioID}`);

    const queryText = 'SELECT id, username, email, role, musical_preferences, environment, created_at FROM usuarios WHERE id = $1';
    const resultado = await db.query(queryText, [usuarioID]);

    if (resultado.rowCount === 0) {
        return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'ID de usuario inválido.' });
        }
        next(error);
    }
};

//Cerrar sesión: sube la versión de sesión, así el token actual y cualquier otro emitido antes
//(por ejemplo en otro navegador) dejan de valer en el servidor
const cerrarSesion = async (req, res, next) => {
    try {
        await db.query('UPDATE usuarios SET token_version = token_version + 1 WHERE id = $1', [req.usuario.id]);
        res.status(200).json({
            mensaje: 'Cierre de sesión exitoso'
        });
    } catch (error) {
        next(error);
    }
};

//Cambiar contraseña del usuario autenticado
const cambiarPassword = async (req, res, next) => {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword || typeof oldPassword !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ error: 'Faltan campos requeridos o campos incorrectos.' });
    }
    const errorPassword = validarPassword(newPassword);
    if (errorPassword) {
        return res.status(400).json({ error: errorPassword });
    }

    try {
        console.log(`[DB] Cambiando contraseña para usuario ID: ${req.usuario.id}`);

        const resultado = await db.query('SELECT password_hash FROM usuarios WHERE id = $1', [req.usuario.id]);
        const { valida } = await verificarPassword(oldPassword, resultado.rows[0]?.password_hash);

        if (!valida) {
            return res.status(400).json({ error: 'La contraseña anterior es incorrecta.' });
        }

        // Al cambiar la contraseña se invalidan todas las sesiones abiertas; la actual recibe un token nuevo
        const nuevoHash = await hashearPassword(newPassword);
        const actualizado = await db.query(
            `UPDATE usuarios SET password_hash = $1, token_version = token_version + 1
             WHERE id = $2
             RETURNING id, role, token_version`,
            [nuevoHash, req.usuario.id]
        );

        res.status(200).json({
            mensaje: 'Contraseña cambiada con éxito. Se cerraron las demás sesiones.',
            token: firmarToken(actualizado.rows[0])
        });

    } catch (error) {
        next(error);
    }
};

//Eliminar cuenta
const eliminarCuenta = async (req, res, next) => {
    const usuarioID = req.params.id;

    try {
        console.log(`[DB] Eliminando cuenta para usuario ID: ${usuarioID}`);

        const queryText = 'DELETE FROM usuarios WHERE id = $1';
        const resultado = await db.query(queryText, [usuarioID]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'El usuario no existe o ya fue eliminado.' });
        }

        res.status(200).json({ mensaje: 'Cuenta eliminada con éxito' });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'ID de usuario inválido.' });
        }
        next(error);
    }
};

// Valores válidos de "environment" (enum ambiente_tipos)
const AMBIENTES = ['home_office', 'office', 'travel', 'studio', 'outdoor'];

//Actualizar preferencias (parcial: se puede mandar una sola de las dos)
const actualizarPreferencias = async (req, res, next) => {
    const usuarioID = req.params.id;
    const { musical_preferences, environment } = req.body;

    if (musical_preferences === undefined && environment === undefined) {
        return res.status(400).json({ error: 'Mandá "musical_preferences", "environment" o ambos.' });
    }
    if (musical_preferences !== undefined && musical_preferences !== null
        && (typeof musical_preferences !== 'object' || Array.isArray(musical_preferences))) {
        return res.status(400).json({ error: '"musical_preferences" debe ser un objeto JSON.' });
    }
    if (musical_preferences && JSON.stringify(musical_preferences).length > 2000) {
        return res.status(400).json({ error: '"musical_preferences" es demasiado grande (máximo 2000 caracteres).' });
    }
    if (environment !== undefined && environment !== null && !AMBIENTES.includes(environment)) {
        return res.status(400).json({ error: `"environment" debe ser uno de: ${AMBIENTES.join(', ')}.` });
    }

    const sets = [];
    const valores = [];
    if (musical_preferences !== undefined) {
        valores.push(musical_preferences === null ? null : JSON.stringify(musical_preferences));
        sets.push(`musical_preferences = $${valores.length}`);
    }
    if (environment !== undefined) {
        valores.push(environment);
        sets.push(`environment = $${valores.length}`);
    }
    valores.push(usuarioID);

    try {
        console.log(`[DB] Actualizando preferencias para usuario ID: ${usuarioID}`);

        const resultado = await db.query(
            `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${valores.length}
             RETURNING id, username, musical_preferences, environment`,
            valores
        );

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado para actualizar.' });
        }

        res.status(200).json({
            mensaje: 'Preferencias actualizadas con éxito',
            datos: resultado.rows[0]
        });

    } catch (error) {
        next(error);
    }
};

//Ver setup activo de un usuario
const obtenerSetupUsuario = async (req, res, next) => {
    const usuarioID = req.params.id;

    try {
        console.log(`[DB] Obteniendo setup activo para usuario ID: ${usuarioID}`);

        const queryText = `
            SELECT
                s.id as setup_id,
                s.setup_name,
                s.is_active,
                json_build_object('id', h.id, 'brand', h.brand, 'model', h.model, 'form_factor', h.form_factor, 'acoustic_design', h.acoustic_design) as headphones,
                CASE WHEN src.id IS NULL THEN NULL ELSE json_build_object('id', src.id, 'brand', src.brand, 'model', src.model, 'type', src.type) END as source
            FROM usuario_setups s
            JOIN headphones h ON s.headphone_id = h.id
            LEFT JOIN sources src ON s.source_id = src.id
            WHERE s.usuario_id = $1 AND s.is_active = true;
        `;

        const resultado = await db.query(queryText, [usuarioID]);

        res.status(200).json({
            usuario_id: usuarioID,
            setup: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'ID de usuario inválido.' });
        }
        next(error);
    }
};

//Exportar funciones para ser usadas en rutas
module.exports = {
    registrarUsuario,
    iniciarSesion,
    obtenerPerfil,
    cerrarSesion,
    cambiarPassword,
    eliminarCuenta,
    actualizarPreferencias,
    obtenerSetupUsuario
};
