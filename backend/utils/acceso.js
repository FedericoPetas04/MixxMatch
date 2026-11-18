// =========================================================================
// MIXXMATCH BACKEND - ACCESO A EQUIPOS (CATÁLOGO Y PROPIOS)
// Reglas para que nadie use ni vea el equipo propio (privado) de otro usuario: filtros SQL para
// listados y fichas, y la comprobación de que los equipos de un setup, perfil o inventario existen
// y son accesibles para el usuario.
// =========================================================================

const db = require('../db');

// Los equipos del catálogo no tienen dueño (propietario_id NULL). Los equipos propios
// (migración 005) solo los ve y los usa el usuario que los cargó.
const visibleParaUsuario = (alias, parametro) => `(${alias}.propietario_id IS NULL OR ${alias}.propietario_id = ${parametro})`;

/**
 * Comprueba que todos los auriculares y fuentes indicados existan y que el usuario pueda usarlos
 * (del catálogo o propios). Evita que un setup, perfil o inventario apunte al equipo privado de otro.
 * Lanza el error 22P02 de PostgreSQL si algún id no es un UUID (lo manejan los controladores).
 */
async function equiposAccesibles(usuarioId, { headphones = [], sources = [] }, cliente = db) {
    for (const [tabla, ids] of [['headphones', headphones], ['sources', sources]]) {
        const unicos = [...new Set(ids.filter(Boolean))];
        if (unicos.length === 0) continue;
        const { rowCount } = await cliente.query(
            `SELECT 1 FROM ${tabla} e WHERE e.id = ANY($1::uuid[]) AND ${visibleParaUsuario('e', '$2')}`,
            [unicos, usuarioId]
        );
        if (rowCount !== unicos.length) return false;
    }
    return true;
}

// Fichas públicas (GET /headphones/:id, /sources/:id): un equipo propio solo lo ven su dueño y los admins.
// Usa los parámetros $2 (id del usuario o null) y $3 (es admin) que arma parametrosFicha
const FILTRO_FICHA = (alias) => `(${alias}.propietario_id IS NULL OR ${alias}.propietario_id = $2 OR $3::boolean)`;
// Parámetros $2 y $3 de FILTRO_FICHA a partir del usuario autenticado (o anónimo)
const parametrosFicha = (req) => [req.usuario?.id ?? null, req.usuario?.role === 'admin'];

module.exports = { visibleParaUsuario, equiposAccesibles, FILTRO_FICHA, parametrosFicha };
