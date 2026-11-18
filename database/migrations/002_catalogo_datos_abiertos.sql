-- =========================================================================
-- MIXXMATCH - MIGRACIÓN 002: CATÁLOGO PREPARADO PARA DATOS ABIERTOS
-- Aplicar con: psql -h <host> -U <usuario> -d "Asesor Hi-Fi 2" -f database/migrations/002_catalogo_datos_abiertos.sql
--
-- Prepara el esquema para cargar datasets externos (The Phone Path, AutoEq, OPRA):
--   * registro de procedencia y licencia de cada dato (tabla fuentes_datos),
--   * forma, diseño acústico y transductor de los auriculares por separado,
--   * sensibilidad con su unidad original y su "basis" (de dónde salió el número),
--   * potencia por impedancia con su basis, y columnas para SNR/SINAD/PCM/DSD en las fuentes,
--   * mediciones de respuesta en frecuencia en su propia tabla (varias por auricular),
--   * curvas objetivo con datos reales y perfiles DSP con autor, preamp y origen.
--
-- ATENCIÓN: vacía el catálogo (auriculares, fuentes, perfiles, curvas, precios) y los setups y
-- configuraciones de usuarios, porque apuntan a equipos que dejan de existir. Las cuentas de
-- usuario se conservan. Hacé un respaldo antes de aplicarla.
-- =========================================================================

BEGIN;

-- -------------------------------------------------------------------------
-- 1. Vaciar los registros actuales (los usuarios se conservan)
-- -------------------------------------------------------------------------
TRUNCATE usuario_custom_configs, usuario_setups, precios, dsp_profiles, headphones, sources, target_curves;

-- -------------------------------------------------------------------------
-- 2. Tipos nuevos
-- -------------------------------------------------------------------------
-- Forma física del auricular (antes mezclada con el diseño en diseno_tipos)
CREATE TYPE forma_auricular AS ENUM ('over_ear', 'on_ear', 'in_ear', 'earbud');
-- Diseño acústico de la copa / carcasa
CREATE TYPE diseno_acustico AS ENUM ('abierto', 'semi_abierto', 'cerrado');
-- Tipo de transductor
CREATE TYPE transductor_tipos AS ENUM (
    'dinamico', 'planar_magnetico', 'balanced_armature', 'electrostatico', 'hibrido', 'otro'
);
-- Receptores Bluetooth con salida de auriculares (FiiO BTR, Qudelix, etc.)
ALTER TYPE componente_tipos ADD VALUE IF NOT EXISTS 'receptor_bluetooth';

-- -------------------------------------------------------------------------
-- 3. Procedencia de los datos
-- -------------------------------------------------------------------------
CREATE TABLE fuentes_datos (
    id varchar(50) PRIMARY KEY,                 -- slug estable, ej. 'thephonepath'
    nombre varchar(150) NOT NULL,
    url text NOT NULL,
    licencia varchar(60) NOT NULL,              -- ej. 'CC BY 4.0'
    atribucion text NOT NULL,                   -- texto a mostrar para cumplir la licencia
    version_snapshot varchar(100),              -- commit, fecha o versión del dataset importado
    fecha_importacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notas text
);

-- -------------------------------------------------------------------------
-- 4. Auriculares
-- -------------------------------------------------------------------------
ALTER TABLE headphones
    DROP COLUMN design,
    DROP COLUMN fr_curve_data,                  -- pasa a la tabla fr_measurements
    ADD COLUMN form_factor forma_auricular,
    ADD COLUMN acoustic_design diseno_acustico,
    ADD COLUMN driver_type transductor_tipos,
    ADD COLUMN needs_energizer boolean NOT NULL DEFAULT false,   -- electrostáticos: requieren energizador, no un amp común
    ADD COLUMN sensitivity_db_v numeric(5,2),
    ADD COLUMN sensitivity_basis varchar(40),   -- published-per-mW, converted-from-per-volt, unit-not-stated-by-maker, ...
    ADD COLUMN impedance_published varchar(100),-- impedancia tal como la imprime el fabricante
    ADD COLUMN sensitivity_published varchar(150), -- sensibilidad tal como la imprime el fabricante (valor + unidad + condición)
    ADD COLUMN sound_signature_origin varchar(30), -- 'manual' o 'heuristica_fr' (calculada desde la medición)
    ADD COLUMN fuente_datos_id varchar(50) REFERENCES fuentes_datos(id) ON DELETE SET NULL,
    ADD COLUMN source_url text,                 -- documento del fabricante que respalda los números
    ADD COLUMN external_ids jsonb NOT NULL DEFAULT '{}'::jsonb, -- ids en otras fuentes: {"thephonepath": "...", "opra": "...", "autoeq": [...]}
    ADD COLUMN created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Los electrostáticos llegan a 170 kΩ y algunos fabricantes no publican sensibilidad
