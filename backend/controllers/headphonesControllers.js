// =========================================================================
// MIXXMATCH BACKEND - CATÁLOGO DE AURICULARES (/headphones)
// Listado con filtros, ficha con procedencia y resumen de mediciones, curvas de respuesta en
// frecuencia y el CRUD de administrador. Completa la sensibilidad en la unidad que falte (dB/mW o dB/V).
// =========================================================================

const db = require('../db');
const { REGLAS_AURICULAR, validarCampos, dbVaDbMw, dbMwaDbV } = require('../utils/catalogo');
const { FILTRO_FICHA, parametrosFicha } = require('../utils/acceso');

// Columnas del listado (sin datos pesados: las curvas FR se piden aparte)
const COLUMNAS_LISTADO = `
    h.id, h.brand, h.model, h.impedance_ohms, h.sensitivity_db_mw, h.sensitivity_db_v, h.sensitivity_basis,
    h.sound_signature, h.sound_signature_origin, h.form_factor, h.acoustic_design, h.driver_type,
    h.needs_energizer, h.dac_integrado, h.sensitivity_published,
    h.technical_specs->'firma_heuristica'->'relativo_a_mediana_db' AS desvio_firma,
    EXISTS (SELECT 1 FROM fr_measurements m WHERE m.headphone_id = h.id) AS tiene_medicion,
    (SELECT count(*)::int FROM dsp_profiles d WHERE d.headphone_id = h.id AND d.is_official) AS perfiles_oficiales
`;

// Campos editables por un administrador
const CAMPOS_EDITABLES = [
    'brand', 'model', 'impedance_ohms', 'sensitivity_db_mw', 'sensitivity_db_v', 'sensitivity_basis',
    'sound_signature', 'form_factor', 'acoustic_design', 'driver_type',
    'needs_energizer', 'dac_integrado', 'source_url'
];
// sound_signature_origin no se recibe: lo fija completarSensibilidad() en 'manual' cuando un admin carga la firma

/**
 * Mantiene coherentes impedancia y sensibilidad (dB/mW = dB/V − 10·log10(1000/Z)).
 * `actual` es la fila guardada (al editar) o null (al crear).
 *  - Si llega solo dB/V → se calcula dB/mW (la que usa el cálculo de sinergia).
 *  - Si llega solo dB/mW → se calcula dB/V.
 *  - Si cambia solo la impedancia → se recalcula la sensibilidad derivada: dB/mW cuando el dato original
 *    era por voltio (basis 'converted-from-per-volt'), dB/V en el resto de los casos.
 */
function completarSensibilidad(datos, actual) {
    const salida = { ...datos };
    const impedancia = Number(salida.impedance_ohms ?? actual?.impedance_ohms) || null;
    const tieneV = salida.sensitivity_db_v !== undefined;
    const tieneMw = salida.sensitivity_db_mw !== undefined;

    if (impedancia && tieneV && !tieneMw) {
        salida.sensitivity_db_mw = salida.sensitivity_db_v === null ? null : dbVaDbMw(salida.sensitivity_db_v, impedancia);
        salida.sensitivity_basis = salida.sensitivity_basis || 'converted-from-per-volt';
    } else if (impedancia && tieneMw && !tieneV) {
        salida.sensitivity_db_v = salida.sensitivity_db_mw === null ? null : dbMwaDbV(salida.sensitivity_db_mw, impedancia);
        salida.sensitivity_basis = salida.sensitivity_basis || 'manual';
    } else if (actual && salida.impedance_ohms !== undefined && !tieneV && !tieneMw) {
        if (actual.sensitivity_basis === 'converted-from-per-volt' && actual.sensitivity_db_v !== null) {
            salida.sensitivity_db_mw = dbVaDbMw(Number(actual.sensitivity_db_v), impedancia);
        } else if (actual.sensitivity_db_mw !== null) {
            salida.sensitivity_db_v = dbMwaDbV(Number(actual.sensitivity_db_mw), impedancia);
        }
    } else if (tieneMw && salida.sensitivity_basis === undefined) {
        salida.sensitivity_basis = 'manual';
    }

    if (salida.sound_signature !== undefined) salida.sound_signature_origin = 'manual';
    return salida;
}

