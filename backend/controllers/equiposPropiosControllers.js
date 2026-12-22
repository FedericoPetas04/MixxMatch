// =========================================================================
// MIXXMATCH BACKEND - EQUIPOS PROPIOS (/usuarios/:usuarioId/equipos)
// Auriculares y fuentes que no están en el catálogo y que cada usuario carga para sí
// (columna propietario_id). Son privados, tienen un máximo por usuario y se borran con la cuenta.
// =========================================================================

const db = require('../db');
const { REGLAS_AURICULAR, REGLAS_FUENTE, validarCampos } = require('../utils/catalogo');
const auriculares = require('./headphonesControllers');
const fuentes = require('./sourcesControllers');

// Campos que un usuario puede cargar (el resto del catálogo es información de las fuentes de datos)
const CAMPOS_AURICULAR = ['brand', 'model', 'impedance_ohms', 'sensitivity_db_mw', 'sensitivity_db_v', 'form_factor', 'acoustic_design', 'driver_type', 'dac_integrado'];
const CAMPOS_FUENTE = ['brand', 'model', 'type', 'form_factor', 'power_output_mw', 'output_impedance_ohms', 'max_output_vrms', 'output_noise_uv', 'pcm_max_khz', 'pcm_max_bits'];
const MAX_EQUIPOS_PROPIOS = 50;

const TIPOS = {
    headphone: {
        tabla: 'headphones', alias: 'h', campos: CAMPOS_AURICULAR, reglas: REGLAS_AURICULAR,
        obligatorios: ['brand', 'model', 'impedance_ohms', 'form_factor'],
        columnaUso: 'headphone_id', columnas: auriculares.COLUMNAS_LISTADO
    },
    source: {
        tabla: 'sources', alias: 's', campos: CAMPOS_FUENTE, reglas: REGLAS_FUENTE,
        obligatorios: ['brand', 'model', 'type', 'form_factor'],
        columnaUso: 'source_id', columnas: fuentes.COLUMNAS_LISTADO
    }
};

// Se queda solo con los campos de la lista que vinieron en el body
const soloPermitidos = (body, campos) => Object.fromEntries(campos.filter(c => body[c] !== undefined).map(c => [c, body[c]]));

// Arma las columnas a guardar con las mismas reglas que usa el administrador
function prepararDatos(tipo, body, actual) {
    const t = TIPOS[tipo];
    const datos = soloPermitidos(body, t.campos);
    const error = validarCampos(datos, t.reglas);
    if (error) return { error };
    for (const campo of ['brand', 'model']) {
        if (datos[campo] !== undefined && (typeof datos[campo] !== 'string' || !datos[campo].trim())) {
            return { error: `"${campo}" no puede estar vacío.` };
        }
        if (typeof datos[campo] === 'string') datos[campo] = datos[campo].trim();
    }
    if (tipo === 'headphone') return { datos: auriculares.completarSensibilidad(datos, actual) };
    return { datos: { ...fuentes.extraerDatos(datos), ...(actual ? {} : { data_confidence: 'propio' }) } };
}

// Traduce los errores de PostgreSQL a respuestas claras; devuelve true si ya respondió
const responderError = (error, res) => {
    if (error.code === '23505') return res.status(409).json({ error: 'Ya cargaste un equipo con esa marca y modelo.' }), true;
    if (error.code === '22P02') return res.status(400).json({ error: 'Algún valor no es válido (revisá los campos de opciones o el ID).' }), true;
    if (error.code === '23514') return res.status(400).json({ error: 'Algún valor está fuera del rango permitido.' }), true;
    if (error.code === '22001') return res.status(400).json({ error: 'Algún texto supera el largo permitido.' }), true;
    return false;
};

//Listar los equipos propios del usuario
const listarEquiposPropios = async (req, res, next) => {
    const { usuarioId } = req.params;
    try {
        const [hp, src] = await Promise.all([
            db.query(`SELECT ${auriculares.COLUMNAS_LISTADO} FROM headphones h WHERE h.propietario_id = $1 ORDER BY h.brand, h.model`, [usuarioId]),
            db.query(`SELECT ${fuentes.COLUMNAS_LISTADO} FROM sources s WHERE s.propietario_id = $1 ORDER BY s.brand, s.model`, [usuarioId])
        ]);
        res.status(200).json({ headphones: hp.rows, sources: src.rows });
    } catch (error) {
        next(error);
    }
};

