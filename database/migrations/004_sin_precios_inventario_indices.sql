-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 004: SIN PRECIOS, INVENTARIO EN LA BASE E ÍNDICES
-- Aplicar con el usuario postgres (el usuario de la app no puede cambiar el esquema):
--   psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/004_sin_precios_inventario_indices.sql
--
-- 1. Quita todo valor monetario: la tabla precios, el enum moneda_tipos y usuarios.budget_limit.
--    Se pierden los 280 precios de lista de las fuentes (están en el respaldo
--    backups/2026-11-09_pre-mejoras/ y se pueden volver a importar desde The Phone Path).
-- 2. Crea usuario_inventario: el inventario deja de vivir en el navegador.
-- 3. Agrega índices a las claves foráneas que no tenían.
-- Todo en una transacción: si algo falla, no cambia nada.
-- =========================================================================

BEGIN;

-- -------------------------------------------------------------------------
-- 1. Sin precios ni presupuesto
-- -------------------------------------------------------------------------
DROP TABLE IF EXISTS precios;
DROP TYPE IF EXISTS moneda_tipos;
ALTER TABLE usuarios DROP COLUMN IF EXISTS budget_limit;

-- -------------------------------------------------------------------------
-- 2. Inventario del usuario
-- Cada fila es un auricular o una fuente (nunca los dos). Borrar el usuario borra su
-- inventario; un equipo del catálogo que alguien tiene en el inventario no se puede borrar
-- (el importador lo conserva como "en uso").
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuario_inventario (
    id uuid DEFAULT public.uuid_generate_v4() PRIMARY KEY,
    usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    headphone_id uuid REFERENCES headphones(id),
    source_id uuid REFERENCES sources(id),
    notas varchar(500),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_inventario_un_equipo CHECK ((headphone_id IS NULL) <> (source_id IS NULL)),
    CONSTRAINT uq_inventario_auricular UNIQUE (usuario_id, headphone_id),
    CONSTRAINT uq_inventario_fuente UNIQUE (usuario_id, source_id)
);

COMMENT ON TABLE usuario_inventario IS 'Equipos que tiene cada usuario. Antes vivía en el localStorage del navegador.';

-- -------------------------------------------------------------------------
-- 3. Índices sobre claves foráneas (PostgreSQL no los crea solo)
-- -------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_inventario_headphone ON usuario_inventario (headphone_id);
CREATE INDEX IF NOT EXISTS idx_inventario_source ON usuario_inventario (source_id);
CREATE INDEX IF NOT EXISTS idx_setups_headphone ON usuario_setups (headphone_id);
CREATE INDEX IF NOT EXISTS idx_setups_source ON usuario_setups (source_id);
CREATE INDEX IF NOT EXISTS idx_custom_configs_headphone ON usuario_custom_configs (headphone_id);
CREATE INDEX IF NOT EXISTS idx_custom_configs_source ON usuario_custom_configs (source_id);
CREATE INDEX IF NOT EXISTS idx_custom_configs_parent ON usuario_custom_configs (parent_profile_id);
CREATE INDEX IF NOT EXISTS idx_dsp_profiles_target ON dsp_profiles (target_id);
CREATE INDEX IF NOT EXISTS idx_dsp_profiles_fuente ON dsp_profiles (fuente_datos_id);
CREATE INDEX IF NOT EXISTS idx_fr_measurements_fuente ON fr_measurements (fuente_datos_id);
CREATE INDEX IF NOT EXISTS idx_headphones_fuente ON headphones (fuente_datos_id);
CREATE INDEX IF NOT EXISTS idx_sources_fuente ON sources (fuente_datos_id);
CREATE INDEX IF NOT EXISTS idx_target_curves_fuente ON target_curves (fuente_datos_id);

-- Por si la tabla se creó antes de que existieran los permisos por defecto
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mixxmatch_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON usuario_inventario TO mixxmatch_app;
    END IF;
END $$;

COMMIT;
