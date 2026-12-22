-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 008: AURICULARES CON DAC INTEGRADO
-- Aplicar con el usuario postgres (el usuario de la app no puede cambiar el esquema):
--   psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/008_dac_integrado.sql
--
-- Algunos auriculares traen su propio DAC y amplificador (los que van por USB o los inalámbricos):
-- suenan conectados directo a la PC o al teléfono, sin una fuente aparte.
--   - headphones.dac_integrado marca esos auriculares (false para todos los que ya existen).
--   - usuario_setups.source_id pasa a ser opcional: un setup con uno de esos auriculares se puede
--     guardar sin fuente. Sin fuente no puede haber amplificador. El backend exige la fuente para
--     los auriculares que no tienen DAC propio.
-- No borra ni cambia datos existentes. Todo en una transacción.
-- =========================================================================

BEGIN;

ALTER TABLE headphones ADD COLUMN IF NOT EXISTS dac_integrado boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN headphones.dac_integrado IS
    'Trae su propio DAC y amplificador (por USB o inalámbrico): suena conectado directo a la PC o al teléfono, sin fuente aparte.';

ALTER TABLE usuario_setups ALTER COLUMN source_id DROP NOT NULL;

ALTER TABLE usuario_setups DROP CONSTRAINT IF EXISTS chk_setups_amp_con_fuente;
ALTER TABLE usuario_setups ADD CONSTRAINT chk_setups_amp_con_fuente CHECK (source_id IS NOT NULL OR amp_id IS NULL);

COMMENT ON COLUMN usuario_setups.source_id IS
    'Fuente (DAC, DAC/Amp, DAP…). Vacía solo si el auricular tiene DAC integrado.';

COMMIT;
