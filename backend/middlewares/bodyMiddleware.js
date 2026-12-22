// =========================================================================
// MIXXMATCH BACKEND - CUERPO DE LA PETICIÓN
// asegurarCuerpo: Express 5 deja req.body en undefined cuando la petición no trae un JSON. Con un
// objeto vacío, cada controlador responde el 400 de siempre por los datos que faltan, no un 500.
// =========================================================================

/**
 * Garantiza que req.body exista. Debe ejecutarse después de express.json().
 */
const asegurarCuerpo = (req, res, next) => {
    req.body ??= {};
    next();
};

module.exports = { asegurarCuerpo };
