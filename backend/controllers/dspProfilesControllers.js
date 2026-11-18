// =========================================================================
// MIXXMATCH BACKEND - PERFILES DE EQ OFICIALES (/headphones/:headphoneId/dsp-profiles)
// Perfiles PEQ publicados para cada auricular (tabla dsp_profiles, por ejemplo los de OPRA):
// listarlos y verlos es público; crearlos, editarlos y borrarlos es solo para administradores.
// Cualquier usuario puede clonar uno a su biblioteca de perfiles propios.
// =========================================================================

const db = require('../db');
const { validarBandasPEQ } = require('../utils/validaciones');

// Valida los metadatos opcionales de un perfil oficial; devuelve un mensaje de error o null
const validarMetadatosPerfil = ({ preamp_db, author, details }) => {
    if (preamp_db !== undefined && preamp_db !== null && (typeof preamp_db !== 'number' || preamp_db < -60 || preamp_db > 24)) {
        return 'preamp_db debe ser un número entre -60 y 24 dB.';
    }
    if (author !== undefined && author !== null && (typeof author !== 'string' || author.length > 100)) {
        return 'author debe ser un texto de hasta 100 caracteres.';
    }
    if (details !== undefined && details !== null && (typeof details !== 'string' || details.length > 500)) {
        return 'details debe ser un texto de hasta 500 caracteres.';
    }
    return null;
};

