-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 006: SIN GAMA NI CONECTORES
-- Aplicar con el usuario postgres (el usuario de la app no puede cambiar el esquema):
--   psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/006_sin_gama_ni_conectores.sql
--
-- 1. Quita la gama (tier): venía de los rangos de precio de The Phone Path y MixxMatch ya no usa
--    valores monetarios (migración 004). Se pierde la gama de las 280 fuentes (está en el respaldo
--    backups/2026-11-09_pre-sin-tier/ y en el dataset de The Phone Path).
-- 2. Quita conectores y puertos: headphones.connector_types, sources.output_ports y sources.input_ports.
--    Estaban vacíos (0 filas con datos).
-- Todo en una transacción: si algo falla, no cambia nada.
-- =========================================================================

BEGIN;

ALTER TABLE headphones DROP COLUMN IF EXISTS tier;
ALTER TABLE sources    DROP COLUMN IF EXISTS tier;
DROP TYPE IF EXISTS tier_hardware;

ALTER TABLE headphones DROP COLUMN IF EXISTS connector_types;
ALTER TABLE sources    DROP COLUMN IF EXISTS output_ports;
ALTER TABLE sources    DROP COLUMN IF EXISTS input_ports;

COMMIT;