ALTER TABLE headphones
    ALTER COLUMN impedance_ohms TYPE numeric(9,2),
    ALTER COLUMN sensitivity_db_mw DROP NOT NULL;

ALTER TABLE headphones
    ADD CONSTRAINT chk_headphones_impedancia CHECK (impedance_ohms > 0),
    ADD CONSTRAINT chk_headphones_sensibilidad CHECK (sensitivity_db_mw IS NULL OR sensitivity_db_mw BETWEEN 60 AND 140),
    ADD CONSTRAINT chk_headphones_sensibilidad_v CHECK (sensitivity_db_v IS NULL OR sensitivity_db_v BETWEEN 60 AND 160),
    ADD CONSTRAINT chk_headphones_external_ids CHECK (jsonb_typeof(external_ids) = 'object');

CREATE INDEX idx_headphones_form_factor ON headphones (form_factor);

-- -------------------------------------------------------------------------
-- 5. Fuentes (DAC / amplificadores / dongles / interfaces)
-- -------------------------------------------------------------------------
ALTER TABLE sources
    ALTER COLUMN output_impedance_ohms TYPE numeric(7,3),
    ADD COLUMN power_output_basis jsonb,        -- {"32": "published", "300": "extrapolated", ...} mismas claves que power_output_mw
    ADD COLUMN power_rated_output varchar(10),  -- 'se' o 'bal': a qué salida corresponden las potencias
    ADD COLUMN power_published text,            -- puntos de potencia tal como los publica el fabricante
    ADD COLUMN max_output_vrms numeric(7,3),
    ADD COLUMN output_noise_uv numeric(9,3),
    ADD COLUMN snr_db numeric(5,1),             -- dato del fabricante (indicar ponderación en technical_specs)
    ADD COLUMN sinad_db numeric(5,1),           -- medición independiente (no mezclar con snr_db)
    ADD COLUMN dynamic_range_db numeric(5,1),
    ADD COLUMN thd_n_percent numeric(9,6),
    ADD COLUMN pcm_max_khz numeric(6,1),
    ADD COLUMN pcm_max_bits smallint,
    ADD COLUMN dsd_max smallint,                -- 64, 128, 256, 512, 1024 (DSD64 = 2,8224 MHz)
    ADD COLUMN data_confidence varchar(20),     -- high / medium / low / legacy (según la fuente)
    ADD COLUMN technical_specs jsonb,
    ADD COLUMN fuente_datos_id varchar(50) REFERENCES fuentes_datos(id) ON DELETE SET NULL,
    ADD COLUMN source_url text,
    ADD COLUMN external_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE sources
    ADD CONSTRAINT chk_sources_potencia CHECK (power_output_mw IS NULL OR jsonb_typeof(power_output_mw) = 'object'),
    ADD CONSTRAINT chk_sources_rated_output CHECK (power_rated_output IS NULL OR power_rated_output IN ('se', 'bal')),
    ADD CONSTRAINT chk_sources_zout CHECK (output_impedance_ohms IS NULL OR output_impedance_ohms >= 0),
    ADD CONSTRAINT chk_sources_dsd CHECK (dsd_max IS NULL OR dsd_max IN (64, 128, 256, 512, 1024)),
    ADD CONSTRAINT chk_sources_external_ids CHECK (jsonb_typeof(external_ids) = 'object');

CREATE INDEX idx_sources_type ON sources (type);

-- -------------------------------------------------------------------------
-- 6. Curvas objetivo con datos
-- -------------------------------------------------------------------------
ALTER TABLE target_curves
    ADD COLUMN applies_to forma_auricular,      -- para qué forma de auricular está pensada
    ADD COLUMN rig varchar(60),                 -- rig de medición con el que es comparable
    ADD COLUMN curve_data jsonb,                -- {"freq": [...], "db": [...]} normalizada a 0 dB en 1 kHz
    ADD COLUMN fuente_datos_id varchar(50) REFERENCES fuentes_datos(id) ON DELETE SET NULL,
    ADD COLUMN source_file text,
    ADD CONSTRAINT chk_target_curve_data CHECK (
        curve_data IS NULL OR (jsonb_typeof(curve_data->'freq') = 'array' AND jsonb_typeof(curve_data->'db') = 'array')
    );

