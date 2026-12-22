--
-- Esquema de "Asesor Hi-Fi 2" (MixxMatch) después de la migración 008_dac_integrado.
-- Generado con: pg_dump --schema-only --no-owner --no-privileges (02/12/2026)
--

--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: ambiente_tipos; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.ambiente_tipos AS ENUM (
    'home_office',
    'office',
    'travel',
    'studio',
    'outdoor'
);


--
-- Name: componente_tipos; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.componente_tipos AS ENUM (
    'DAC',
    'amplificador',
    'DAP',
    'interfaz_audio',
    'DAC/Amp',
    'receptor_bluetooth'
);


--
-- Name: diseno_acustico; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.diseno_acustico AS ENUM (
    'abierto',
    'semi_abierto',
    'cerrado'
);


--
-- Name: firmas_sonoras_tipos; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.firmas_sonoras_tipos AS ENUM (
    'analitico',
    'calido',
    'V',
    'neutro',
    'brillante',
    'oscuro'
);


--
-- Name: forma; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.forma AS ENUM (
    'desktop',
    'portable',
    'dongle'
);


--
-- Name: forma_auricular; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.forma_auricular AS ENUM (
    'over_ear',
    'on_ear',
    'in_ear',
    'earbud'
);


--
-- Name: transductor_tipos; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.transductor_tipos AS ENUM (
    'dinamico',
    'planar_magnetico',
    'balanced_armature',
    'electrostatico',
    'hibrido',
    'otro'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: dsp_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dsp_profiles (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    headphone_id uuid NOT NULL,
    peq_parameters jsonb NOT NULL,
    is_official boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    target_id uuid,
    preamp_db numeric(5,2),
    author character varying(100),
    details text,
    measured_by character varying(60),
    fuente_datos_id character varying(50),
    external_id character varying(250),
    match_method character varying(20),
    CONSTRAINT chk_dsp_peq_array CHECK ((jsonb_typeof(peq_parameters) = 'array'::text))
);


--
-- Name: fr_measurements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fr_measurements (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    headphone_id uuid NOT NULL,
    fuente_datos_id character varying(50) NOT NULL,
    reviewer character varying(60) NOT NULL,
    rig character varying(60),
    source_name character varying(200) NOT NULL,
    source_path text,
    smoothing character varying(20),
    normalized_at_hz integer DEFAULT 1000 NOT NULL,
    points smallint NOT NULL,
    data jsonb NOT NULL,
    is_preferred boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    match_method character varying(20),
    CONSTRAINT chk_fr_data CHECK (((jsonb_typeof((data -> 'freq'::text)) = 'array'::text) AND (jsonb_typeof((data -> 'db'::text)) = 'array'::text)))
);


--
-- Name: fuentes_datos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fuentes_datos (
    id character varying(50) NOT NULL,
    nombre character varying(150) NOT NULL,
    url text NOT NULL,
    licencia character varying(60) NOT NULL,
    atribucion text NOT NULL,
    version_snapshot character varying(100),
    fecha_importacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notas text
);


--
-- Name: headphones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.headphones (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    brand character varying(100) NOT NULL,
    model character varying(100) NOT NULL,
    impedance_ohms numeric(9,2) NOT NULL,
    sensitivity_db_mw numeric(5,2),
    sound_signature public.firmas_sonoras_tipos,
    technical_specs jsonb,
    form_factor public.forma_auricular,
    acoustic_design public.diseno_acustico,
    driver_type public.transductor_tipos,
    needs_energizer boolean DEFAULT false NOT NULL,
    sensitivity_db_v numeric(5,2),
    sensitivity_basis character varying(40),
    impedance_published character varying(100),
    sensitivity_published character varying(150),
    sound_signature_origin character varying(30),
    fuente_datos_id character varying(50),
    source_url text,
    external_ids jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    propietario_id uuid,
    dac_integrado boolean DEFAULT false NOT NULL,
    CONSTRAINT chk_headphones_external_ids CHECK ((jsonb_typeof(external_ids) = 'object'::text)),
    CONSTRAINT chk_headphones_impedancia CHECK ((impedance_ohms > (0)::numeric)),
    CONSTRAINT chk_headphones_sensibilidad CHECK (((sensitivity_db_mw IS NULL) OR ((sensitivity_db_mw >= (60)::numeric) AND (sensitivity_db_mw <= (140)::numeric)))),
    CONSTRAINT chk_headphones_sensibilidad_v CHECK (((sensitivity_db_v IS NULL) OR ((sensitivity_db_v >= (60)::numeric) AND (sensitivity_db_v <= (160)::numeric))))
);


--
-- Name: COLUMN headphones.dac_integrado; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.headphones.dac_integrado IS 'Trae su propio DAC y amplificador (por USB o inalámbrico): suena conectado directo a la PC o al teléfono, sin fuente aparte.';


--
-- Name: recuperaciones_password; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recuperaciones_password (
    id bigint NOT NULL,
    usuario_id uuid NOT NULL,
    token_hash character(64) NOT NULL,
    expira_en timestamp with time zone NOT NULL,
    usado_en timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE recuperaciones_password; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.recuperaciones_password IS 'Pedidos de recuperación de contraseña: hash del token del email, vencimiento y uso (un solo uso).';


--
-- Name: recuperaciones_password_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.recuperaciones_password ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.recuperaciones_password_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sources (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    brand character varying(100) NOT NULL,
    model character varying(100) NOT NULL,
    type public.componente_tipos,
    power_output_mw jsonb,
    output_impedance_ohms numeric(7,3),
    sound_profile public.firmas_sonoras_tipos,
    exclusive_mode boolean DEFAULT true,
    form_factor public.forma,
    power_output_basis jsonb,
    power_rated_output character varying(10),
    power_published text,
    max_output_vrms numeric(7,3),
    output_noise_uv numeric(9,3),
    snr_db numeric(5,1),
    sinad_db numeric(5,1),
    dynamic_range_db numeric(5,1),
    thd_n_percent numeric(9,6),
    pcm_max_khz numeric(6,1),
    pcm_max_bits smallint,
    dsd_max smallint,
    data_confidence character varying(20),
    technical_specs jsonb,
    fuente_datos_id character varying(50),
    source_url text,
    external_ids jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    propietario_id uuid,
    CONSTRAINT chk_sources_dsd CHECK (((dsd_max IS NULL) OR (dsd_max = ANY (ARRAY[64, 128, 256, 512, 1024])))),
    CONSTRAINT chk_sources_external_ids CHECK ((jsonb_typeof(external_ids) = 'object'::text)),
    CONSTRAINT chk_sources_potencia CHECK (((power_output_mw IS NULL) OR (jsonb_typeof(power_output_mw) = 'object'::text))),
    CONSTRAINT chk_sources_rated_output CHECK (((power_rated_output IS NULL) OR ((power_rated_output)::text = ANY ((ARRAY['se'::character varying, 'bal'::character varying])::text[])))),
    CONSTRAINT chk_sources_zout CHECK (((output_impedance_ohms IS NULL) OR (output_impedance_ohms >= (0)::numeric)))
);


--
-- Name: target_curves; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.target_curves (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    applies_to public.forma_auricular,
    rig character varying(60),
    curve_data jsonb,
    fuente_datos_id character varying(50),
    source_file text,
    CONSTRAINT chk_target_curve_data CHECK (((curve_data IS NULL) OR ((jsonb_typeof((curve_data -> 'freq'::text)) = 'array'::text) AND (jsonb_typeof((curve_data -> 'db'::text)) = 'array'::text))))
);


--
-- Name: usuario_custom_configs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_custom_configs (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    usuario_id uuid NOT NULL,
    headphone_id uuid NOT NULL,
    source_id uuid,
    parent_profile_id uuid,
    config_name character varying(100) NOT NULL,
    is_active boolean DEFAULT false,
    peq_settings jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: usuario_inventario; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_inventario (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    usuario_id uuid NOT NULL,
    headphone_id uuid,
    source_id uuid,
    notas character varying(500),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_inventario_un_equipo CHECK (((headphone_id IS NULL) <> (source_id IS NULL)))
);


--
-- Name: TABLE usuario_inventario; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.usuario_inventario IS 'Equipos que tiene cada usuario. Antes vivía en el localStorage del navegador.';


--
-- Name: usuario_setups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_setups (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    usuario_id uuid NOT NULL,
    headphone_id uuid NOT NULL,
    source_id uuid,
    setup_name character varying(100),
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    amp_id uuid,
    ambiente public.ambiente_tipos,
    CONSTRAINT chk_setups_amp_con_fuente CHECK (((source_id IS NOT NULL) OR (amp_id IS NULL))),
    CONSTRAINT chk_setups_amp_distinto CHECK (((amp_id IS NULL) OR (amp_id <> source_id)))
);


--
-- Name: COLUMN usuario_setups.source_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.usuario_setups.source_id IS 'Fuente (DAC, DAC/Amp, DAP…). Vacía solo si el auricular tiene DAC integrado.';


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    username character varying(50) NOT NULL,
    password_hash text NOT NULL,
    email character varying(100) NOT NULL,
    musical_preferences jsonb,
    environment public.ambiente_tipos,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    role character varying(20) DEFAULT 'user'::character varying NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    CONSTRAINT chk_usuarios_role CHECK (((role)::text = ANY ((ARRAY['user'::character varying, 'admin'::character varying])::text[])))
);


--
-- Name: COLUMN usuarios.token_version; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.usuarios.token_version IS 'Versión de sesión. Se incrementa al cerrar sesión o cambiar la contraseña; invalida los JWT anteriores.';


--
-- Name: dsp_profiles dsp_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dsp_profiles
    ADD CONSTRAINT dsp_profiles_pkey PRIMARY KEY (id);


--
-- Name: fr_measurements fr_measurements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fr_measurements
    ADD CONSTRAINT fr_measurements_pkey PRIMARY KEY (id);


--
-- Name: fuentes_datos fuentes_datos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fuentes_datos
    ADD CONSTRAINT fuentes_datos_pkey PRIMARY KEY (id);


--
-- Name: headphones headphones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headphones
    ADD CONSTRAINT headphones_pkey PRIMARY KEY (id);


--
-- Name: recuperaciones_password recuperaciones_password_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperaciones_password
    ADD CONSTRAINT recuperaciones_password_pkey PRIMARY KEY (id);


--
-- Name: recuperaciones_password recuperaciones_password_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperaciones_password
    ADD CONSTRAINT recuperaciones_password_token_hash_key UNIQUE (token_hash);


--
-- Name: sources sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_pkey PRIMARY KEY (id);


--
-- Name: target_curves target_curves_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.target_curves
    ADD CONSTRAINT target_curves_name_key UNIQUE (name);


--
-- Name: target_curves target_curves_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.target_curves
    ADD CONSTRAINT target_curves_pkey PRIMARY KEY (id);


--
-- Name: dsp_profiles uq_dsp_profiles_external; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dsp_profiles
    ADD CONSTRAINT uq_dsp_profiles_external UNIQUE (headphone_id, external_id);


--
-- Name: fr_measurements uq_fr_measurement; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fr_measurements
    ADD CONSTRAINT uq_fr_measurement UNIQUE (headphone_id, source_path);


--
-- Name: usuario_inventario uq_inventario_auricular; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT uq_inventario_auricular UNIQUE (usuario_id, headphone_id);


--
-- Name: usuario_inventario uq_inventario_fuente; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT uq_inventario_fuente UNIQUE (usuario_id, source_id);


--
-- Name: usuario_custom_configs usuario_custom_configs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_pkey PRIMARY KEY (id);


--
-- Name: usuario_custom_configs usuario_custom_configs_usuario_id_config_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_usuario_id_config_name_key UNIQUE (usuario_id, config_name);


--
-- Name: usuario_inventario usuario_inventario_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT usuario_inventario_pkey PRIMARY KEY (id);


--
-- Name: usuario_setups usuario_setups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_setups
    ADD CONSTRAINT usuario_setups_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_email_key UNIQUE (email);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_username_key UNIQUE (username);


--
-- Name: idx_custom_configs_headphone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_custom_configs_headphone ON public.usuario_custom_configs USING btree (headphone_id);


--
-- Name: idx_custom_configs_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_custom_configs_parent ON public.usuario_custom_configs USING btree (parent_profile_id);


--
-- Name: idx_custom_configs_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_custom_configs_source ON public.usuario_custom_configs USING btree (source_id);


--
-- Name: idx_custom_configs_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_custom_configs_usuario ON public.usuario_custom_configs USING btree (usuario_id);


--
-- Name: idx_dsp_profiles_fuente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dsp_profiles_fuente ON public.dsp_profiles USING btree (fuente_datos_id);


--
-- Name: idx_dsp_profiles_headphone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dsp_profiles_headphone ON public.dsp_profiles USING btree (headphone_id);


--
-- Name: idx_dsp_profiles_target; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_dsp_profiles_target ON public.dsp_profiles USING btree (target_id);


--
-- Name: idx_fr_measurements_fuente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fr_measurements_fuente ON public.fr_measurements USING btree (fuente_datos_id);


--
-- Name: idx_fr_measurements_headphone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fr_measurements_headphone ON public.fr_measurements USING btree (headphone_id);


--
-- Name: idx_headphones_form_factor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_headphones_form_factor ON public.headphones USING btree (form_factor);


--
-- Name: idx_headphones_fuente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_headphones_fuente ON public.headphones USING btree (fuente_datos_id);


--
-- Name: idx_inventario_headphone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inventario_headphone ON public.usuario_inventario USING btree (headphone_id);


--
-- Name: idx_inventario_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inventario_source ON public.usuario_inventario USING btree (source_id);


--
-- Name: idx_recuperaciones_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_recuperaciones_usuario ON public.recuperaciones_password USING btree (usuario_id);


--
-- Name: idx_setups_amp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_setups_amp ON public.usuario_setups USING btree (amp_id);


--
-- Name: idx_setups_headphone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_setups_headphone ON public.usuario_setups USING btree (headphone_id);


--
-- Name: idx_setups_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_setups_source ON public.usuario_setups USING btree (source_id);


--
-- Name: idx_sources_fuente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sources_fuente ON public.sources USING btree (fuente_datos_id);


--
-- Name: idx_sources_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sources_type ON public.sources USING btree (type);


--
-- Name: idx_target_curves_fuente; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_target_curves_fuente ON public.target_curves USING btree (fuente_datos_id);


--
-- Name: idx_usuario_setups_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_usuario_setups_usuario ON public.usuario_setups USING btree (usuario_id);


--
-- Name: uq_fr_measurement_preferida; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_fr_measurement_preferida ON public.fr_measurements USING btree (headphone_id) WHERE is_preferred;


--
-- Name: uq_headphones_catalogo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_headphones_catalogo ON public.headphones USING btree (brand, model) WHERE (propietario_id IS NULL);


--
-- Name: uq_headphones_propio; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_headphones_propio ON public.headphones USING btree (propietario_id, brand, model) WHERE (propietario_id IS NOT NULL);


--
-- Name: uq_sources_catalogo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sources_catalogo ON public.sources USING btree (brand, model) WHERE (propietario_id IS NULL);


--
-- Name: uq_sources_propio; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sources_propio ON public.sources USING btree (propietario_id, brand, model) WHERE (propietario_id IS NOT NULL);


--
-- Name: uq_un_setup_activo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_un_setup_activo ON public.usuario_setups USING btree (usuario_id) WHERE is_active;


--
-- Name: uq_una_config_activa; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_una_config_activa ON public.usuario_custom_configs USING btree (usuario_id, headphone_id) WHERE is_active;


--
-- Name: dsp_profiles dsp_profiles_fuente_datos_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dsp_profiles
    ADD CONSTRAINT dsp_profiles_fuente_datos_id_fkey FOREIGN KEY (fuente_datos_id) REFERENCES public.fuentes_datos(id) ON DELETE SET NULL;


--
-- Name: dsp_profiles dsp_profiles_headphone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dsp_profiles
    ADD CONSTRAINT dsp_profiles_headphone_id_fkey FOREIGN KEY (headphone_id) REFERENCES public.headphones(id) ON DELETE CASCADE;


--
-- Name: dsp_profiles dsp_profiles_target_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dsp_profiles
    ADD CONSTRAINT dsp_profiles_target_id_fkey FOREIGN KEY (target_id) REFERENCES public.target_curves(id) ON DELETE SET NULL;


--
-- Name: fr_measurements fr_measurements_fuente_datos_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fr_measurements
    ADD CONSTRAINT fr_measurements_fuente_datos_id_fkey FOREIGN KEY (fuente_datos_id) REFERENCES public.fuentes_datos(id);


--
-- Name: fr_measurements fr_measurements_headphone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fr_measurements
    ADD CONSTRAINT fr_measurements_headphone_id_fkey FOREIGN KEY (headphone_id) REFERENCES public.headphones(id) ON DELETE CASCADE;


--
-- Name: headphones headphones_fuente_datos_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headphones
    ADD CONSTRAINT headphones_fuente_datos_id_fkey FOREIGN KEY (fuente_datos_id) REFERENCES public.fuentes_datos(id) ON DELETE SET NULL;


--
-- Name: headphones headphones_propietario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headphones
    ADD CONSTRAINT headphones_propietario_id_fkey FOREIGN KEY (propietario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: recuperaciones_password recuperaciones_password_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperaciones_password
    ADD CONSTRAINT recuperaciones_password_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: sources sources_fuente_datos_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_fuente_datos_id_fkey FOREIGN KEY (fuente_datos_id) REFERENCES public.fuentes_datos(id) ON DELETE SET NULL;


--
-- Name: sources sources_propietario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_propietario_id_fkey FOREIGN KEY (propietario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: target_curves target_curves_fuente_datos_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.target_curves
    ADD CONSTRAINT target_curves_fuente_datos_id_fkey FOREIGN KEY (fuente_datos_id) REFERENCES public.fuentes_datos(id) ON DELETE SET NULL;


--
-- Name: usuario_custom_configs usuario_custom_configs_headphone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_headphone_id_fkey FOREIGN KEY (headphone_id) REFERENCES public.headphones(id);


--
-- Name: usuario_custom_configs usuario_custom_configs_parent_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_parent_profile_id_fkey FOREIGN KEY (parent_profile_id) REFERENCES public.dsp_profiles(id) ON DELETE SET NULL;


--
-- Name: usuario_custom_configs usuario_custom_configs_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id);


--
-- Name: usuario_custom_configs usuario_custom_configs_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_custom_configs
    ADD CONSTRAINT usuario_custom_configs_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: usuario_inventario usuario_inventario_headphone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT usuario_inventario_headphone_id_fkey FOREIGN KEY (headphone_id) REFERENCES public.headphones(id);


--
-- Name: usuario_inventario usuario_inventario_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT usuario_inventario_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id);


--
-- Name: usuario_inventario usuario_inventario_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_inventario
    ADD CONSTRAINT usuario_inventario_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- Name: usuario_setups usuario_setups_amp_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_setups
    ADD CONSTRAINT usuario_setups_amp_id_fkey FOREIGN KEY (amp_id) REFERENCES public.sources(id) ON DELETE SET NULL;


--
-- Name: usuario_setups usuario_setups_headphone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_setups
    ADD CONSTRAINT usuario_setups_headphone_id_fkey FOREIGN KEY (headphone_id) REFERENCES public.headphones(id);


--
-- Name: usuario_setups usuario_setups_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_setups
    ADD CONSTRAINT usuario_setups_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id);


--
-- Name: usuario_setups usuario_setups_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_setups
    ADD CONSTRAINT usuario_setups_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


