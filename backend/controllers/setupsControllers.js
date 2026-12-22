// =========================================================================
// MIXXMATCH BACKEND - SETUPS DEL USUARIO (/usuarios/:usuarioId/setups)
// Cadenas de sonido con nombre: auricular + fuente (DAC) + amplificador opcional, con ambiente.
// Cada usuario puede tener varias y una sola activa. Con un auricular que trae su propio DAC
// (dac_integrado, migración 008) la fuente es opcional; sin fuente no hay amplificador aparte.
// =========================================================================

const db = require('../db');
const { validarNombre, validarBooleanoOpcional, validarFuenteDelSetup } = require('../utils/validaciones');
const { equiposAccesibles } = require('../utils/acceso');

// Ambientes de un setup (enum ambiente_tipos, el mismo de usuarios.environment)
const AMBIENTES = ['home_office', 'office', 'travel', 'studio', 'outdoor'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cadena completa de cada setup: auricular, fuente (DAC) y, si hay, el amplificador separado (migración 005)
const COLUMNAS_SETUP = `
    s.id,
    s.setup_name,
    s.is_active,
    s.ambiente,
    s.created_at,
    json_build_object(
        'id', h.id,
        'brand', h.brand,
        'model', h.model,
        'form_factor', h.form_factor,
        'acoustic_design', h.acoustic_design,
        'impedance_ohms', h.impedance_ohms,
        'sensitivity_db_mw', h.sensitivity_db_mw,
        'dac_integrado', h.dac_integrado
    ) as headphone,
    CASE WHEN src.id IS NULL THEN NULL ELSE json_build_object(
        'id', src.id,
        'brand', src.brand,
        'model', src.model,
        'type', src.type
    ) END as source,
    CASE WHEN amp.id IS NULL THEN NULL ELSE json_build_object(
        'id', amp.id,
        'brand', amp.brand,
        'model', amp.model,
        'type', amp.type
    ) END as amp
`;
const JOINS_SETUP = `
    FROM usuario_setups s
    JOIN headphones h ON s.headphone_id = h.id
    LEFT JOIN sources src ON s.source_id = src.id
    LEFT JOIN sources amp ON s.amp_id = amp.id
`;

// La fuente del setup según el auricular: sin DAC integrado es obligatoria (devuelve el error o null)
async function revisarFuente(client, { headphoneId, sourceId, ampId }) {
    const { rows: [hp] } = await client.query('SELECT dac_integrado FROM headphones WHERE id = $1', [headphoneId]);
    return validarFuenteDelSetup({ dacIntegrado: Boolean(hp && hp.dac_integrado), sourceId, ampId });
}

// Valida amp_id y ambiente cuando vienen en el body (null los borra)
const validarExtras = ({ amp_id, ambiente }) => {
    if (amp_id !== undefined && amp_id !== null && (typeof amp_id !== 'string' || !UUID.test(amp_id))) {
        return '"amp_id" debe ser un UUID o null.';
    }
    if (ambiente !== undefined && ambiente !== null && !AMBIENTES.includes(ambiente)) {
        return `"ambiente" debe ser uno de: ${AMBIENTES.join(', ')}.`;
    }
    return null;
};

// Traduce los errores de PostgreSQL de los setups; devuelve true si ya respondió
const errorDeSetup = (error, res) => {
    if (error.code === '23503') return res.status(400).json({ error: 'El auricular, la fuente o el amplificador especificados no existen en el catálogo.' }), true;
    if (error.code === '22P02') return res.status(400).json({ error: 'El ID de auricular, fuente o amplificador ingresado no tiene un formato válido de UUID.' }), true;
    if (error.code === '23514') return res.status(400).json({ error: 'El amplificador no puede ser la misma fuente que el DAC.' }), true;
    return false;
};

//Obtener todos los setups de un usuario
const obtenerSetupUsuario = async (req, res, next) => {
    const { usuarioId } = req.params;

    try {
        console.log(`[DB] Obteniendo setups con hardware real para usuario ID: ${usuarioId}`);

        const queryText = `
            SELECT ${COLUMNAS_SETUP},
                (
                    -- Solo la configuración personalizada que el usuario activó para ese auricular.
                    SELECT json_build_object(
                        'tipo', 'custom',
                        'nombre', cc.config_name,
                        'id_referencia', cc.id
                    )
                    FROM usuario_custom_configs cc
                    WHERE cc.headphone_id = s.headphone_id AND cc.usuario_id = s.usuario_id AND cc.is_active = true
                    LIMIT 1
                ) as config_activa
            ${JOINS_SETUP}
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

        const resultado = await db.query(`SELECT s.usuario_id, ${COLUMNAS_SETUP} ${JOINS_SETUP} WHERE s.id = $1 AND s.usuario_id = $2`, [id, usuarioId]);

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
    const { headphone_id, source_id, amp_id, ambiente, setup_name, is_active } = req.body;

    if (!headphone_id || !setup_name) {
        return res.status(400).json({
            error: "Faltan campos obligatorios: 'headphone_id' y 'setup_name' son requeridos ('source_id' también, salvo que el auricular tenga DAC integrado)."
        });
    }

    const errorValidacion = validarNombre(setup_name, 'setup_name') || validarBooleanoOpcional(is_active, 'is_active') || validarExtras(req.body);
    if (errorValidacion) {
        return res.status(400).json({ error: errorValidacion });
    }

    // Un setup nuevo queda activo salvo que se indique lo contrario
    const activo = is_active !== undefined ? is_active : true;
    const client = await db.connect();

    try {
        console.log(`[DB] Insertando nuevo setup para usuario ID: ${usuarioId}`);
        await client.query('BEGIN');

        // Solo equipos del catálogo o propios del usuario
        if (!(await equiposAccesibles(usuarioId, { headphones: [headphone_id], sources: [source_id, amp_id] }, client))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'El auricular, la fuente o el amplificador especificados no existen en el catálogo.' });
        }
        const errorFuente = await revisarFuente(client, { headphoneId: headphone_id, sourceId: source_id || null, ampId: amp_id || null });
        if (errorFuente) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: errorFuente });
        }

        if (activo === true) {
            await client.query('UPDATE usuario_setups SET is_active = false WHERE usuario_id = $1', [usuarioId]);
        }

        const resultado = await client.query(
            `INSERT INTO usuario_setups (usuario_id, headphone_id, source_id, amp_id, ambiente, setup_name, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
            [usuarioId, headphone_id, source_id || null, amp_id || null, ambiente || null, setup_name.trim(), activo]
        );
        const creado = await client.query(`SELECT ${COLUMNAS_SETUP} ${JOINS_SETUP} WHERE s.id = $1`, [resultado.rows[0].id]);

        await client.query('COMMIT');

        res.status(201).json({
            mensaje: "¡Cadena de audio (Setup) registrada con éxito!",
            setup_creado: creado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (errorDeSetup(error, res)) return;
        next(error);
    } finally {
        client.release();
    }
};

//Modificar un setup existente (solo los campos que llegan; amp_id, ambiente y source_id aceptan null para borrarlos)
const actualizarSetupUsuario = async (req, res, next) => {
    const { usuarioId, id } = req.params;
    const { setup_name, headphone_id, source_id, amp_id, is_active } = req.body;

    const errorValidacion =
        (setup_name !== undefined ? validarNombre(setup_name, 'setup_name') : null) ||
        validarBooleanoOpcional(is_active, 'is_active') ||
        validarExtras(req.body);
    if (errorValidacion) {
        return res.status(400).json({ error: errorValidacion });
    }
    if (headphone_id !== undefined && !headphone_id) {
        return res.status(400).json({ error: 'El setup necesita un auricular.' });
    }

    const cambios = {};
    if (setup_name !== undefined) cambios.setup_name = setup_name.trim();
    for (const campo of ['headphone_id', 'source_id', 'amp_id', 'ambiente', 'is_active']) {
        if (req.body[campo] !== undefined) cambios[campo] = req.body[campo] === '' ? null : req.body[campo];
    }
    if (Object.keys(cambios).length === 0) {
        return res.status(400).json({ error: 'No hay campos para actualizar.' });
    }

    const client = await db.connect();

    try {
        console.log(`[DB] Modificando setup ID: ${id} para usuario ID: ${usuarioId}`);
        await client.query('BEGIN');

        if (!(await equiposAccesibles(usuarioId, { headphones: [headphone_id], sources: [source_id, amp_id] }, client))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'El auricular, la fuente o el amplificador especificados no existen en el catálogo.' });
        }

        // La cadena como va a quedar (lo que llega más lo guardado) tiene que tener fuente si el auricular la necesita
        if (['headphone_id', 'source_id', 'amp_id'].some(c => cambios[c] !== undefined)) {
            const { rows: [actual] } = await client.query(
                'SELECT headphone_id, source_id, amp_id FROM usuario_setups WHERE id = $1 AND usuario_id = $2 FOR UPDATE', [id, usuarioId]
            );
            if (actual) {
                const final = { ...actual };
                for (const c of ['headphone_id', 'source_id', 'amp_id']) if (cambios[c] !== undefined) final[c] = cambios[c];
                const errorFuente = await revisarFuente(client, { headphoneId: final.headphone_id, sourceId: final.source_id, ampId: final.amp_id });
                if (errorFuente) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: errorFuente });
                }
            }
        }

        if (is_active === true) {
            await client.query('UPDATE usuario_setups SET is_active = false WHERE usuario_id = $1 AND id <> $2', [usuarioId, id]);
        }

        const columnas = Object.keys(cambios);
        const resultado = await client.query(
            `UPDATE usuario_setups SET ${columnas.map((c, i) => `${c} = $${i + 1}`).join(', ')}
             WHERE id = $${columnas.length + 1} AND usuario_id = $${columnas.length + 2}
             RETURNING id`,
            [...Object.values(cambios), id, usuarioId]
        );

        if (resultado.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                error: "El setup que intentas modificar no existe o no pertenece a este usuario."
            });
        }
        const actualizado = await client.query(`SELECT ${COLUMNAS_SETUP} ${JOINS_SETUP} WHERE s.id = $1`, [id]);

        await client.query('COMMIT');

        res.status(200).json({
            mensaje: "Setup actualizado correctamente.",
            datos_actualizados: actualizado.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        if (errorDeSetup(error, res)) return;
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
