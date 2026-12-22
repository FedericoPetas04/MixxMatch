// =========================================================================
// MIXXMATCH BACKEND - INVENTARIO DEL USUARIO (/usuarios/:usuarioId/inventario)
// Los equipos que el usuario tiene (un auricular o una fuente por fila, con notas): listar, agregar,
// sincronizar en bloque, editar notas y quitar.
// =========================================================================

const db = require('../db');
const { equiposAccesibles } = require('../utils/acceso');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTAS = 500;
const MAX_SINCRONIZAR = 200;

// Cada fila del inventario se devuelve con el tipo y el id del equipo, como lo usa el frontend
const COLUMNAS = `
    i.id, i.notas, i.created_at,
    CASE WHEN i.headphone_id IS NOT NULL THEN 'headphone' ELSE 'source' END AS tipo,
    COALESCE(i.headphone_id, i.source_id) AS item_id,
    COALESCE(h.brand || ' ' || h.model, s.brand || ' ' || s.model) AS nombre
`;

// Las notas son opcionales: texto de hasta MAX_NOTAS caracteres
const validarNotas = (notas) => {
    if (notas === undefined || notas === null) return null;
    if (typeof notas !== 'string') return '"notas" debe ser texto.';
    if (notas.length > MAX_NOTAS) return `"notas" no puede superar los ${MAX_NOTAS} caracteres.`;
    return null;
};

// Arma headphone_id / source_id a partir de { tipo, item_id }
const columnaPorTipo = (tipo) => (tipo === 'headphone' ? 'headphone_id' : tipo === 'source' ? 'source_id' : null);

//Listar el inventario del usuario
const obtenerInventario = async (req, res, next) => {
    try {
        const { rows } = await db.query(
            `SELECT ${COLUMNAS}
             FROM usuario_inventario i
             LEFT JOIN headphones h ON h.id = i.headphone_id
             LEFT JOIN sources s ON s.id = i.source_id
             WHERE i.usuario_id = $1
             ORDER BY i.created_at`,
            [req.params.usuarioId]
        );
        res.status(200).json(rows);
    } catch (error) {
        next(error);
    }
};

//Agregar un equipo: { tipo: 'headphone' | 'source', item_id, notas? }
const agregarAlInventario = async (req, res, next) => {
    const { tipo, item_id, notas } = req.body;
    const columna = columnaPorTipo(tipo);

    if (!columna) return res.status(400).json({ error: '"tipo" debe ser "headphone" o "source".' });
    if (typeof item_id !== 'string' || !UUID.test(item_id)) return res.status(400).json({ error: '"item_id" debe ser un UUID.' });
    const errorNotas = validarNotas(notas);
    if (errorNotas) return res.status(400).json({ error: errorNotas });

    try {
        // Del catálogo o propio del usuario (no el equipo privado de otro)
        const usuarioId = req.params.usuarioId;
        if (!(await equiposAccesibles(usuarioId, tipo === 'headphone' ? { headphones: [item_id] } : { sources: [item_id] }))) {
            return res.status(404).json({ error: 'Ese equipo no existe en el catálogo.' });
        }
        const { rows } = await db.query(
            `INSERT INTO usuario_inventario (usuario_id, ${columna}, notas)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING
             RETURNING id`,
            [req.params.usuarioId, item_id, notas ?? null]
        );
        if (rows.length === 0) {
            return res.status(409).json({ error: 'Ese equipo ya está en tu inventario.' });
        }
        res.status(201).json({ mensaje: 'Equipo agregado al inventario.', id: rows[0].id });
    } catch (error) {
        if (error.code === '23503') return res.status(404).json({ error: 'Ese equipo no existe en el catálogo.' });
        next(error);
    }
};

