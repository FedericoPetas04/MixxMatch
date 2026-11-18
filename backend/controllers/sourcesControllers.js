// =========================================================================
// MIXXMATCH BACKEND - CATÁLOGO DE FUENTES (/sources)
// DACs, amplificadores, DAPs y dongles: listado con filtros, ficha con procedencia y el CRUD de
// administrador. También exporta las columnas y reglas que reutilizan los equipos propios.
// =========================================================================

const db = require('../db');
const { REGLAS_FUENTE, validarCampos } = require('../utils/catalogo');
const { FILTRO_FICHA, parametrosFicha } = require('../utils/acceso');

// Columnas del listado (MixxMatch no maneja precios desde la migración 004)
const COLUMNAS_LISTADO = `
    s.id, s.brand, s.model, s.type, s.form_factor,
    s.power_output_mw, s.power_output_basis, s.power_rated_output, s.output_impedance_ohms,
    s.max_output_vrms, s.output_noise_uv, s.snr_db, s.sinad_db, s.dynamic_range_db, s.thd_n_percent,
    s.pcm_max_khz, s.pcm_max_bits, s.dsd_max, s.data_confidence,
    s.sound_profile, s.exclusive_mode
`;

// Campos editables por un administrador (los JSONB se serializan antes de guardar)
const CAMPOS_EDITABLES = [
    'brand', 'model', 'type', 'form_factor', 'power_output_mw', 'power_output_basis', 'power_rated_output',
    'power_published', 'output_impedance_ohms', 'max_output_vrms', 'output_noise_uv', 'snr_db', 'sinad_db',
    'dynamic_range_db', 'thd_n_percent', 'pcm_max_khz', 'pcm_max_bits', 'dsd_max', 'data_confidence',
    'sound_profile', 'exclusive_mode', 'technical_specs', 'source_url'
];
const CAMPOS_JSON = new Set(['power_output_mw', 'power_output_basis', 'technical_specs']);

// Toma del body solo los campos editables y serializa los que son JSON
const extraerDatos = (body) => Object.fromEntries(
    CAMPOS_EDITABLES
        .filter(c => body[c] !== undefined)
        .map(c => [c, CAMPOS_JSON.has(c) && body[c] !== null ? JSON.stringify(body[c]) : body[c]])
);

// Traduce los errores de PostgreSQL de este recurso a respuestas claras; devuelve la respuesta o null
const errorDeBase = (error, res) => {
    if (error.code === '22P02') return res.status(400).json({ error: 'Uno o más valores no son válidos para el catálogo (revisá type, form_factor, sound_profile o el ID).' });
    if (error.code === '23505') return res.status(409).json({ error: 'Ya existe una fuente con esa marca y modelo.' });
    if (error.code === '23514') return res.status(400).json({ error: 'Algún valor está fuera del rango permitido.' });
    if (error.code === '22001') return res.status(400).json({ error: 'Algún texto supera el largo permitido.' });
    return null;
};

//Obtener todas las fuentes
const obtenerSources = async (req, res, next) => {
    const { type, form_factor } = req.query;

    try {
        console.log('[DB] Obteniendo fuentes con filtros', { type, form_factor });

        const queryParams = [];
        // El listado público es el catálogo: los equipos propios de cada usuario se piden aparte
        const whereClauses = ['s.propietario_id IS NULL'];
        const filtro = (columna, valor) => {
            if (!valor) return;
            queryParams.push(valor);
            whereClauses.push(`s.${columna} = $${queryParams.length}`);
        };
        filtro('type', type);
        filtro('form_factor', form_factor);

        let queryText = `SELECT ${COLUMNAS_LISTADO} FROM sources s WHERE ` + whereClauses.join(' AND ');
        queryText += ' ORDER BY s.brand, s.model';

        const resultado = await db.query(queryText, queryParams);

        res.status(200).json({
            total: resultado.rowCount,
            sources: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'Los parámetros de filtrado ingresados no coinciden con las categorías del catálogo de audio.' });
        }
        next(error);
    }
};

