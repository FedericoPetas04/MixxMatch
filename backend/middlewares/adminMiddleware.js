// =========================================================================
// MIXXMATCH BACKEND - CONTROL DE ROLES
// verificarRol(...roles): deja pasar solo a los usuarios cuyo rol está en la lista (por ejemplo "admin").
// Se usa después de requerirAutenticacion.
// =========================================================================

/**
 * @param {...string} rolesPermitidos
 */
const verificarRol = (...rolesPermitidos) => {
    return (req, res, next) => {
        if (!req.usuario) {
            return res.status(500).json({ error: 'Error de servidor: Se intentó verificar el rol sin autenticar al usuario primero.' });
        }

        if (!rolesPermitidos.includes(req.usuario.role)) {
            return res.status(403).json({
                error: 'Acceso denegado. No tiene permisos para realizar esta acción.'
            });
        }

        next();
    };
};

module.exports = { verificarRol };
