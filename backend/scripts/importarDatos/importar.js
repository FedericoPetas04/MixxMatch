// =========================================================================
// MIXXMATCH BACKEND - IMPORTACIÓN DE DATASETS ABIERTOS A "Asesor Hi-Fi 2"
// Uso: npm run datos:importar   (desde backend/, después de npm run datos:descargar)
//
// Actualiza el catálogo sin tocar los datos de los usuarios (upsert por marca + modelo, nombre o id externo):
//   1. fuentes_datos: procedencia y licencia de cada dataset
//   2. target_curves: curvas objetivo de AutoEq con datos
//   3. headphones:    specs de The Phone Path (impedancia, sensibilidad normalizada a dB/mW, basis)
//                     + los auriculares agregados a mano (agregados.js) con la hoja de datos del fabricante
//   4. fr_measurements: mediciones de AutoEq que coinciden exactamente con un auricular del catálogo
//      + firma sonora heurística calculada desde la medición principal
//   5. dsp_profiles:  perfiles PEQ de OPRA de esos auriculares (+ forma on-ear/earbud desde OPRA)
//   6. sources: fuentes de The Phone Path con potencia por impedancia y su basis (MixxMatch no carga precios)
// Los IDs de auriculares, fuentes, curvas y perfiles se conservan, así que los setups y las configuraciones
// de los usuarios siguen siendo válidos. Los equipos que desaparecen del dataset se borran solo si ningún
// usuario los usa (si no, quedan y se informan). Las firmas sonoras cargadas a mano no se pisan.
// Todo corre en una sola transacción: si algo falla, la base queda como estaba.
// Al final escribe database/datos_fuente/reporte_importacion.json con estadísticas y lo que no se pudo unir.
// =========================================================================

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const db = require('../../db');
const { parsearCSV } = require('./lib/csv');
const { clave, claveSinVariante, separarMarcaModelo, dbVaDbMw, parsearPuntosPotencia, numeroONull } = require('./lib/normalizar');
const { leerCsvAutoEq, remuestrear, bandasDesvio, clasificarFirma, F_NORMALIZACION } = require('./lib/curvas');
const { DIR_DATOS, REVIEWERS_AUTOEQ, CURVAS_OBJETIVO, FUENTES_DATOS } = require('./config');
const { AURICULARES_AGREGADOS } = require('./agregados');
const { dbMwaDbV } = require('../../utils/catalogo');

// Lee un archivo de la carpeta de datos descargados
const leer = (...partes) => fs.readFileSync(path.join(DIR_DATOS, ...partes), 'utf8');

const reporte = {
    fecha: new Date().toISOString(),
    auriculares: { total: 0, agregados_a_mano: 0, por_forma: {}, sensibilidad_basis: {}, inconsistencias_sensibilidad: [] },
    mediciones: { total: 0, por_reviewer: {}, auriculares_con_medicion: 0, sin_medicion: [] },
    firmas: { calculadas: 0, distribucion: {} },
    perfiles_dsp: { total: 0, por_autor: {}, bandas_descartadas: 0, auriculares_con_perfil: 0 },
    opra: { productos_unidos: 0, forma_refinada: 0 },
    fuentes: { total: 0, por_tipo: {} },
    obsoletos: { auriculares_borrados: 0, auriculares_conservados_en_uso: [], fuentes_borradas: 0, fuentes_conservadas_en_uso: [], perfiles_borrados: 0, curvas_borradas: 0 },
    curvas_objetivo: 0
};
// Suma 1 a un contador del reporte
const contar = (obj, k) => { obj[k] = (obj[k] || 0) + 1; };

// ---------------------------------------------------------------------------
// Mapeos de The Phone Path al esquema de MixxMatch
// ---------------------------------------------------------------------------
const FORMA_TPP = { 'over-ear': 'over_ear', iem: 'in_ear', electrostatic: 'over_ear' };
const TIPO_FUENTE_TPP = {
    desktop: { type: 'amplificador', form_factor: 'desktop' },
    combo: { type: 'DAC/Amp', form_factor: 'desktop' },
    interface: { type: 'interfaz_audio', form_factor: 'desktop' },
    dongle: { type: 'DAC/Amp', form_factor: 'dongle' },
    dap: { type: 'DAP', form_factor: 'portable' },
    portable: { type: 'amplificador', form_factor: 'portable' },
    bt: { type: 'receptor_bluetooth', form_factor: 'portable' }
};
const FORMA_OPRA = { over_the_ear: 'over_ear', on_ear: 'on_ear', in_ear: 'in_ear', earbuds: 'earbud' };
const TIPO_BANDA_OPRA = { peak_dip: 'Peak', low_shelf: 'LowShelf', high_shelf: 'HighShelf' };

