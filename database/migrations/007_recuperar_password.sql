-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 007: RECUPERAR LA CONTRASEÑA POR EMAIL
-- Aplicar con el usuario postgres (el usuario de la app no puede cambiar el esquema):
--   psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/007_recuperar_password.sql
--
-- Cada pedido de "Olvidé mi contraseña" guarda el hash SHA-256 del token que va en el link
-- del email (nunca el token en sí), cuándo vence (30 minutos) y cuándo se usó. Un token sirve
-- una sola vez; al pedir otro, los anteriores del mismo usuario dejan de valer.
-- No borra ni cambia datos existentes. Todo en una transacción.
-- =========================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS recuperaciones_password (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    token_hash char(64) NOT NULL UNIQUE,
    expira_en timestamptz NOT NULL,
    usado_en timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recuperaciones_usuario ON recuperaciones_password (usuario_id);

COMMENT ON TABLE recuperaciones_password IS
    'Pedidos de recuperación de contraseña: hash del token del email, vencimiento y uso (un solo uso).';

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mixxmatch_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON recuperaciones_password TO mixxmatch_app;
    END IF;
END $$;

COMMIT;
