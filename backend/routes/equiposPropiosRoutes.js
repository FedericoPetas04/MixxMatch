// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE EQUIPOS PROPIOS
// Se monta en /usuarios/:usuarioId/equipos (con autenticación y control de propiedad en index.js).
// =========================================================================

const express = require('express');
const router = express.Router({ mergeParams: true });
const controller = require('../controllers/equiposPropiosControllers');

// La autenticación y la verificación de propiedad se aplican en index.js al montar este router
// /usuarios/:usuarioId/equipos
router.get('/', controller.listarEquiposPropios);
router.post('/', controller.crearEquipoPropio);
// /usuarios/:usuarioId/equipos/:tipo/:id  (tipo: headphone | source)
router.put('/:tipo/:id', controller.actualizarEquipoPropio);
router.delete('/:tipo/:id', controller.eliminarEquipoPropio);

module.exports = router;