// Traduce los errores de PostgreSQL de este recurso a respuestas claras
const errorDeBase = (error, res) => {
    if (error.code === '22P02') return res.status(400).json({ error: 'Uno o más valores no son válidos para el catálogo (revisá los campos enumerados o el ID).' });
    if (error.code === '23505') return res.status(409).json({ error: 'Ya existe un auricular con esa marca y modelo.' });
    if (error.code === '23514') return res.status(400).json({ error: 'Algún valor está fuera del rango permitido (impedancia o sensibilidad).' });
    return null;
};

//Obtener todos los auriculares (filtros opcionales: form_factor, acoustic_design, driver_type, signature, con_medicion)
const obtenerAuriculares = async (req, res, next) => {
    const { form_factor, acoustic_design, driver_type, signature, con_medicion } = req.query;

    try {
        console.log('[DB] Obteniendo auriculares con filtros', { form_factor, acoustic_design, driver_type, signature, con_medicion });

        const queryParams = [];
        // El listado público es el catálogo: los equipos propios de cada usuario se piden aparte
        const whereClauses = ['h.propietario_id IS NULL'];
        const filtro = (columna, valor) => {
            if (!valor) return;
            queryParams.push(valor);
            whereClauses.push(`h.${columna} = $${queryParams.length}`);
        };
        filtro('form_factor', form_factor);
        filtro('acoustic_design', acoustic_design);
        filtro('driver_type', driver_type);
        filtro('sound_signature', signature);
        if (con_medicion === 'true') whereClauses.push('EXISTS (SELECT 1 FROM fr_measurements m WHERE m.headphone_id = h.id)');

        let queryText = `SELECT ${COLUMNAS_LISTADO} FROM headphones h WHERE ` + whereClauses.join(' AND ');
        queryText += ' ORDER BY h.brand, h.model';

        const resultado = await db.query(queryText, queryParams);

        res.status(200).json({
            total: resultado.rowCount,
            headphones: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'Los filtros ingresados no corresponden a opciones válidas del catálogo de audio.' });
        }
        next(error);
    }
};

