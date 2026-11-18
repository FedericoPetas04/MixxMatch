// =========================================================================
// MIXXMATCH BACKEND - PERFILES DE EQ DEL USUARIO (/usuarios/:usuarioId/custom-configs)
// CRUD de los perfiles PEQ propios de cada usuario (tabla usuario_custom_configs): listar, ver,
// crear, editar y borrar. Valida las bandas, mantiene un solo perfil activo por auricular y solo
// acepta equipos del catálogo o propios del usuario.
// =========================================================================

const db = require('../db');
const { validarBandasPEQ, validarNombre, validarBooleanoOpcional } = require('../utils/validaciones');
const { equiposAccesibles } = require('../utils/acceso');

//Obtener configuraciones guardadas del usuario
const obtenerConfiguracionesUsuario = async (req, res, next) => {
    const { usuarioId } = req.params;

    try {
        console.log(`[DB] Obteniendo configuraciones para usuario ID: ${usuarioId}`);

        const queryText = 'SELECT * FROM usuario_custom_configs WHERE usuario_id = $1 ORDER BY created_at DESC';
        const resultado = await db.query(queryText, [usuarioId]);

        res.status(200).json({
            usuario_id: usuarioId,
            total: resultado.rowCount,
            custom_configs: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Obtener una configuración personalizada específica por ID
const obtenerConfiguracionPorId = async (req, res, next) => {
const { usuarioId, id } = req.params;

    try {
        console.log(`[DB] Obteniendo configuración ID: ${id} para usuario ID: ${usuarioId}`);

        const queryText = 'SELECT * FROM usuario_custom_configs WHERE id = $1 AND usuario_id = $2';
        const resultado = await db.query(queryText, [id, usuarioId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: 'Configuración personalizada no encontrada.'
            });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de configuración o usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Crear una nueva configuración personalizada
const crearConfiguracionUsuario = async (req, res, next) => {
    const { usuarioId } = req.params;
    const { headphone_id, source_id, parent_profile_id, config_name, peq_settings, is_active } = req.body;

    if (!headphone_id || !config_name || !peq_settings) {
        return res.status(400).json({
            error: 'Faltan campos requeridos: headphone_id, config_name y peq_settings son necesarios.'
        });
    }

    const errorBandas = validarBandasPEQ(peq_settings) || validarNombre(config_name, 'config_name') || validarBooleanoOpcional(is_active, 'is_active');
    if (errorBandas) {
        return res.status(400).json({ error: errorBandas });
    }

    const client = await db.connect();

    try {
        console.log('[DB] Creando nueva configuración personalizada');

        await client.query('BEGIN');

        // Solo equipos del catálogo o propios del usuario (no los equipos privados de otro)
        if (!(await equiposAccesibles(usuarioId, { headphones: [headphone_id], sources: [source_id] }, client))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'El auricular, fuente o perfil padre especificado no existe en el catálogo.' });
        }

        if (is_active === true) {
            await client.query('UPDATE usuario_custom_configs SET is_active = false WHERE usuario_id = $1 AND headphone_id = $2', [usuarioId, headphone_id]);
        }

        const queryInsert = `
            INSERT INTO usuario_custom_configs 
                (usuario_id, headphone_id, source_id, parent_profile_id, config_name, peq_settings, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *;
        `;

        const resultado = await client.query(queryInsert, [
            usuarioId,
            headphone_id,
            source_id || null,
            parent_profile_id || null,
            config_name,
            JSON.stringify(peq_settings),
            is_active !== undefined ? is_active : false
        ]);

        await client.query('COMMIT');

        res.status(201).json({
            mensaje: "Configuración personalizada guardada con éxito.",
            config_creada: resultado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('[DB ERROR] Transacción abortada. Rollback');

        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya tenés una configuración guardada con ese mismo nombre.' });
        }
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID del auricular, de la fuente o del perfil padre no tiene un formato válido.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular, fuente o perfil padre especificado no existe en el catálogo.' });
        }
        next(error);
    } finally {
        client.release();
    }
};

//Modificar una configuración personalizada existente
const actualizarConfiguracionUsuario = async (req, res, next) => {
    const { usuarioId, id } = req.params;
    const { config_name, peq_settings, is_active, source_id } = req.body;

    const errorValidacion =
        (peq_settings !== undefined ? validarBandasPEQ(peq_settings) : null) ||
        (config_name !== undefined ? validarNombre(config_name, 'config_name') : null) ||
        validarBooleanoOpcional(is_active, 'is_active');
    if (errorValidacion) {
        return res.status(400).json({ error: errorValidacion });
    }

    const client = await db.connect();

    try {
        console.log(`[DB] Actualizando configuración ID: ${id} para usuario ID: ${usuarioId}`);

        await client.query('BEGIN');

        if (source_id && !(await equiposAccesibles(usuarioId, { sources: [source_id] }, client))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'La fuente especificada no existe en el catálogo.' });
        }

        if (is_active === true) {
            const configInfo = await client.query('SELECT headphone_id FROM usuario_custom_configs WHERE id = $1 AND usuario_id = $2', [id, usuarioId]);
            if (configInfo.rowCount > 0) {
                await client.query(
                    'UPDATE usuario_custom_configs SET is_active = false WHERE usuario_id = $1 AND headphone_id = $2', 
                    [usuarioId, configInfo.rows[0].headphone_id]
                );
            }
        }

        const queryUpdate = `
            UPDATE usuario_custom_configs
            SET config_name = COALESCE($1, config_name),
                peq_settings = COALESCE($2, peq_settings),
                is_active = COALESCE($3, is_active),
                source_id = COALESCE($4, source_id)
            WHERE id = $5 AND usuario_id = $6
            RETURNING *;
        `;

        const resultado = await client.query(queryUpdate, [
            config_name || null,
            peq_settings ? JSON.stringify(peq_settings) : null,
            is_active !== undefined ? is_active : null,
            source_id || null,
            id,
            usuarioId
        ]);

        if (resultado.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                error: 'Configuración personalizada no encontrada para actualización.'
            });
        }

        await client.query('COMMIT');

        res.status(200).json({
            mensaje: 'Configuración personalizada actualizada con éxito.',
            config_actualizada: resultado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya tenés una configuración guardada con ese mismo nombre.' });
        }
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID del auricular, de la fuente o del perfil padre no tiene un formato válido.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular, fuente o perfil padre especificado no existe en el catálogo.' });
        }
        next(error);
    } finally {
        client.release();
    }
};

//Eliminar una configuración personalizada
const eliminarConfiguracionUsuario = async (req, res, next) => {
    const { usuarioId, id } = req.params;

    try {
        console.log(`[DB] Eliminando configuración ID: ${id} para usuario ID: ${usuarioId}`); 

        const queryText = 'DELETE FROM usuario_custom_configs WHERE id = $1 AND usuario_id = $2';
        const resultado = await db.query(queryText, [id, usuarioId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: 'Configuración personalizada no encontrada para eliminación.'
            });
        }

        res.status(200).json({
            mensaje: 'Configuración personalizada eliminada con éxito.'
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de configuración o usuario ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Exportar funciones para ser usadas en rutas
module.exports = {
    obtenerConfiguracionesUsuario,
    obtenerConfiguracionPorId,
    crearConfiguracionUsuario,
    actualizarConfiguracionUsuario,
    eliminarConfiguracionUsuario,
};