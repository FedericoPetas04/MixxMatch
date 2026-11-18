// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE PERFILES DE EQ OFICIALES
// Se monta en /headphones/:headphoneId/dsp-profiles. Lectura pública; escritura solo admin; clonar con sesión.
// =========================================================================

const express = require('express');
const router = express.Router({mergeParams: true});
const dspProfilesController = require('../controllers/dspProfilesControllers');

//Middlewares de validación
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { verificarRol } = require('../middlewares/adminMiddleware');

//Rutas para DSP Profiles
router.get('/', dspProfilesController.obtenerPerfilesDSP);
router.get('/:id', dspProfilesController.obtenerPerfilPorId);

router.post('/', requerirAutenticacion, verificarRol('admin'), dspProfilesController.crearPerfilOficial);
router.put('/:id', requerirAutenticacion, verificarRol('admin'), dspProfilesController.actualizarPerfilOficial);
router.delete('/:id', requerirAutenticacion, verificarRol('admin'), dspProfilesController.eliminarPerfilOficial);

router.post('/:id/clone', requerirAutenticacion, dspProfilesController.clonarPerfilOficial);

//Exportar el router para ser usado en index.js
module.exports = router;