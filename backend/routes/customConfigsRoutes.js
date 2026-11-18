// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE PERFILES DE EQ DEL USUARIO
// Se monta en /usuarios/:usuarioId/custom-configs (con autenticación y control de propiedad en index.js).
// =========================================================================

const express = require('express');
const router = express.Router({ mergeParams: true });
const customConfigsController = require('../controllers/customConfigsControllers');

// La autenticación y la verificación de propiedad se aplican en index.js al montar este router

// Rutas raíz de la sub-colección: /usuarios/:usuarioId/custom-configs
router.get('/', customConfigsController.obtenerConfiguracionesUsuario);
router.post('/', customConfigsController.crearConfiguracionUsuario);

// Rutas para un recurso específico: /usuarios/:usuarioId/custom-configs/:id
router.get('/:id', customConfigsController.obtenerConfiguracionPorId);
router.put('/:id', customConfigsController.actualizarConfiguracionUsuario);
router.delete('/:id', customConfigsController.eliminarConfiguracionUsuario);

module.exports = router;