// Curva objetivo contra la que se compara cada medición para estimar la firma sonora
function objetivoParaFirma(reviewer, rig, forma) {
    const inEar = forma === 'in_ear' || forma === 'earbud';
    if (reviewer === 'Rtings') {
        if (rig !== 'HMS II.3') return null; // el 5128 necesita targets propios: no se clasifica
        return inEar ? 'Harman in-ear 2019 (rig Rtings)' : 'Harman over-ear 2018 (rig Rtings)';
    }
    return inEar ? 'Harman in-ear 2019' : 'Harman over-ear 2018';
}

// Target del perfil OPRA cuando el autor lo declara explícitamente
function objetivoDePerfil(eq, forma) {
    const inEar = forma === 'in_ear' || forma === 'earbud';
    const detalle = eq.details || '';
    if (detalle.startsWith('Harman Target')) return inEar ? 'Harman in-ear 2019' : 'Harman over-ear 2018';
    if (detalle.startsWith('oratory1990 Target')) return inEar ? 'oratory1990 in-ear' : 'oratory1990 over-ear';
    return null; // AutoEQ no indica en OPRA qué target usó
}

// ---------------------------------------------------------------------------
// Lectura de las mediciones de AutoEq disponibles en disco
// ---------------------------------------------------------------------------
function listarMedicionesAutoEq() {
    const archivos = [];
    for (const { carpeta, reviewer } of REVIEWERS_AUTOEQ) {
        const base = path.join(DIR_DATOS, 'autoeq', 'measurements', carpeta);
        if (!fs.existsSync(base)) continue;

        // name_index.tsv trae el rig de cada medición (salvo Rtings, que lo separa por carpeta)
        const rigs = new Map();
        const indice = path.join(base, 'name_index.tsv');
        if (fs.existsSync(indice)) {
            for (const fila of parsearCSV(fs.readFileSync(indice, 'utf8'), '\t')) {
                if (fila.name && fila.rig) rigs.set(fila.name, fila.rig.trim());
            }
        }

        const recorrer = (dir, relativo) => {
            for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
                const ruta = path.join(dir, entrada.name);
                const rel = [...relativo, entrada.name];
                if (entrada.isDirectory()) recorrer(ruta, rel);
                else if (entrada.name.endsWith('.csv')) {
                    const nombre = entrada.name.slice(0, -4);
                    const forma = { 'over-ear': 'over_ear', 'in-ear': 'in_ear', earbud: 'earbud' }[rel[0]] || null;
                    const rig = rel.length > 2 ? rel[1] : (rigs.get(nombre) || null);
                    archivos.push({ reviewer, nombre, forma, rig, ruta, source_path: `measurements/${carpeta}/data/${rel.join('/')}` });
                }
            }
        };
        recorrer(path.join(base, 'data'), []);
    }
    return archivos;
}

// Orden de preferencia de una medición: reviewer de AutoEq y, a igualdad, el rig B&K 5128
const prioridad = (m) => {
    const idx = REVIEWERS_AUTOEQ.findIndex(r => r.reviewer === m.reviewer);
    return idx * 10 + (m.rig === 'Bruel & Kjaer 5128' ? 1 : 0);
};

