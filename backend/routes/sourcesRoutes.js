// =========================================================================
// MIXXMATCH BACKEND - RUTAS DEL CATÁLOGO DE FUENTES (/sources)
// Lectura pública (la ficha de un equipo propio solo la ve su dueño); escritura solo admin.
// =========================================================================

const express = require('express');
const router = express.Router();
const sourcesController = require('../controllers/sourcesControllers');

//Middlewares de validación
const { requerirAutenticacion, autenticacionOpcional } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Rutas generales de la colección
router.get('/', sourcesController.obtenerSources);
router.post('/', requerirAutenticacion, verificarRol('admin'), sourcesController.crearSource);

// Rutas para un recurso único de hardware
// Ficha pública; un equipo propio solo lo ve su dueño (por eso lee el token si viene)
router.get('/:id', autenticacionOpcional, sourcesController.obtenerSourcePorId);
router.put('/:id', requerirAutenticacion, verificarRol('admin'), sourcesController.actualizarSource);
router.delete('/:id', requerirAutenticacion, verificarRol('admin'), sourcesController.eliminarSource);

module.exports = router;