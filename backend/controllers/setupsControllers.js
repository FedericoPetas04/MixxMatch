const db = require('../db');
const { validarNombre, validarBooleanoOpcional } = require('../utils/validaciones');

//Obtener todos los setups de un usuario
const obtenerSetupUsuario = async (req, res, next) => {
    const { usuarioId } = req.params;

    try {
        console.log(`[DB] Obteniendo setups con hardware real para usuario ID: ${usuarioId}`);

        const queryText = `
            SELECT 
                s.id,
                s.setup_name,
                s.is_active,
                s.created_at,
                json_build_object(
                    'id', h.id, 
                    'brand', h.brand, 
                    'model', h.model, 
                    'form_factor', h.form_factor,
                    'acoustic_design', h.acoustic_design,
                    'impedance_ohms', h.impedance_ohms,
                    'sensitivity_db_mw', h.sensitivity_db_mw
                ) as headphone,
                json_build_object(
                    'id', src.id, 
                    'brand', src.brand, 
                    'model', src.model, 
                    'type', src.type
                ) as source,
                (
                    -- Solo la configuración personalizada que el usuario activó para ese auricular.
                    -- Antes se informaba un perfil oficial cualquiera aunque el usuario no hubiera elegido ninguno.
                    SELECT json_build_object(
                        'tipo', 'custom',
                        'nombre', cc.config_name,
                        'id_referencia', cc.id
                    )
                    FROM usuario_custom_configs cc
                    WHERE cc.headphone_id = s.headphone_id AND cc.usuario_id = s.usuario_id AND cc.is_active = true
                    LIMIT 1
                ) as config_activa
            FROM usuario_setups s
            JOIN headphones h ON s.headphone_id = h.id
            JOIN sources src ON s.source_id = src.id
            WHERE s.usuario_id = $1
            ORDER BY s.is_active DESC, s.created_at DESC;
        `;

        const resultado = await db.query(queryText, [usuarioId]);

        res.status(200).json({
            usuario_id: usuarioId,
            total: resultado.rowCount,
            setups: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Obtener un setup específico por ID
const obtenerSetupPorId = async (req, res, next) => {
    const { usuarioId, id } = req.params;

    try {
        console.log(`[DB] Buscando setup ID: ${id} para el usuario: ${usuarioId}`);

        const queryText = `
            SELECT 
                s.id,
                s.usuario_id,
                s.setup_name,
                s.is_active,
                json_build_object('id', h.id, 'brand', h.brand, 'model', h.model, 'form_factor', h.form_factor, 'acoustic_design', h.acoustic_design, 'impedance_ohms', h.impedance_ohms, 'sensitivity_db_mw', h.sensitivity_db_mw) as headphone,
                json_build_object('id', src.id, 'brand', src.brand, 'model', src.model, 'type', src.type) as source
            FROM usuario_setups s
            JOIN headphones h ON s.headphone_id = h.id
            JOIN sources src ON s.source_id = src.id
            WHERE s.id = $1 AND s.usuario_id = $2;
        `;

        const resultado = await db.query(queryText, [id, usuarioId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: "Setup de audio no encontrado para este usuario."
            });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de setup o usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Crear un nuevo setup para un usuario
const crearSetupUsuario = async (req, res, next) => {
    const { usuarioId } = req.params;
    const { headphone_id, source_id, setup_name, is_active } = req.body;

    if (!headphone_id || !source_id || !setup_name) {
        return res.status(400).json({
            error: "Faltan campos obligatorios: 'headphone_id', 'source_id' y 'setup_name' son requeridos."
        });
    }

    const errorValidacion = validarNombre(setup_name, 'setup_name') || validarBooleanoOpcional(is_active, 'is_active');
    if (errorValidacion) {
        return res.status(400).json({ error: errorValidacion });
    }

    // Un setup nuevo queda activo salvo que se indique lo contrario
    const activo = is_active !== undefined ? is_active : true;
    const client = await db.connect();

    try {
        console.log(`[DB] Insertando nuevo setup para usuario ID: ${usuarioId}`);
        await client.query('BEGIN');

        if (activo === true) {
            await client.query('UPDATE usuario_setups SET is_active = false WHERE usuario_id = $1', [usuarioId]);
        }

        const queryText = `
            INSERT INTO usuario_setups (usuario_id, headphone_id, source_id, setup_name, is_active)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *;
        `;

        const resultado = await client.query(queryText, [
            usuarioId,
            headphone_id,
            source_id,
            setup_name,
            activo
        ]);

        await client.query('COMMIT');

        res.status(201).json({
            mensaje: "¡Cadena de audio (Setup) registrada con éxito!",
            setup_creado: resultado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular o la fuente especificados no existen en el catálogo.' });
        }
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de auricular o fuente ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    } finally {
        client.release();
    }
};

//Modificar un setup existente
const actualizarSetupUsuario = async (req, res, next) => {
    const { usuarioId, id } = req.params;
    const { setup_name, headphone_id, source_id, is_active } = req.body;

    const errorValidacion =
        (setup_name !== undefined ? validarNombre(setup_name, 'setup_name') : null) || validarBooleanoOpcional(is_active, 'is_active');
    if (errorValidacion) {
        return res.status(400).json({ error: errorValidacion });
    }

    const client = await db.connect();

    try {
        console.log(`[DB] Modificando setup ID: ${id} para usuario ID: ${usuarioId}`);
        await client.query('BEGIN');

        if (is_active === true) {
            await client.query('UPDATE usuario_setups SET is_active = false WHERE usuario_id = $1', [usuarioId]);
        }

        const queryText = `
            UPDATE usuario_setups
            SET setup_name = COALESCE($1, setup_name),
                headphone_id = COALESCE($2, headphone_id),
                source_id = COALESCE($3, source_id),
                is_active = COALESCE($4, is_active)
            WHERE id = $5 AND usuario_id = $6
            RETURNING *;
        `;

        const resultado = await client.query(queryText, [setup_name, headphone_id, source_id, is_active, id, usuarioId]);

        if (resultado.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                error: "El setup que intentas modificar no existe o no pertenece a este usuario."
            });
        }

        await client.query('COMMIT');

        res.status(200).json({
            mensaje: "Setup actualizado correctamente.",
            datos_actualizados: resultado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de auricular o fuente ingresado no tiene un formato válido de UUID.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular o la fuente especificados no existen en el catálogo.' });
        }
        next(error);
    } finally {
        client.release();
    }
};

//Eliminar un setup
const eliminarSetupUsuario = async (req, res, next) => {
    const { usuarioId, id } = req.params;

try {
        console.log(`[DB] Eliminando setup ID: ${id} para usuario ID: ${usuarioId}`);

        const queryText = 'DELETE FROM usuario_setups WHERE id = $1 AND usuario_id = $2';
        const resultado = await db.query(queryText, [id, usuarioId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: "Setup no encontrado para eliminación."
            });
        }

        res.status(200).json({
            mensaje: "Cadena de audio eliminada del perfil correctamente."
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de setup o usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Importar funciones para ser usadas en rutas
module.exports = {
    obtenerSetupUsuario,
    obtenerSetupPorId,
    crearSetupUsuario,
    actualizarSetupUsuario,
    eliminarSetupUsuario
};