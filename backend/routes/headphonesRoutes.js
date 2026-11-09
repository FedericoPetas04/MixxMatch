const express = require('express');
const router = express.Router();
const headphonesController = require('../controllers/headphonesControllers');

//Middlewares de validación
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Rutas para la colección general
router.get('/', headphonesController.obtenerAuriculares);
router.post('/',requerirAutenticacion, verificarRol('admin'), headphonesController.crearAuricular);

// Rutas para un recurso específico
router.put('/:id', requerirAutenticacion, verificarRol('admin'), headphonesController.actualizarAuricular);
router.delete('/:id', requerirAutenticacion, verificarRol('admin'), headphonesController.eliminarAuricular);
router.get('/:id', headphonesController.obtenerAuricularPorId);

// Mediciones de respuesta en frecuencia (públicas, de solo lectura)
router.get('/:id/fr-measurements', headphonesController.obtenerMedicionesFR);

module.exports = router;
