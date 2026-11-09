const express = require('express');
const router = express.Router();
const fuentesDatosController = require('../controllers/fuentesDatosControllers');

// Procedencia y licencias de los datos del catálogo (pública: hay que poder mostrar la atribución)
router.get('/', fuentesDatosController.obtenerFuentesDatos);

module.exports = router;