//Cargar un equipo propio: { tipo: 'headphone' | 'source', ...campos }
const crearEquipoPropio = async (req, res, next) => {
    const { usuarioId } = req.params;
    const { tipo } = req.body;
    const t = TIPOS[tipo];
    if (!t) return res.status(400).json({ error: '"tipo" debe ser "headphone" o "source".' });

    const faltan = t.obligatorios.filter(c => req.body[c] === undefined || req.body[c] === null || req.body[c] === '');
    if (faltan.length > 0) return res.status(400).json({ error: `Faltan datos obligatorios: ${faltan.join(', ')}.` });

    const { datos, error } = prepararDatos(tipo, req.body, null);
    if (error) return res.status(400).json({ error });

    try {
        const { rows: [{ total }] } = await db.query(
            `SELECT (SELECT count(*) FROM headphones WHERE propietario_id = $1) + (SELECT count(*) FROM sources WHERE propietario_id = $1) AS total`,
            [usuarioId]
        );
        if (Number(total) >= MAX_EQUIPOS_PROPIOS) {
            return res.status(400).json({ error: `Podés cargar hasta ${MAX_EQUIPOS_PROPIOS} equipos propios.` });
        }

        const columnas = [...Object.keys(datos), 'propietario_id'];
        const valores = [...Object.values(datos), usuarioId];
        const { rows } = await db.query(
            `INSERT INTO ${t.tabla} (${columnas.join(', ')}) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
            valores
        );
        const { rows: [equipo] } = await db.query(`SELECT ${t.columnas} FROM ${t.tabla} ${t.alias} WHERE ${t.alias}.id = $1`, [rows[0].id]);
        res.status(201).json({ mensaje: 'Equipo propio guardado.', tipo, equipo });
    } catch (error) {
        if (responderError(error, res)) return;
        next(error);
    }
};

//Editar un equipo propio
const actualizarEquipoPropio = async (req, res, next) => {
    const { usuarioId, tipo, id } = req.params;
    const t = TIPOS[tipo];
    if (!t) return res.status(404).json({ error: 'Tipo de equipo inexistente.' });

    try {
        const { rows: [actual] } = await db.query(`SELECT * FROM ${t.tabla} WHERE id = $1 AND propietario_id = $2`, [id, usuarioId]);
        if (!actual) return res.status(404).json({ error: 'Ese equipo no existe o no es tuyo.' });

        const { datos, error } = prepararDatos(tipo, req.body, actual);
        if (error) return res.status(400).json({ error });
        const columnas = Object.keys(datos);
        if (columnas.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar.' });

        await db.query(
            `UPDATE ${t.tabla} SET ${columnas.map((c, i) => `${c} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
             WHERE id = $${columnas.length + 1} AND propietario_id = $${columnas.length + 2}`,
            [...Object.values(datos), id, usuarioId]
        );
        const { rows: [equipo] } = await db.query(`SELECT ${t.columnas} FROM ${t.tabla} ${t.alias} WHERE ${t.alias}.id = $1`, [id]);
        res.status(200).json({ mensaje: 'Equipo propio actualizado.', tipo, equipo });
    } catch (error) {
        if (responderError(error, res)) return;
        next(error);
    }
};

//Borrar un equipo propio: sale del inventario; si lo usa un setup o un perfil de EQ, primero hay que cambiarlos
const eliminarEquipoPropio = async (req, res, next) => {
    const { usuarioId, tipo, id } = req.params;
    const t = TIPOS[tipo];
    if (!t) return res.status(404).json({ error: 'Tipo de equipo inexistente.' });

    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const { rowCount } = await client.query(`SELECT 1 FROM ${t.tabla} WHERE id = $1 AND propietario_id = $2 FOR UPDATE`, [id, usuarioId]);
        if (rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Ese equipo no existe o no es tuyo.' });
        }

        const { rows: [uso] } = await client.query(
            `SELECT (SELECT count(*)::int FROM usuario_setups WHERE ${t.columnaUso} = $1) AS setups,
                    (SELECT count(*)::int FROM usuario_custom_configs WHERE ${t.columnaUso} = $1) AS perfiles`,
            [id]
        );
        if (uso.setups > 0 || uso.perfiles > 0) {
            await client.query('ROLLBACK');
            const donde = [uso.setups > 0 && `${uso.setups} setup(s)`, uso.perfiles > 0 && `${uso.perfiles} perfil(es) de EQ`].filter(Boolean).join(' y ');
            return res.status(409).json({ error: `Este equipo se usa en ${donde}. Cambialos o borralos antes de quitarlo.` });
        }

        await client.query(`DELETE FROM usuario_inventario WHERE ${t.columnaUso} = $1`, [id]);
        await client.query(`DELETE FROM ${t.tabla} WHERE id = $1`, [id]);
        await client.query('COMMIT');
        res.status(200).json({ mensaje: 'Equipo propio eliminado.' });
    } catch (error) {
        await client.query('ROLLBACK');
        if (responderError(error, res)) return;
        next(error);
    } finally {
        client.release();
    }
};

module.exports = { listarEquiposPropios, crearEquipoPropio, actualizarEquipoPropio, eliminarEquipoPropio, MAX_EQUIPOS_PROPIOS };