//Obtener detalles de un auricular específico por ID (incluye procedencia y el resumen de sus mediciones)
const obtenerAuricularPorId = async (req, res, next) => {
    const { id } = req.params;

    try {
        console.log(`[DB] Obteniendo detalles para auricular ID: ${id}`);

        const queryText = `
            SELECT h.*,
                   json_build_object('id', f.id, 'nombre', f.nombre, 'licencia', f.licencia, 'atribucion', f.atribucion) AS fuente_datos,
                   COALESCE((
                       SELECT json_agg(json_build_object('id', m.id, 'reviewer', m.reviewer, 'rig', m.rig,
                                       'source_name', m.source_name, 'is_preferred', m.is_preferred)
                                       ORDER BY m.is_preferred DESC, m.reviewer)
                       FROM fr_measurements m WHERE m.headphone_id = h.id
                   ), '[]'::json) AS mediciones
            FROM headphones h
            LEFT JOIN fuentes_datos f ON f.id = h.fuente_datos_id
            WHERE h.id = $1 AND ${FILTRO_FICHA('h')}
        `;
        // Un equipo propio solo lo ven su dueño y los administradores
        const resultado = await db.query(queryText, [id, ...parametrosFicha(req)]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'Auricular no encontrado.' });
        }

        res.status(200).json(resultado.rows[0]);

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Obtener las mediciones de respuesta en frecuencia de un auricular (?preferida=true devuelve solo la principal)
const obtenerMedicionesFR = async (req, res, next) => {
    const { id } = req.params;
    const soloPreferida = req.query.preferida === 'true';

    try {
        console.log(`[DB] Obteniendo mediciones FR del auricular ID: ${id}`);

        const queryText = `
            SELECT m.id, m.reviewer, m.rig, m.source_name, m.is_preferred, m.match_method,
                   m.normalized_at_hz, m.points, m.data, f.atribucion
            FROM fr_measurements m
            JOIN fuentes_datos f ON f.id = m.fuente_datos_id
            WHERE m.headphone_id = $1 ${soloPreferida ? 'AND m.is_preferred' : ''}
            ORDER BY m.is_preferred DESC, m.reviewer
        `;
        const resultado = await db.query(queryText, [id]);

        res.status(200).json({
            headphone_id: id,
            total: resultado.rowCount,
            mediciones: resultado.rows
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID ingresado no tiene un formato válido de UUID.' });
        }
        next(error);
    }
};

//Agregar un nuevo auricular al catálogo (administrador)
const crearAuricular = async (req, res, next) => {
    const { brand, model, impedance_ohms, form_factor } = req.body;

    if (!brand || !model || !impedance_ohms || !form_factor) {
        return res.status(400).json({
            error: 'Faltan datos obligatorios. Enviá al menos brand, model, impedance_ohms y form_factor.'
        });
    }

    const errorValidacion = validarCampos(req.body, REGLAS_AURICULAR);
    if (errorValidacion) return res.status(400).json({ error: errorValidacion });

    const datos = completarSensibilidad(
        Object.fromEntries(CAMPOS_EDITABLES.filter(c => req.body[c] !== undefined).map(c => [c, req.body[c]])),
        null
    );

    try {
        console.log(`[DB] Creando nuevo auricular - Marca: ${brand}, Modelo: ${model}`);

        const columnas = Object.keys(datos);
        const queryText = `
            INSERT INTO headphones (${columnas.join(', ')})
            VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')})
            RETURNING *;
        `;
        const resultado = await db.query(queryText, Object.values(datos));

        res.status(201).json({
            mensaje: 'Auricular agregado exitosamente al catálogo.',
            auricular_creado: resultado.rows[0]
        });

    } catch (error) {
        if (errorDeBase(error, res)) return;
        next(error);
    }
};

//Modificar las especificaciones de un auricular existente (administrador)
const actualizarAuricular = async (req, res, next) => {
    const { id } = req.params;

    const errorValidacion = validarCampos(req.body, REGLAS_AURICULAR);
    if (errorValidacion) return res.status(400).json({ error: errorValidacion });

    try {
        // Las conversiones de sensibilidad necesitan la impedancia y la sensibilidad guardadas
        const actual = await db.query(
            'SELECT impedance_ohms, sensitivity_db_mw, sensitivity_db_v, sensitivity_basis FROM headphones WHERE id = $1',
            [id]
        );
        if (actual.rowCount === 0) {
            return res.status(404).json({ error: 'Auricular no encontrado para actualización.' });
        }

        const datos = completarSensibilidad(
            Object.fromEntries(CAMPOS_EDITABLES.filter(c => req.body[c] !== undefined).map(c => [c, req.body[c]])),
            actual.rows[0]
        );
        if (Object.keys(datos).length === 0) {
            return res.status(400).json({ error: 'No se envió ningún campo para actualizar.' });
        }

        console.log(`[DB] Actualizando auricular ID: ${id}`);

        const columnas = Object.keys(datos);
        const queryText = `
            UPDATE headphones
            SET ${columnas.map((c, i) => `${c} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${columnas.length + 1}
            RETURNING *;
        `;
        const resultado = await db.query(queryText, [...Object.values(datos), id]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'Auricular no encontrado para actualización.' });
        }

        res.status(200).json({
            mensaje: 'Auricular actualizado con éxito.',
            datos_actualizados: resultado.rows[0]
        });

    } catch (error) {
        if (errorDeBase(error, res)) return;
        next(error);
    }
};

//Eliminar un auricular del catálogo (administrador)
const eliminarAuricular = async (req, res, next) => {
    const { id } = req.params;

    try {
        console.log(`[DB] DELETE FROM headphones WHERE id = ${id}`);

        const queryText = 'DELETE FROM headphones WHERE id = $1';
        const resultado = await db.query(queryText, [id]);

        if (resultado.rowCount === 0) {
            return res.status(404).json({ error: 'Auricular no encontrado para eliminar.' });
        }

        res.status(200).json({
            mensaje: `El auricular con ID ${id} fue removido del catálogo correctamente.`
        });

    } catch (error) {
        if (error.code === '22P02') {
            return res.status(400).json({ error: 'El ID ingresado no tiene un formato válido de UUID.' });
        }
        if (error.code === '23503') {
            return res.status(409).json({ error: 'No se puede eliminar el auricular: está en uso en setups o configuraciones de usuarios.' });
        }
        next(error);
    }
};

//Exportar funciones para ser usadas en rutas
module.exports = {
    COLUMNAS_LISTADO,
    CAMPOS_EDITABLES,
    completarSensibilidad,
    errorDeBase,
    obtenerAuriculares,
    obtenerAuricularPorId,
    obtenerMedicionesFR,
    crearAuricular,
    actualizarAuricular,
    eliminarAuricular
};
