// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE CURVAS OBJETIVO (/target-curves)
// Lectura pública; crear curvas es solo para administradores.
// =========================================================================

const express = require('express');
const router = express.Router();
const targetCurvesController = require('../controllers/targetCurvesControllers');

//Middlewares de validación
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Endpoints globales
router.get('/', targetCurvesController.obtenerTargets);
router.post('/', requerirAutenticacion, verificarRol('admin'), targetCurvesController.crearTarget);
router.get('/:id', targetCurvesController.obtenerTargetPorId);
module.exports = router;