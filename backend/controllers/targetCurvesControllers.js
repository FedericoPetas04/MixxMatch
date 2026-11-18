// =========================================================================
// MIXXMATCH BACKEND - CURVAS OBJETIVO (/target-curves)
// Curvas de referencia (Harman, diffuse field, etc.) contra las que se comparan las mediciones.
// Listarlas y verlas es público; crearlas es solo para administradores.
// =========================================================================

const db = require('../db');
const { ENUMS, validarCampos } = require('../utils/catalogo');

// Reglas de validación de una curva objetivo nueva
const REGLAS_TARGET = {
    name: { tipo: 'texto', max: 100 },
    description: { tipo: 'texto', max: 2000 },
    applies_to: { enum: ENUMS.form_factor_auricular },
    rig: { tipo: 'texto', max: 60 },
    curve_data: { tipo: 'curva' }
};

//Obtener todas las curvas objetivo del sistema (sin los puntos de la curva, que se piden por ID)
const obtenerTargets = async (req, res, next) => {
    try {
        console.log('[DB] Listando todas las curvas de referencia globales');

        const queryText = `
            SELECT t.id, t.name, t.description, t.applies_to, t.rig, (t.curve_data IS NOT NULL) AS tiene_curva,
                   f.atribucion
            FROM target_curves t
            LEFT JOIN fuentes_datos f ON f.id = t.fuente_datos_id
            ORDER BY t.applies_to NULLS LAST, t.name ASC
        `;
        const resultado = await db.query(queryText);

        res.status(200).json({
            total: resultado.rowCount,
            targets: resultado.rows
        });
    } catch (error) {
        next(error);
    }
};

//Crear una nueva curva de referencia (Administrador)
const crearTarget = async (req, res, next) => {
    const { name, description, applies_to, rig, curve_data } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'El campo "name" es obligatorio.' });
    }

    const errorValidacion = validarCampos(req.body, REGLAS_TARGET);
    if (errorValidacion) return res.status(400).json({ error: errorValidacion });

    try {
        console.log(`[DB] Insertando nueva curva objetivo: ${name}`);

        const queryText = `
            INSERT INTO target_curves (name, description, applies_to, rig, curve_data)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id, name, description, applies_to, rig
        `;
        const resultado = await db.query(queryText, [
            name, description || null, applies_to || null, rig || null,
            curve_data ? JSON.stringify({ freq: curve_data.freq, db: curve_data.db }) : null
        ]);

        res.status(201).json({
            mensaje: 'Curva objetivo registrada con éxito.',
            target: resultado.rows[0]
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Esa curva de referencia ya existe en el sistema.' });
        }
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'Valor inválido para "applies_to".' });
        }
        next(error);
    }
};

//Obtener curva objetivo por ID (incluye los puntos de la curva)
const obtenerTargetPorId = async (req, res, next) => {
    const { id } = req.params;

    try {
        console.log(`[DB] Obteniendo detalles de curva objetivo ID: ${id}`);

        const queryText = `
            SELECT t.*, f.atribucion
            FROM target_curves t
            LEFT JOIN fuentes_datos f ON f.id = t.fuente_datos_id
            WHERE t.id = $1
        `;
        const resultado = await db.query(queryText, [id]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'Curva de referencia no encontrada.' });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

module.exports = {
    obtenerTargets,
    crearTarget,
    obtenerTargetPorId
};
