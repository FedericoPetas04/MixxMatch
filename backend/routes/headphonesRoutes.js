// =========================================================================
// MIXXMATCH BACKEND - RUTAS DEL CATÁLOGO DE AURICULARES (/headphones)
// Lectura pública (la ficha de un equipo propio solo la ve su dueño); escritura solo admin.
// =========================================================================

const express = require('express');
const router = express.Router();
const headphonesController = require('../controllers/headphonesControllers');

//Middlewares de validación
const { requerirAutenticacion, autenticacionOpcional } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

// Rutas para la colección general
router.get('/', headphonesController.obtenerAuriculares);
router.post('/',requerirAutenticacion, verificarRol('admin'), headphonesController.crearAuricular);

// Rutas para un recurso específico
router.put('/:id', requerirAutenticacion, verificarRol('admin'), headphonesController.actualizarAuricular);
router.delete('/:id', requerirAutenticacion, verificarRol('admin'), headphonesController.eliminarAuricular);
// Ficha pública; un equipo propio solo lo ve su dueño (por eso lee el token si viene)
router.get('/:id', autenticacionOpcional, headphonesController.obtenerAuricularPorId);

// Mediciones de respuesta en frecuencia (públicas, de solo lectura)
router.get('/:id/fr-measurements', headphonesController.obtenerMedicionesFR);

module.exports = router;