//Obtener detalles de una fuente específica por ID (incluye la procedencia)
const obtenerSourcePorId = async (req, res, next) => {
    const { id } = req.params;

    try {
        console.log(`[DB] Obteniendo componente de audio ID: ${id}`);

        const queryText = `
            SELECT s.*,
                   json_build_object('id', f.id, 'nombre', f.nombre, 'licencia', f.licencia, 'atribucion', f.atribucion) AS fuente_datos
            FROM sources s
            LEFT JOIN fuentes_datos f ON f.id = s.fuente_datos_id
            WHERE s.id = $1 AND ${FILTRO_FICHA('s')}
        `;
        // Un equipo propio solo lo ven su dueño y los administradores
        const resultado = await db.query(queryText, [id, ...parametrosFicha(req)]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                error: "Componente de audio no encontrado en el catálogo."
            });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'ID de componente inválido.' });
        }
        next(error);
    }
};

//Agregar una nueva fuente al catálogo (administrador)
const crearSource = async (req, res, next) => {
    const { brand, model, type, form_factor } = req.body;

    if (!brand || !model || !type || !form_factor) {
        return res.status(400).json({
            error: "Faltan datos obligatorios. Enviá al menos brand, model, type y form_factor."
        });
    }

    const errorValidacion = validarCampos(req.body, REGLAS_FUENTE);
    if (errorValidacion) return res.status(400).json({ error: errorValidacion });

    try {
        console.log(`[DB] Insertando nuevo componente - Marca: ${brand}, Modelo: ${model}`);

        const datos = extraerDatos(req.body);
        const columnas = Object.keys(datos);
        const queryText = `
            INSERT INTO sources (${columnas.join(', ')})
            VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')})
            RETURNING *;
        `;
        const resultado = await db.query(queryText, Object.values(datos));

        res.status(201).json({
            mensaje: "Componente de audio agregado exitosamente al catálogo.",
            source_creado: resultado.rows[0]
        });

    } catch (error) {
        if (errorDeBase(error, res)) return;
        next(error);
    }
};

//Modificar una fuente existente (administrador)
const actualizarSource = async (req, res, next) => {
    const { id } = req.params;

    const errorValidacion = validarCampos(req.body, REGLAS_FUENTE);
    if (errorValidacion) return res.status(400).json({ error: errorValidacion });

    const datos = extraerDatos(req.body);
    if (Object.keys(datos).length === 0) {
        return res.status(400).json({ error: 'No se envió ningún campo para actualizar.' });
    }

    try {
        console.log(`[DB] Actualizando especificaciones de componente ID: ${id}`);

        const columnas = Object.keys(datos);
        const queryText = `
            UPDATE sources
            SET ${columnas.map((c, i) => `${c} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${columnas.length + 1}
            RETURNING *;
        `;
        const resultado = await db.query(queryText, [...Object.values(datos), id]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: "Componente no encontrado para actualizar." });
        }

        res.status(200).json({
            mensaje: "Especificaciones del componente actualizadas con éxito.",
            datos_actualizados: resultado.rows[0]
        });

    } catch (error) {
        if (errorDeBase(error, res)) return;
        next(error);
    }
};

//Eliminar una fuente del catálogo (administrador)
const eliminarSource = async (req, res, next) => {
    const { id } = req.params;

    try {
        console.log(`[DB] Removiendo componente de la tabla sources con ID: ${id}`);

        const queryText = 'DELETE FROM sources WHERE id = $1';
        const resultado = await db.query(queryText, [id]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: "Componente no encontrado para eliminar." });
        }

        res.status(200).json({
            mensaje: `El componente con ID ${id} fue removido del catálogo correctamente.`
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'ID de componente inválido.' });
        }
        if (error.code === '23503') {
            return res.status(409).json({ error: 'No se puede eliminar la fuente: está en uso en setups o configuraciones de usuarios.' });
        }
        next(error);
    }
};

//Exportar las funciones del controlador para ser usadas en las rutas
module.exports = {
    COLUMNAS_LISTADO,
    extraerDatos,
    errorDeBase,
    obtenerSources,
    obtenerSourcePorId,
    crearSource,
    actualizarSource,
    eliminarSource
};
