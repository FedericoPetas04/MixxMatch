// =========================================================================
// MIXXMATCH BACKEND - RUTAS DE CUENTAS DE USUARIO (/usuarios)
// Registro, login y recuperación de contraseña son públicos y tienen límite de intentos por IP;
// el resto exige sesión y, cuando corresponde, ser el dueño de la cuenta o admin.
// =========================================================================

const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const usuariosController = require('../controllers/usuariosControllers');
const recuperacionController = require('../controllers/recuperacionControllers');

//Middlewares de validación
const { requerirAutenticacion } = require('../middlewares/authMiddleware');
const { soloPropietario } = require('../middlewares/ownershipMiddleware');

//Límites de intentos para frenar ataques de fuerza bruta
const crearLimite = (limit, minutos) => rateLimit({
    windowMs: minutos * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: `Demasiados intentos. Probá de nuevo en ${minutos} minutos.` }
});
const limiteLogin = crearLimite(10, 15);
const limiteRegistro = crearLimite(5, 60);
const limiteCambioPassword = crearLimite(5, 15);
const limitePedirLink = crearLimite(5, 15);
const limiteRestablecer = crearLimite(10, 15);

//Definición de rutas para usuarios
//Rutas públicas
router.post('/register', limiteRegistro, usuariosController.registrarUsuario);
router.post('/login', limiteLogin, usuariosController.iniciarSesion);
router.post('/forgot-password', limitePedirLink, recuperacionController.solicitarRecuperacion);
router.post('/reset-password', limiteRestablecer, recuperacionController.restablecerPassword);

//Rutas protegidas (solo el dueño de la cuenta o un admin)
router.get('/profile/:id', requerirAutenticacion, soloPropietario('id'), usuariosController.obtenerPerfil);
router.post('/logout', requerirAutenticacion, usuariosController.cerrarSesion);
router.post('/change-password', requerirAutenticacion, limiteCambioPassword, usuariosController.cambiarPassword);
router.delete('/delete-account/:id', requerirAutenticacion, soloPropietario('id'), usuariosController.eliminarCuenta);
router.put('/update-preferences/:id', requerirAutenticacion, soloPropietario('id'), usuariosController.actualizarPreferencias);
router.get('/setup/:id', requerirAutenticacion, soloPropietario('id'), usuariosController.obtenerSetupUsuario);

//Exportación del router para ser usado en index.js
module.exports = router;
