const express = require('express');
const router = express.Router({ mergeParams: true });
const inventarioController = require('../controllers/inventarioControllers');

// Montado en /usuarios/:usuarioId/inventario, con requerirAutenticacion y soloPropietario (index.js)
router.get('/', inventarioController.obtenerInventario);
router.post('/', inventarioController.agregarAlInventario);
router.post('/sincronizar', inventarioController.sincronizarInventario);
router.delete('/', inventarioController.quitarDelInventario);
router.put('/:id', inventarioController.actualizarNotas);
router.delete('/:id', inventarioController.quitarDelInventario);

module.exports = router;
