const express = require('express');
const router = express.Router();
const sourcesController = require('../controllers/sourcesControllers');

//Middlewares de validación
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Rutas generales de la colección
router.get('/', sourcesController.obtenerSources);
router.post('/', requerirAutenticacion, verificarRol('admin'), sourcesController.crearSource);

// Rutas para un recurso único de hardware
router.get('/:id', sourcesController.obtenerSourcePorId);
router.put('/:id', requerirAutenticacion, verificarRol('admin'), sourcesController.actualizarSource);
router.delete('/:id', requerirAutenticacion, verificarRol('admin'), sourcesController.eliminarSource);

module.exports = router;