// =========================================================================
// MIXXMATCH BACKEND - CONTROL DE PROPIEDAD
// soloPropietario(param): el recurso /usuarios/:param/... solo lo puede tocar su dueño o un admin.
// =========================================================================

/**
 * Verifica que el usuario autenticado sea el dueño del recurso.
 * Debe ejecutarse después de requerirAutenticacion.
 * @param {string} param Nombre del parámetro de la URL que contiene el ID del usuario.
 */
const soloPropietario = (param) => {
    return (req, res, next) => {
        if (!req.usuario) {
            return res.status(500).json({ error: 'Error de servidor: Se intentó verificar la propiedad sin autenticar al usuario primero.' });
        }

        if (req.params[param] !== req.usuario.id && req.usuario.role !== 'admin') {
            return res.status(403).json({
                error: 'Acceso denegado. No podés acceder a recursos de otro usuario.'
            });
        }

        next();
    };
};

module.exports = { soloPropietario };