-- -------------------------------------------------------------------------
-- 7. Mediciones de respuesta en frecuencia (varias por auricular)
-- -------------------------------------------------------------------------
CREATE TABLE fr_measurements (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    headphone_id uuid NOT NULL REFERENCES headphones(id) ON DELETE CASCADE,
    fuente_datos_id varchar(50) NOT NULL REFERENCES fuentes_datos(id),
    reviewer varchar(60) NOT NULL,              -- quién midió: oratory1990, Rtings, Super Review, ...
    rig varchar(60),                            -- GRAS 45BC-10, B&K 5128, 711, HMS II.3, ...
    source_name varchar(200) NOT NULL,          -- nombre del modelo en la fuente original
    source_path text,                           -- ruta del archivo en el repositorio de origen
    smoothing varchar(20),
    normalized_at_hz integer NOT NULL DEFAULT 1000,
    points smallint NOT NULL,
    data jsonb NOT NULL,                        -- {"freq": [...], "db": [...]} en grilla log de 1/24 de octava
    is_preferred boolean NOT NULL DEFAULT false,
    match_method varchar(20),                   -- 'exacta' o 'sin_variante' (ver documento de migración)
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_fr_data CHECK (jsonb_typeof(data->'freq') = 'array' AND jsonb_typeof(data->'db') = 'array'),
    -- source_path es único por archivo (un mismo modelo puede tener mediciones en varios rigs del mismo reviewer)
    CONSTRAINT uq_fr_measurement UNIQUE (headphone_id, source_path)
);
CREATE INDEX idx_fr_measurements_headphone ON fr_measurements (headphone_id);
-- Una sola medición preferida por auricular (la que se muestra por defecto)
CREATE UNIQUE INDEX uq_fr_measurement_preferida ON fr_measurements (headphone_id) WHERE is_preferred;

-- -------------------------------------------------------------------------
-- 8. Perfiles DSP oficiales
-- -------------------------------------------------------------------------
ALTER TABLE dsp_profiles
    DROP CONSTRAINT dsp_profiles_target_id_fkey,
    ADD CONSTRAINT dsp_profiles_target_id_fkey FOREIGN KEY (target_id) REFERENCES target_curves(id) ON DELETE SET NULL,
    ADD COLUMN preamp_db numeric(5,2),
    ADD COLUMN author varchar(100),             -- AutoEQ, oratory1990, Rtings/AutoEQ, ...
    ADD COLUMN details text,                    -- ej. 'Measured by crinacle' o 'Harman Target'
    ADD COLUMN measured_by varchar(60),
    ADD COLUMN fuente_datos_id varchar(50) REFERENCES fuentes_datos(id) ON DELETE SET NULL,
    ADD COLUMN external_id varchar(250),
    ADD COLUMN match_method varchar(20),        -- cómo se unió el producto de OPRA con el auricular del catálogo
    ADD CONSTRAINT chk_dsp_peq_array CHECK (jsonb_typeof(peq_parameters) = 'array'),
    -- un mismo perfil OPRA puede asignarse a varias variantes (ej. impedancias) del mismo modelo
    ADD CONSTRAINT uq_dsp_profiles_external UNIQUE (headphone_id, external_id);

-- -------------------------------------------------------------------------
-- 9. Precios: de dónde salió cada precio
-- -------------------------------------------------------------------------
ALTER TABLE precios
    ADD COLUMN fuente_datos_id varchar(50) REFERENCES fuentes_datos(id) ON DELETE SET NULL,
    ADD COLUMN es_msrp boolean NOT NULL DEFAULT false;   -- precio sugerido del fabricante, no de una tienda

CREATE INDEX idx_precios_headphone ON precios (headphone_id);
CREATE INDEX idx_precios_source ON precios (source_id);

-- -------------------------------------------------------------------------
-- 10. El enum viejo de diseño ya no se usa
-- -------------------------------------------------------------------------
DROP TYPE diseno_tipos;

COMMIT;