// ---------------------------------------------------------------------------
async function main() {
    const manifest = fs.existsSync(path.join(DIR_DATOS, 'manifest.json')) ? JSON.parse(leer('manifest.json')) : { fuentes: {} };
    const hpCsv = parsearCSV(leer('thephonepath', 'headphones.csv'));
    const srcCsv = parsearCSV(leer('thephonepath', 'sources.csv'));
    const opra = leer('opra', 'database_v1.jsonl').split('\n').filter(Boolean).map(l => JSON.parse(l));
    const medicionesDisponibles = listarMedicionesAutoEq();
    console.log(`📂 Leídos: ${hpCsv.length} auriculares, ${srcCsv.length} fuentes, ${opra.length} entradas OPRA, ${medicionesDisponibles.length} mediciones AutoEq`);

    const client = await db.connect();
    try {
        if (process.argv.includes('--reemplazar')) {
            console.log('ℹ --reemplazar ya no hace falta: la importación actualiza sin borrar los datos de los usuarios.');
        }

        await client.query('BEGIN');

        // 1. Procedencia ---------------------------------------------------------
        for (const [id, f] of Object.entries(FUENTES_DATOS)) {
            const snap = manifest.fuentes[id];
            await client.query(
                `INSERT INTO fuentes_datos (id, nombre, url, licencia, atribucion, version_snapshot, notas)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                 ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, url = EXCLUDED.url, licencia = EXCLUDED.licencia,
                     atribucion = EXCLUDED.atribucion, version_snapshot = EXCLUDED.version_snapshot, notas = EXCLUDED.notas,
                     fecha_importacion = CURRENT_TIMESTAMP`,
                [id, f.nombre, f.url, f.licencia, f.atribucion, snap ? `${snap.sha?.slice(0, 7)} (${snap.fecha?.slice(0, 10)})` : null, f.notas]
            );
        }

        // 2. Curvas objetivo -----------------------------------------------------
        const objetivos = new Map(); // nombre → { id, curva }
        for (const c of CURVAS_OBJETIVO) {
            const ruta = path.join(DIR_DATOS, 'autoeq', 'targets', c.archivo);
            if (!fs.existsSync(ruta)) { console.warn(`  ⚠ Falta la curva ${c.archivo}`); continue; }
            const curva = remuestrear(leerCsvAutoEq(ruta));
            const { rows: [fila] } = await client.query(
                `INSERT INTO target_curves (name, description, applies_to, rig, curve_data, fuente_datos_id, source_file)
                 VALUES ($1, $2, $3, $4, $5, 'autoeq', $6)
                 ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description, applies_to = EXCLUDED.applies_to,
                     rig = EXCLUDED.rig, curve_data = EXCLUDED.curve_data, fuente_datos_id = EXCLUDED.fuente_datos_id,
                     source_file = EXCLUDED.source_file
                 RETURNING id`,
                [c.nombre, c.descripcion, c.applies_to, c.rig, JSON.stringify(curva), `targets/${c.archivo}`]
            );
            objetivos.set(c.nombre, { id: fila.id, curva });
            reporte.curvas_objetivo++;
        }
        // Curvas de AutoEq que ya no están en la configuración (los perfiles que las usaban quedan sin target)
        const curvasBorradas = await client.query(
            `DELETE FROM target_curves WHERE fuente_datos_id = 'autoeq' AND NOT (name = ANY($1))`,
            [[...objetivos.keys()]]
        );
        reporte.obsoletos.curvas_borradas = curvasBorradas.rowCount;

        // Las firmas heurísticas se recalculan desde cero (las cargadas a mano se respetan)
        await client.query(
            `UPDATE headphones SET sound_signature = NULL, sound_signature_origin = NULL WHERE sound_signature_origin = 'heuristica_fr'`
        );

        // 3. Auriculares ---------------------------------------------------------
        const auriculares = new Map(); // clave → { id, forma, ... }
        for (const h of hpCsv) {
            const impedancia = numeroONull(h.impedance_ohm);
            const sensMw = numeroONull(h.sensitivity_db_mw);
            const sensV = numeroONull(h.sensitivity_db_v);
            if (!impedancia) continue;

            // Control de consistencia: dB/mW y dB/V deben cumplir dB/mW = dB/V − 10·log10(1000/Z)
            if (sensMw !== null && sensV !== null && Math.abs(dbVaDbMw(sensV, impedancia) - sensMw) > 0.6) {
                reporte.auriculares.inconsistencias_sensibilidad.push(`${h.brand} ${h.model}`);
            }

            const forma = FORMA_TPP[h.type] || null;
            const electrostatico = h.type === 'electrostatic';
            const publicada = [h.published_value, h.published_unit, h.published_condition].filter(Boolean).join(' ').slice(0, 150) || null;

            // Los electrostáticos publican la sensibilidad por 100 V (no por mW ni por 1 V): no se guarda como
            // dB/mW para no mostrar un número con la unidad equivocada. El texto original queda en sensitivity_published.
            const { rows: [fila] } = await client.query(
                `INSERT INTO headphones (
                    brand, model, impedance_ohms, sensitivity_db_mw, sensitivity_db_v, sensitivity_basis,
                    impedance_published, sensitivity_published, form_factor, driver_type, needs_energizer,
                    technical_specs, fuente_datos_id, source_url, external_ids
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'thephonepath', $13, $14)
                 ON CONFLICT (brand, model) WHERE propietario_id IS NULL DO UPDATE SET
                     impedance_ohms = EXCLUDED.impedance_ohms, sensitivity_db_mw = EXCLUDED.sensitivity_db_mw,
                     sensitivity_db_v = EXCLUDED.sensitivity_db_v, sensitivity_basis = EXCLUDED.sensitivity_basis,
                     impedance_published = EXCLUDED.impedance_published, sensitivity_published = EXCLUDED.sensitivity_published,
                     form_factor = EXCLUDED.form_factor,
                     driver_type = COALESCE(EXCLUDED.driver_type, headphones.driver_type),
                     needs_energizer = EXCLUDED.needs_energizer,
                     technical_specs = (COALESCE(headphones.technical_specs, '{}'::jsonb) - 'firma_heuristica' - 'power_mw_at_100db') || EXCLUDED.technical_specs,
                     fuente_datos_id = EXCLUDED.fuente_datos_id, source_url = EXCLUDED.source_url,
                     external_ids = headphones.external_ids || EXCLUDED.external_ids,
                     updated_at = CURRENT_TIMESTAMP
                 RETURNING id`,
                [
                    h.brand, h.model, impedancia, electrostatico ? null : sensMw, electrostatico ? null : sensV,
                    electrostatico ? 'per-100V-electrostatic' : (h.basis || null),
                    h.published_impedance ? h.published_impedance.slice(0, 100) : null, publicada,
                    forma, electrostatico ? 'electrostatico' : null, electrostatico,
                    JSON.stringify({ power_mw_at_100db: numeroONull(h.power_mw_at_100db) }),
                    h.source_url || null,
                    JSON.stringify({ thephonepath: h.page || null })
                ]
            );
            auriculares.set(clave(`${h.brand} ${h.model}`), { id: fila.id, forma, nombre: `${h.brand} ${h.model}`, mediciones: [], external: { thephonepath: h.page || null } });
            reporte.auriculares.total++;
            contar(reporte.auriculares.por_forma, forma || 'sin_dato');
            contar(reporte.auriculares.sensibilidad_basis, h.basis || 'sin_dato');
        }

        // Auriculares agregados a mano (agregados.js): fuente 'fabricante'. Van después de The Phone
        // Path, así sus datos quedan aunque el dataset sume el mismo modelo más adelante
        for (const h of AURICULARES_AGREGADOS) {
            const sensV = h.sensitivity_db_v ?? (h.sensitivity_db_mw != null ? dbMwaDbV(h.sensitivity_db_mw, h.impedance_ohms) : null);
            const { rows: [fila] } = await client.query(
                `INSERT INTO headphones (
                    brand, model, impedance_ohms, sensitivity_db_mw, sensitivity_db_v, sensitivity_basis,
                    impedance_published, sensitivity_published, form_factor, acoustic_design, driver_type,
                    dac_integrado, technical_specs, fuente_datos_id, source_url
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'fabricante', $14)
                 ON CONFLICT (brand, model) WHERE propietario_id IS NULL DO UPDATE SET
                     impedance_ohms = EXCLUDED.impedance_ohms, sensitivity_db_mw = EXCLUDED.sensitivity_db_mw,
                     sensitivity_db_v = EXCLUDED.sensitivity_db_v, sensitivity_basis = EXCLUDED.sensitivity_basis,
                     impedance_published = EXCLUDED.impedance_published, sensitivity_published = EXCLUDED.sensitivity_published,
                     form_factor = EXCLUDED.form_factor, acoustic_design = EXCLUDED.acoustic_design,
                     driver_type = EXCLUDED.driver_type, dac_integrado = EXCLUDED.dac_integrado,
                     technical_specs = (COALESCE(headphones.technical_specs, '{}'::jsonb) - 'firma_heuristica') || EXCLUDED.technical_specs,
                     fuente_datos_id = EXCLUDED.fuente_datos_id, source_url = EXCLUDED.source_url,
                     updated_at = CURRENT_TIMESTAMP
                 RETURNING id`,
                [
                    h.brand, h.model, h.impedance_ohms, h.sensitivity_db_mw ?? null, sensV, h.sensitivity_basis || null,
                    h.impedance_published || null, h.sensitivity_published || null, h.form_factor || null,
                    h.acoustic_design || null, h.driver_type || null, Boolean(h.dac_integrado),
                    JSON.stringify(h.technical_specs || {}), h.source_url || null
                ]
            );
            auriculares.set(clave(`${h.brand} ${h.model}`), { id: fila.id, forma: h.form_factor || null, nombre: `${h.brand} ${h.model}`, mediciones: [], external: {} });
            reporte.auriculares.total++;
            reporte.auriculares.agregados_a_mano++;
            contar(reporte.auriculares.por_forma, h.form_factor || 'sin_dato');
            contar(reporte.auriculares.sensibilidad_basis, h.sensitivity_basis || 'sin_dato');
        }

        // Auriculares que ya no están en el dataset ni en agregados.js: se borran salvo que algún usuario los use
        const idsAuriculares = [...auriculares.values()].map(hp => hp.id);
        const auricularesObsoletos = await client.query(
            `SELECT h.id, h.brand || ' ' || h.model AS nombre,
                    EXISTS (SELECT 1 FROM usuario_setups s WHERE s.headphone_id = h.id)
                    OR EXISTS (SELECT 1 FROM usuario_custom_configs c WHERE c.headphone_id = h.id)
                    OR EXISTS (SELECT 1 FROM usuario_inventario i WHERE i.headphone_id = h.id) AS en_uso
             FROM headphones h WHERE h.fuente_datos_id IN ('thephonepath', 'fabricante') AND NOT (h.id = ANY($1))`,
            [idsAuriculares]
        );
        for (const o of auricularesObsoletos.rows) {
            if (o.en_uso) reporte.obsoletos.auriculares_conservados_en_uso.push(o.nombre);
            else { await client.query('DELETE FROM headphones WHERE id = $1', [o.id]); reporte.obsoletos.auriculares_borrados++; }
        }

        // Índice para unir nombres de otras fuentes con el catálogo:
        //   1) coincidencia exacta de la clave normalizada,
        //   2) si no hay, la clave del modelo del catálogo sin la aclaración entre paréntesis
        //      ("T1 2nd Gen (600Ω)" toma la medición "T1 (2nd Gen)"). Puede unir varias variantes a la misma medición.
        const porVariante = new Map();
        for (const [k, hp] of auriculares) {
            const kv = claveSinVariante(hp.nombre);
            if (kv === k || auriculares.has(kv)) continue;
            if (!porVariante.has(kv)) porVariante.set(kv, []);
            porVariante.get(kv).push(hp);
        }
        const buscarAuriculares = (nombre) => {
            const k = clave(nombre);
            if (auriculares.has(k)) return { hps: [auriculares.get(k)], metodo: 'exacta' };
            if (porVariante.has(k)) return { hps: porVariante.get(k), metodo: 'sin_variante' };
            return { hps: [], metodo: null };
        };
        // Si un auricular tiene coincidencias exactas, se descartan las que vienen por variante
        const soloMejores = (lista) => (lista.some(x => x.metodo === 'exacta') ? lista.filter(x => x.metodo === 'exacta') : lista);

        // 4. Mediciones FR ------------------------------------------------------
        // Ningún dato de usuario apunta a las mediciones: se reemplazan las de AutoEq completas
        await client.query(`DELETE FROM fr_measurements WHERE fuente_datos_id = 'autoeq'`);
        for (const m of medicionesDisponibles) {
            const { hps, metodo } = buscarAuriculares(m.nombre);
            if (hps.length === 0) continue;
            const curva = remuestrear(leerCsvAutoEq(m.ruta));
            if (!curva) continue;
            for (const hp of hps) hp.mediciones.push({ ...m, curva, metodo });
        }

        for (const hp of auriculares.values()) {
            hp.mediciones = soloMejores(hp.mediciones);
            if (hp.mediciones.length === 0) { reporte.mediciones.sin_medicion.push(hp.nombre); continue; }
            hp.mediciones.sort((a, b) => prioridad(a) - prioridad(b));
            reporte.mediciones.auriculares_con_medicion++;

            for (const [i, m] of hp.mediciones.entries()) {
                await client.query(
                    `INSERT INTO fr_measurements (
                        headphone_id, fuente_datos_id, reviewer, rig, source_name, source_path,
                        smoothing, normalized_at_hz, points, data, is_preferred, match_method
                     ) VALUES ($1, 'autoeq', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
                    [hp.id, m.reviewer, m.rig, m.nombre, m.source_path, 'ninguno', F_NORMALIZACION, m.curva.freq.length, JSON.stringify(m.curva), i === 0, m.metodo]
                );
                reporte.mediciones.total++;
                contar(reporte.mediciones.por_reviewer, m.reviewer);
                contar(reporte.mediciones.por_metodo ??= {}, m.metodo);
            }

            // Desvío respecto del target: primera medición que tenga una curva objetivo comparable
            for (const m of hp.mediciones) {
                const objetivo = objetivos.get(objetivoParaFirma(m.reviewer, m.rig, hp.forma));
                if (!objetivo) continue;
                hp.desvio = { ...bandasDesvio(m.curva, objetivo.curva), medicion: `${m.reviewer} • ${m.nombre}` };
                break;
            }
        }

        // Firma sonora heurística: desvío relativo a la mediana de los auriculares de la misma forma
        const grupoForma = (forma) => (forma === 'in_ear' || forma === 'earbud' ? 'in_ear' : 'over_ear');
        const conDesvio = [...auriculares.values()].filter(hp => hp.desvio);
        const mediana = (valores) => {
            const v = [...valores].sort((a, b) => a - b);
            return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
        };
        const referencia = {};
        for (const grupo of ['in_ear', 'over_ear']) {
            const g = conDesvio.filter(hp => grupoForma(hp.forma) === grupo);
            referencia[grupo] = Object.fromEntries(['graves', 'presencia', 'agudos'].map(k => [k, mediana(g.map(hp => hp.desvio[k]))]));
        }
        reporte.firmas.mediana_desvio_vs_harman = referencia;

        for (const hp of conDesvio) {
            const ref = referencia[grupoForma(hp.forma)];
            const relativo = Object.fromEntries(['graves', 'presencia', 'agudos'].map(k => [k, Math.round((hp.desvio[k] - ref[k]) * 10) / 10]));
            const firma = clasificarFirma(relativo);
            await client.query(
                `UPDATE headphones SET
                    sound_signature = CASE WHEN sound_signature_origin = 'manual' THEN sound_signature ELSE $1::firmas_sonoras_tipos END,
                    sound_signature_origin = CASE WHEN sound_signature_origin = 'manual' THEN 'manual' ELSE 'heuristica_fr' END,
                    technical_specs = COALESCE(technical_specs, '{}'::jsonb) || $2::jsonb
                 WHERE id = $3`,
                [firma, JSON.stringify({ firma_heuristica: { medicion: hp.desvio.medicion, desvio_vs_target_db: { graves: hp.desvio.graves, presencia: hp.desvio.presencia, agudos: hp.desvio.agudos }, relativo_a_mediana_db: relativo } }), hp.id]
            );
            reporte.firmas.calculadas++;
            contar(reporte.firmas.distribucion, firma);
        }

        // 5. OPRA: forma exacta y perfiles PEQ ------------------------------------
        const vendors = new Map(opra.filter(e => e.type === 'vendor').map(e => [e.id, e.data.name]));
        const candidatosOpra = new Map(); // auricular → [{ producto, metodo }]
        for (const e of opra.filter(x => x.type === 'product')) {
            const { hps, metodo } = buscarAuriculares(`${vendors.get(e.data.vendor_id) || ''} ${e.data.name}`);
            for (const hp of hps) {
                if (!candidatosOpra.has(hp)) candidatosOpra.set(hp, []);
                candidatosOpra.get(hp).push({ producto: e, metodo });
            }
        }

        const productos = new Map(); // id OPRA → [{ hp, metodo }]
        for (const [hp, candidatos] of candidatosOpra) {
            const elegidos = soloMejores(candidatos);
            for (const { producto, metodo } of elegidos) {
                if (!productos.has(producto.id)) productos.set(producto.id, []);
                productos.get(producto.id).push({ hp, metodo });
            }
            reporte.opra.productos_unidos++;
            hp.external.opra = elegidos.map(c => c.producto.id);

            // OPRA distingue on-ear y earbuds; The Phone Path los agrupa en over-ear / iem
            const formaOpra = FORMA_OPRA[elegidos[0].producto.data.subtype];
            const refina = (hp.forma === 'over_ear' && formaOpra === 'on_ear') || (hp.forma === 'in_ear' && formaOpra === 'earbud');
            if (refina) { hp.forma = formaOpra; reporte.opra.forma_refinada++; }
            await client.query(
                `UPDATE headphones SET form_factor = $1, external_ids = external_ids || $2::jsonb WHERE id = $3`,
                [hp.forma, JSON.stringify(hp.external), hp.id]
            );
        }

        const conPerfil = new Set();
        const perfilesVistos = [];
        const yaCargados = new Set(); // OPRA repite algunos perfiles idénticos en productos duplicados
        // Rtings/AutoEQ publica también EQs hacia un target de IEM para auriculares over-ear: no tienen sentido
        const incoherente = (eq, forma) => (forma === 'over_ear' || forma === 'on_ear') && /_IEM\b/.test(eq.details || '');
        for (const e of opra.filter(x => x.type === 'eq')) {
            if (e.data.type !== 'parametric_eq') continue;
            for (const { hp, metodo } of productos.get(e.data.product_id) || []) {
                if (incoherente(e.data, hp.forma)) {
                    reporte.perfiles_dsp.incoherentes_omitidos = (reporte.perfiles_dsp.incoherentes_omitidos || 0) + 1;
                    continue;
                }

                const bandas = [];
                for (const b of e.data.parameters?.bands || []) {
                    const tipo = TIPO_BANDA_OPRA[b.type];
                    const valida = tipo && b.frequency >= 20 && b.frequency <= 20000 && b.q > 0 && b.q <= 20 && Math.abs(b.gain_db ?? 0) <= 24;
                    if (!valida || bandas.length >= 20) { reporte.perfiles_dsp.bandas_descartadas++; continue; }
                    bandas.push({ band: bandas.length + 1, type: tipo, frequency: b.frequency, gain: b.gain_db ?? 0, q_factor: b.q });
                }
                if (bandas.length === 0) continue;
                const huella = `${hp.id}|${e.data.author}|${e.data.details}|${e.data.parameters?.gain_db}|${JSON.stringify(bandas)}`;
                if (yaCargados.has(huella)) { reporte.perfiles_dsp.duplicados_omitidos = (reporte.perfiles_dsp.duplicados_omitidos || 0) + 1; continue; }
                yaCargados.add(huella);

                const medidoPor = e.data.details?.startsWith('Measured by ') ? e.data.details.slice(12) : e.data.author;
                const objetivo = objetivos.get(objetivoDePerfil(e.data, hp.forma));
                // Upsert por (auricular, id OPRA): el id del perfil se conserva y los clones de los usuarios no pierden su origen
                const { rows: [perfil] } = await client.query(
                    `INSERT INTO dsp_profiles (
                        headphone_id, target_id, peq_parameters, is_official, preamp_db, author, details,
                        measured_by, fuente_datos_id, external_id, match_method
                     ) VALUES ($1, $2, $3, true, $4, $5, $6, $7, 'opra', $8, $9)
                     ON CONFLICT (headphone_id, external_id) DO UPDATE SET
                         target_id = EXCLUDED.target_id, peq_parameters = EXCLUDED.peq_parameters, is_official = true,
                         preamp_db = EXCLUDED.preamp_db, author = EXCLUDED.author, details = EXCLUDED.details,
                         measured_by = EXCLUDED.measured_by, fuente_datos_id = EXCLUDED.fuente_datos_id,
                         match_method = EXCLUDED.match_method
                     RETURNING id`,
                    [hp.id, objetivo?.id || null, JSON.stringify(bandas), numeroONull(e.data.parameters?.gain_db), e.data.author || null, e.data.details || null, medidoPor, e.id, metodo]
                );
                perfilesVistos.push(perfil.id);
                reporte.perfiles_dsp.total++;
                contar(reporte.perfiles_dsp.por_autor, e.data.author || 'sin_autor');
                conPerfil.add(hp.id);
            }
        }
        reporte.perfiles_dsp.auriculares_con_perfil = conPerfil.size;
        // Perfiles de OPRA que ya no están (los clones de usuarios que salían de ellos quedan con parent_profile_id NULL)
        const perfilesBorrados = await client.query(
            `DELETE FROM dsp_profiles WHERE fuente_datos_id = 'opra' AND NOT (id = ANY($1))`,
            [perfilesVistos]
        );
        reporte.obsoletos.perfiles_borrados = perfilesBorrados.rowCount;

        // 6. Fuentes ------------------------------------------------------------
        // MixxMatch no maneja precios ni valores monetarios (migración 004): price_usd se ignora
        const idsFuentes = [];
        for (const s of srcCsv) {
            const { brand, model } = separarMarcaModelo(s.name);
            const tipo = TIPO_FUENTE_TPP[s.type] || { type: null, form_factor: null };

            // Potencia por impedancia: las 4 cargas normalizadas de The Phone Path + otros puntos publicados (16 Ω, 50 Ω, ...)
            const potencia = {};
            const basis = {};
            for (const ohms of ['32', '150', '300', '600']) {
                const mw = numeroONull(s[`power_mw_${ohms}_ohm`]);
                if (mw !== null && mw > 0) { potencia[ohms] = mw; basis[ohms] = s[`basis_${ohms}_ohm`] || null; }
            }
            for (const [ohms, mw] of Object.entries(parsearPuntosPotencia(s.published_points))) {
                if (!(ohms in potencia)) { potencia[ohms] = mw; basis[ohms] = 'published'; }
            }

            const { rows: [fila] } = await client.query(
                `INSERT INTO sources (
                    brand, model, type, form_factor, power_output_mw, power_output_basis, power_rated_output,
                    power_published, output_impedance_ohms, output_noise_uv, data_confidence,
                    fuente_datos_id, source_url, external_ids
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'thephonepath', $12, $13)
                 ON CONFLICT (brand, model) WHERE propietario_id IS NULL DO UPDATE SET
                     type = EXCLUDED.type, form_factor = EXCLUDED.form_factor,
                     power_output_mw = EXCLUDED.power_output_mw, power_output_basis = EXCLUDED.power_output_basis,
                     power_rated_output = EXCLUDED.power_rated_output, power_published = EXCLUDED.power_published,
                     output_impedance_ohms = EXCLUDED.output_impedance_ohms, output_noise_uv = EXCLUDED.output_noise_uv,
                     data_confidence = EXCLUDED.data_confidence, fuente_datos_id = EXCLUDED.fuente_datos_id,
                     source_url = EXCLUDED.source_url, external_ids = sources.external_ids || EXCLUDED.external_ids,
                     updated_at = CURRENT_TIMESTAMP
                 RETURNING id`,
                [
                    brand, model, tipo.type, tipo.form_factor,
                    Object.keys(potencia).length ? JSON.stringify(potencia) : null,
                    Object.keys(basis).length ? JSON.stringify(basis) : null,
                    ['se', 'bal'].includes(s.rated_output) ? s.rated_output : null,
                    s.published_points || null,
                    numeroONull(s.output_impedance_ohm), numeroONull(s.output_noise_uv), s.confidence || null,
                    s.source_url || null, JSON.stringify({ thephonepath: s.page || null })
                ]
            );
            idsFuentes.push(fila.id);
            reporte.fuentes.total++;
            contar(reporte.fuentes.por_tipo, tipo.type || 'sin_dato');

        }

        // Fuentes que ya no están en el dataset: se borran salvo que algún usuario las use
        const fuentesObsoletas = await client.query(
            `SELECT s.id, s.brand || ' ' || s.model AS nombre,
                    EXISTS (SELECT 1 FROM usuario_setups u WHERE u.source_id = s.id OR u.amp_id = s.id)
                    OR EXISTS (SELECT 1 FROM usuario_custom_configs c WHERE c.source_id = s.id)
                    OR EXISTS (SELECT 1 FROM usuario_inventario i WHERE i.source_id = s.id) AS en_uso
             FROM sources s WHERE s.fuente_datos_id = 'thephonepath' AND NOT (s.id = ANY($1))`,
            [idsFuentes]
        );
        for (const o of fuentesObsoletas.rows) {
            if (o.en_uso) reporte.obsoletos.fuentes_conservadas_en_uso.push(o.nombre);
            else { await client.query('DELETE FROM sources WHERE id = $1', [o.id]); reporte.obsoletos.fuentes_borradas++; }
        }

        await client.query('COMMIT');

        fs.writeFileSync(path.join(DIR_DATOS, 'reporte_importacion.json'), JSON.stringify(reporte, null, 2));
        const { sin_medicion, ...resumenMediciones } = reporte.mediciones;
        console.log('\n✅ Importación completa');
        console.log(JSON.stringify({ ...reporte, mediciones: { ...resumenMediciones, sin_medicion: sin_medicion.length } }, null, 2));
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
        await db.end();
    }
}

main().catch(err => {
    console.error('❌ Error en la importación (no se modificó la base):', err);
    process.exit(1);
});
