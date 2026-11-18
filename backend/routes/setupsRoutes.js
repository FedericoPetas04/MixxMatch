// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE SETUPS
// Se monta en /usuarios/:usuarioId/setups (con autenticación y control de propiedad en index.js).
// =========================================================================

const express = require('express');
const router = express.Router({ mergeParams: true });
const setupsController = require('../controllers/setupsControllers');

// La autenticación y la verificación de propiedad se aplican en index.js al montar este router

// Rutas raíz de la sub-colección: /usuarios/:usuarioId/setups
router.get('/', setupsController.obtenerSetupUsuario);
router.post('/', setupsController.crearSetupUsuario);

// Rutas para un recurso específico de la sub-colección: /usuarios/:usuarioId/setups/:id
router.get('/:id', setupsController.obtenerSetupPorId);
router.put('/:id', setupsController.actualizarSetupUsuario);
router.delete('/:id', setupsController.eliminarSetupUsuario);

module.exports = router;