//Sincronizar en bloque (para pasar el inventario que estaba guardado en el navegador)
//{ headphone_ids: [], source_ids: [] } → agrega los que falten y no borra nada
const sincronizarInventario = async (req, res, next) => {
    const { headphone_ids = [], source_ids = [] } = req.body;

    for (const [nombre, lista] of [['headphone_ids', headphone_ids], ['source_ids', source_ids]]) {
        if (!Array.isArray(lista) || lista.some(id => typeof id !== 'string' || !UUID.test(id))) {
            return res.status(400).json({ error: `"${nombre}" debe ser una lista de UUID.` });
        }
    }
    if (headphone_ids.length + source_ids.length > MAX_SINCRONIZAR) {
        return res.status(400).json({ error: `Se pueden sincronizar hasta ${MAX_SINCRONIZAR} equipos por vez.` });
    }

    try {
        // Solo se insertan los que existen en el catálogo; los demás se ignoran
        const { rowCount: auriculares } = await db.query(
            `INSERT INTO usuario_inventario (usuario_id, headphone_id)
             SELECT $1, h.id FROM headphones h WHERE h.id = ANY($2::uuid[]) AND (h.propietario_id IS NULL OR h.propietario_id = $1)
             ON CONFLICT DO NOTHING`,
            [req.params.usuarioId, headphone_ids]
        );
        const { rowCount: fuentes } = await db.query(
            `INSERT INTO usuario_inventario (usuario_id, source_id)
             SELECT $1, s.id FROM sources s WHERE s.id = ANY($2::uuid[]) AND (s.propietario_id IS NULL OR s.propietario_id = $1)
             ON CONFLICT DO NOTHING`,
            [req.params.usuarioId, source_ids]
        );
        res.status(200).json({ mensaje: 'Inventario sincronizado.', agregados: auriculares + fuentes });
    } catch (error) {
        next(error);
    }
};

//Editar las notas de un equipo del inventario
const actualizarNotas = async (req, res, next) => {
    const { notas } = req.body;
    // Para borrarlas hay que mandar null: si faltan, la petición está incompleta
    if (notas === undefined) return res.status(400).json({ error: 'Mandá "notas" (texto, o null para borrarlas).' });
    const errorNotas = validarNotas(notas);
    if (errorNotas) return res.status(400).json({ error: errorNotas });

    try {
        const { rowCount } = await db.query(
            'UPDATE usuario_inventario SET notas = $1 WHERE id = $2 AND usuario_id = $3',
            [notas ?? null, req.params.id, req.params.usuarioId]
        );
        if (rowCount === 0) return res.status(404).json({ error: 'Ese equipo no está en tu inventario.' });
        res.status(200).json({ mensaje: 'Notas actualizadas.' });
    } catch (error) {
        if (error.code === '22P02') return res.status(400).json({ error: 'ID inválido.' });
        next(error);
    }
};

//Quitar un equipo: por id de la fila o por { tipo, item_id } en la query (?tipo=headphone&item_id=...)
const quitarDelInventario = async (req, res, next) => {
    try {
        let resultado;
        if (req.params.id) {
            resultado = await db.query(
                'DELETE FROM usuario_inventario WHERE id = $1 AND usuario_id = $2',
                [req.params.id, req.params.usuarioId]
            );
        } else {
            const columna = columnaPorTipo(req.query.tipo);
            if (!columna || !UUID.test(String(req.query.item_id || ''))) {
                return res.status(400).json({ error: 'Indicá "tipo" (headphone o source) e "item_id".' });
            }
            resultado = await db.query(
                `DELETE FROM usuario_inventario WHERE usuario_id = $1 AND ${columna} = $2`,
                [req.params.usuarioId, req.query.item_id]
            );
        }
        if (resultado.rowCount === 0) return res.status(404).json({ error: 'Ese equipo no está en tu inventario.' });
        res.status(200).json({ mensaje: 'Equipo quitado del inventario.' });
    } catch (error) {
        if (error.code === '22P02') return res.status(400).json({ error: 'ID inválido.' });
        next(error);
    }
};

module.exports = { obtenerInventario, agregarAlInventario, sincronizarInventario, actualizarNotas, quitarDelInventario };
