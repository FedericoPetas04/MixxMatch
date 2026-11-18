-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 001: ÍNDICES Y RESTRICCIONES
-- Aplicar con: psql -h <host> -U <usuario> -d <base> -f database/migrations/001_indices_y_restricciones.sql
-- Es idempotente en los índices; las restricciones fallan si ya existen o si hay datos que las violan.
-- =========================================================================

BEGIN;

-- Índices sobre claves foráneas usadas en los filtros principales (PostgreSQL no los crea solo)
CREATE INDEX IF NOT EXISTS idx_usuario_setups_usuario ON usuario_setups (usuario_id);
CREATE INDEX IF NOT EXISTS idx_custom_configs_usuario ON usuario_custom_configs (usuario_id);
CREATE INDEX IF NOT EXISTS idx_dsp_profiles_headphone ON dsp_profiles (headphone_id);

-- Un solo setup activo por usuario y un solo perfil activo por usuario y auricular
CREATE UNIQUE INDEX IF NOT EXISTS uq_un_setup_activo ON usuario_setups (usuario_id) WHERE is_active;
CREATE UNIQUE INDEX IF NOT EXISTS uq_una_config_activa ON usuario_custom_configs (usuario_id, headphone_id) WHERE is_active;

-- Los seeds y la API asumen que marca + modelo identifican un equipo
ALTER TABLE headphones ADD CONSTRAINT uq_headphones_brand_model UNIQUE (brand, model);
ALTER TABLE sources ADD CONSTRAINT uq_sources_brand_model UNIQUE (brand, model);

-- Roles válidos
ALTER TABLE usuarios ADD CONSTRAINT chk_usuarios_role CHECK (role IN ('user', 'admin'));

COMMIT;
