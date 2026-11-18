-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 003: REVOCACIÓN DE SESIONES
-- Aplicar con: psql -h <host> -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/003_revocacion_sesiones.sql
--
-- Cada token JWT lleva la versión de sesión del usuario (claim "tv"). El backend la compara
-- con esta columna en cada request: al cerrar sesión o cambiar la contraseña se incrementa y
-- todos los tokens emitidos antes dejan de valer, aunque no hayan expirado.
--
-- No borra datos. Los tokens emitidos antes de esta migración no tienen "tv", así que todos
-- los usuarios tienen que volver a iniciar sesión una vez.
-- =========================================================================

BEGIN;

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN usuarios.token_version IS
    'Versión de sesión. Se incrementa al cerrar sesión o cambiar la contraseña; invalida los JWT anteriores.';

COMMIT;
