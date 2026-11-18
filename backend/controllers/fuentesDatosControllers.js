// =========================================================================
// MIXXMATCH BACKEND - FUENTES DE DATOS (/fuentes-datos)
// Lista las fuentes externas del catálogo con su licencia y el texto de atribución a mostrar.
// =========================================================================

const db = require('../db');

//Listar las fuentes de datos externas con su licencia y el texto de atribución que hay que mostrar
const obtenerFuentesDatos = async (req, res, next) => {
    try {
        console.log('[DB] Listando fuentes de datos y licencias');

        const queryText = `
            SELECT id, nombre, url, licencia, atribucion, version_snapshot, fecha_importacion, notas
            FROM fuentes_datos
            ORDER BY nombre
        `;
        const resultado = await db.query(queryText);

        res.status(200).json({
            total: resultado.rowCount,
            fuentes: resultado.rows
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { obtenerFuentesDatos };
