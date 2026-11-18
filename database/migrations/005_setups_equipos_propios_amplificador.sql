-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 005: VARIOS SETUPS, EQUIPOS PROPIOS Y AMPLIFICADOR SEPARADO
-- Aplicar con el usuario postgres (el usuario de la app no puede cambiar el esquema):
--   psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/005_setups_equipos_propios_amplificador.sql
--
-- 1. Equipos propios: headphones y sources suman propietario_id. Un equipo con dueño es privado
--    (solo lo ve ese usuario) y se borra con su cuenta. Los del catálogo tienen propietario_id NULL.
--    La unicidad marca + modelo pasa a valer por separado para el catálogo y para cada usuario,
--    así un equipo propio no choca con uno del catálogo (ni con el del importador si se suma después).
-- 2. Setups: amplificador opcional (amp_id) entre el DAC y el auricular, y el ambiente del setup
--    (Casa, Oficina, Viaje…), con el mismo enum que usuarios.environment.
-- No borra datos. Todo en una transacción: si algo falla, no cambia nada.
-- =========================================================================

BEGIN;

-- -------------------------------------------------------------------------
-- 1. Equipos propios
-- -------------------------------------------------------------------------
ALTER TABLE headphones ADD COLUMN IF NOT EXISTS propietario_id uuid REFERENCES usuarios(id) ON DELETE CASCADE;
ALTER TABLE sources    ADD COLUMN IF NOT EXISTS propietario_id uuid REFERENCES usuarios(id) ON DELETE CASCADE;

ALTER TABLE headphones DROP CONSTRAINT IF EXISTS uq_headphones_brand_model;
ALTER TABLE sources    DROP CONSTRAINT IF EXISTS uq_sources_brand_model;

-- Catálogo: marca + modelo únicos (el importador hace ON CONFLICT sobre este índice)
CREATE UNIQUE INDEX IF NOT EXISTS uq_headphones_catalogo ON headphones (brand, model) WHERE propietario_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sources_catalogo    ON sources (brand, model)    WHERE propietario_id IS NULL;
-- Equipos propios: únicos por usuario (sirve también como índice de la clave foránea)
CREATE UNIQUE INDEX IF NOT EXISTS uq_headphones_propio ON headphones (propietario_id, brand, model) WHERE propietario_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sources_propio    ON sources (propietario_id, brand, model)    WHERE propietario_id IS NOT NULL;

-- -------------------------------------------------------------------------
-- 2. Setups con amplificador y ambiente
-- -------------------------------------------------------------------------
ALTER TABLE usuario_setups ADD COLUMN IF NOT EXISTS amp_id uuid REFERENCES sources(id) ON DELETE SET NULL;
ALTER TABLE usuario_setups ADD COLUMN IF NOT EXISTS ambiente ambiente_tipos;
CREATE INDEX IF NOT EXISTS idx_setups_amp ON usuario_setups (amp_id);

-- El amplificador no puede ser la misma fuente que el DAC
ALTER TABLE usuario_setups DROP CONSTRAINT IF EXISTS chk_setups_amp_distinto;
ALTER TABLE usuario_setups ADD CONSTRAINT chk_setups_amp_distinto CHECK (amp_id IS NULL OR amp_id <> source_id);

COMMIT;
