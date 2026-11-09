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
                (SELECT count(*)::int FROM headphones) AS auriculares,
                (SELECT count(*)::int FROM sources) AS fuentes,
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

module.exports = router;