//Obtener perfiles DSP de un auricular específico
const obtenerPerfilesDSP = async (req, res, next) => {
    const {headphoneId} = req.params;
    const { oficial } = req.query;

    try {
        console.log(`[DB] Obteniendo perfiles DSP para auricular ID: ${headphoneId}`);

        let queryText = `
            SELECT d.id, d.headphone_id, d.target_id, t.name as target_name, d.is_official, d.created_at,
                   d.author, d.details, d.measured_by, d.preamp_db, jsonb_array_length(d.peq_parameters) AS bandas,
                   f.atribucion
            FROM dsp_profiles d
            LEFT JOIN target_curves t ON d.target_id = t.id
            LEFT JOIN fuentes_datos f ON f.id = d.fuente_datos_id
            WHERE d.headphone_id = $1`;
        const queryParams = [headphoneId];

        if (oficial === 'true' || oficial === 'false') {
            queryParams.push(oficial === 'true');
            queryText += ` AND d.is_official = $${queryParams.length}`;
        }

        // Primero los presets propios de oratory1990, después los generados con AutoEQ y por último los de Rtings
        queryText += `
            ORDER BY CASE d.author WHEN 'oratory1990' THEN 0 WHEN 'AutoEQ' THEN 1 ELSE 2 END,
                     t.name NULLS LAST, d.details`;

        const resultado = await db.query(queryText, queryParams);

        res.status(200).json({
            headphone_id: headphoneId,
            total: resultado.rowCount,
            profiles: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de auricular ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Obtener parámetros PEQ detallados de un perfil específico
const obtenerPerfilPorId = async (req, res, next) => {
    const { headphoneId, id } = req.params;

    try {
        console.log(`[DB] Obteniendo detalles del perfil DSP ID: ${id} para auricular: ${headphoneId}`)
        const queryText = `
            SELECT d.*, t.name as target_name, f.atribucion
            FROM dsp_profiles d
            LEFT JOIN target_curves t ON d.target_id = t.id
            LEFT JOIN fuentes_datos f ON f.id = d.fuente_datos_id
            WHERE d.id = $1 AND d.headphone_id = $2
        `;
        const resultado = await db.query(queryText, [id, headphoneId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: 'Perfil DSP no encontrado para el auricular especificado.'
            });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de perfil o auricular ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Crear un nuevo perfil oficial (administrador)
const crearPerfilOficial = async (req, res, next) => {
    const { headphoneId } = req.params;
    const { target_id, peq_parameters, is_official, preamp_db, author, details } = req.body;

    if (!peq_parameters) {
        return res.status(400).json({
            error: 'Falta el campo requerido peq_parameters (target_id es opcional).'
        });
    }

    const errorBandas = validarBandasPEQ(peq_parameters) || validarMetadatosPerfil(req.body);
    if (errorBandas) {
        return res.status(400).json({ error: errorBandas });
    }

    try {
        console.log(`[DB] Creando nuevo perfil DSP para auricular ID: ${headphoneId}`);

        const queryText = `
            INSERT INTO dsp_profiles (headphone_id, target_id, peq_parameters, is_official, preamp_db, author, details)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *;
        `;

        const resultado = await db.query(queryText, [
            headphoneId,
            target_id || null,
            JSON.stringify(peq_parameters),
            is_official !== undefined ? is_official : false,
            preamp_db ?? null,
            author || null,
            details || null
        ]);

        res.status(201).json({
            mensaje: 'Perfil de referencia acústica añadido con éxito.',
            perfil_creado: resultado.rows[0]
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de perfil o auricular ingresado no tiene un formato válido de UUID.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular o la curva objetivo especificados no existen en el catálogo.' });
        }
        next(error);
    }
};

//Eliminar un perfil oficial (administrador)
const eliminarPerfilOficial = async (req, res, next) => {
    const { headphoneId, id } = req.params;

    try {
        console.log(`[DB] Eliminando perfil DSP ID: ${id} para auricular ID: ${headphoneId}`);

        const queryText = 'DELETE FROM dsp_profiles WHERE id = $1 AND headphone_id = $2';
        const resultado = await db.query(queryText, [id, headphoneId]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: 'Perfil DSP no encontrado o no pertenece a este auricular.'
            });
        }

        res.status(200).json({
            mensaje: 'Perfil de referencia acústica eliminado con éxito.'
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de perfil o auricular ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Actualizar un perfil oficial (administrador)
const actualizarPerfilOficial = async (req, res, next) => {
    const { headphoneId, id } = req.params;
    const { target_id, peq_parameters, is_official, preamp_db, author, details } = req.body;

    const errorBandas = (peq_parameters !== undefined ? validarBandasPEQ(peq_parameters) : null) || validarMetadatosPerfil(req.body);
    if (errorBandas) {
        return res.status(400).json({ error: errorBandas });
    }

    try {
        console.log(`[DB] Actualizando perfil DSP ID: ${id}`);

        const queryText = `
            UPDATE dsp_profiles
            SET target_id = COALESCE($1, target_id),
                peq_parameters = COALESCE($2, peq_parameters),
                is_official = COALESCE($3, is_official),
                preamp_db = COALESCE($4, preamp_db),
                author = COALESCE($5, author),
                details = COALESCE($6, details)
            WHERE id = $7 AND headphone_id = $8
            RETURNING *;
        `;

        const resultado = await db.query(queryText, [
            target_id || null,
            peq_parameters ? JSON.stringify(peq_parameters) : null,
            is_official !== undefined ? is_official : null,
            preamp_db ?? null,
            author || null,
            details || null,
            id,
            headphoneId
        ]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: 'Perfil DSP no encontrado para actualizar en este auricular.'
            });
        }

        res.status(200).json({
            mensaje: 'Perfil de referencia acústica actualizado con éxito.',
            perfil_actualizado: resultado.rows[0]
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de perfil o auricular ingresado no tiene un formato válido de UUID.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'La curva objetivo especificada no existe en el catálogo.' });
        }
        next(error);
    }
};

//Clonar un perfil oficial a la biblioteca del usuario autenticado
const clonarPerfilOficial = async (req, res, next) => {
    const usuarioId = req.usuario.id;
    const { headphoneId, id } = req.params;

    const client = await db.connect();

    try {
        const queryBase = `
            SELECT d.headphone_id, d.peq_parameters, t.name as target_name, d.author, d.details, h.brand, h.model
            FROM dsp_profiles d
            JOIN headphones h ON d.headphone_id = h.id
            LEFT JOIN target_curves t ON d.target_id = t.id
            WHERE d.id = $1 AND d.headphone_id = $2
        `;
        const perfilBase = await client.query(queryBase, [id, headphoneId]);

        if (perfilBase.rowCount === 0) {
            return res.status(404).json({ error: "Perfil oficial no encontrado para este auricular." });
        }

        const { headphone_id, peq_parameters, target_name, author, details, brand, model } = perfilBase.rows[0];

        // Nombre único dentro de la biblioteca del usuario: "Mi versión de X - Auricular", "... (2)", etc.
        // config_name admite 100 caracteres: se recorta dejando lugar para el sufijo " (n)"
        // y se acorta la descripción del origen antes que el nombre del auricular
        const origen = target_name || [author, details].filter(Boolean).join(' • ') || 'perfil oficial';
        const sufijo = ` - ${brand} ${model}`;
        const espacio = Math.max(10, 94 - 'Mi versión de '.length - sufijo.length);
        const origenCorto = origen.length > espacio ? `${origen.slice(0, espacio - 1).trim()}…` : origen;
        const nombreBase = `Mi versión de ${origenCorto}${sufijo}`.slice(0, 94);
        const existentes = await client.query(
            'SELECT config_name FROM usuario_custom_configs WHERE usuario_id = $1 AND config_name LIKE $2',
            [usuarioId, `${nombreBase}%`]
        );
        const nombresUsados = new Set(existentes.rows.map(r => r.config_name));
        let configName = nombreBase;
        for (let n = 2; nombresUsados.has(configName); n++) {
            configName = `${nombreBase} (${n})`;
        }

        await client.query('BEGIN');

        // Solo puede haber un perfil activo por auricular
        await client.query(
            'UPDATE usuario_custom_configs SET is_active = false WHERE usuario_id = $1 AND headphone_id = $2',
            [usuarioId, headphone_id]
        );

        const queryInsert = `
            INSERT INTO usuario_custom_configs
                (usuario_id, headphone_id, parent_profile_id, config_name, peq_settings, is_active)
            VALUES
                ($1, $2, $3, $4, $5, $6)
            RETURNING *;
        `;

        const nuevaConfig = await client.query(queryInsert, [
            usuarioId,
            headphone_id,
            id,
            configName,
            JSON.stringify(peq_parameters),
            true
        ]);

        await client.query('COMMIT');

        res.status(201).json({
            mensaje: "¡Perfil clonado para personalización!",
            config_custom: nuevaConfig.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID de perfil o auricular ingresado no tiene un formato válido de UUID.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ error: 'El auricular o el perfil oficial especificado no existen en el catálogo.' });
        }
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya existe una configuración con ese nombre. Intentá de nuevo.' });
        }
        next(error);
    } finally {
        client.release();
    }
};

//Exportar funciones para ser usadas en rutas
module.exports = {
    obtenerPerfilesDSP,
    obtenerPerfilPorId,
    crearPerfilOficial,
    eliminarPerfilOficial,
    actualizarPerfilOficial,
    clonarPerfilOficial
};
