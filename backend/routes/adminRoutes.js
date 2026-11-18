// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE ADMINISTRACIÓN (/admin)
// Solo administradores: resumen con conteos del panel y equipos propios cargados por varios usuarios.
// =========================================================================

const express = require('express');
const router = express.Router();
const db = require('../db');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Todo lo de /admin exige sesión y rol de administrador
router.use(requerirAutenticacion, verificarRol('admin'));

// Conteos generales para el panel de administración (sin datos personales)
router.get('/resumen', async (req, res, next) => {
    try {
        const { rows: [r] } = await db.query(`
            SELECT
                (SELECT count(*)::int FROM usuarios) AS usuarios,
                (SELECT count(*)::int FROM usuarios WHERE role = 'admin') AS administradores,
                (SELECT count(*)::int FROM headphones WHERE propietario_id IS NULL) AS auriculares,
                (SELECT count(*)::int FROM sources WHERE propietario_id IS NULL) AS fuentes,
                (SELECT count(*)::int FROM headphones WHERE propietario_id IS NOT NULL)
                  + (SELECT count(*)::int FROM sources WHERE propietario_id IS NOT NULL) AS equipos_propios,
                (SELECT count(*)::int FROM fr_measurements) AS mediciones,
                (SELECT count(*)::int FROM target_curves) AS curvas_objetivo,
                (SELECT count(*)::int FROM dsp_profiles WHERE is_official) AS perfiles_oficiales,
                (SELECT count(*)::int FROM usuario_custom_configs) AS perfiles_de_usuarios,
                (SELECT count(*)::int FROM usuario_setups) AS setups,
                (SELECT count(*)::int FROM usuario_inventario) AS equipos_en_inventarios,
                (SELECT max(fecha_importacion) FROM fuentes_datos) AS ultima_importacion
        `);
        res.status(200).json(r);
    } catch (error) {
        next(error);
    }
});

// Equipos propios que cargaron dos o más usuarios: candidatos a sumarse al catálogo.
// Solo marca, modelo y cuántos usuarios (sin decir quiénes)
router.get('/equipos-propios-repetidos', async (req, res, next) => {
    try {
        const { rows } = await db.query(`
            SELECT tipo, min(brand) AS marca, min(model) AS modelo, count(DISTINCT propietario_id)::int AS usuarios
            FROM (
                SELECT 'headphone' AS tipo, brand, model, propietario_id FROM headphones WHERE propietario_id IS NOT NULL
                UNION ALL
                SELECT 'source', brand, model, propietario_id FROM sources WHERE propietario_id IS NOT NULL
            ) e
            GROUP BY tipo, lower(brand), lower(model)
            HAVING count(DISTINCT propietario_id) >= 2
            ORDER BY usuarios DESC, marca, modelo
            LIMIT 50
        `);
        res.status(200).json(rows);
    } catch (error) {
        next(error);
    }
});

module.exports = router;
