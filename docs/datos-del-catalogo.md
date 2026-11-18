# Datos del catálogo

El catálogo se arma con datos abiertos: specs de fabricante, mediciones independientes y perfiles de EQ de la comunidad. Cada fila guarda de dónde salió (`fuente_datos_id`) y el "basis" de cada número.

## Fuentes y licencias

| Fuente (`fuentes_datos.id`) | Qué aporta | Licencia | Obligación |
|---|---|---|---|
| **The Phone Path** ([temirowski/headphone-amp-database](https://github.com/temirowski/headphone-amp-database)), `thephonepath` | Specs de fabricante de auriculares y fuentes, con el basis de cada número y el documento de origen | CC BY 4.0 | Atribución |
| **OPRA** ([opra-project/OPRA](https://github.com/opra-project/OPRA)), `opra` | Perfiles de EQ paramétrico (AutoEQ, oratory1990, Rtings/AutoEQ) y la forma de cada producto | CC BY-SA 4.0 | Atribución y **compartir igual** si se redistribuye la base derivada |
| **AutoEq** ([jaakkopasanen/AutoEq](https://github.com/jaakkopasanen/AutoEq)), `autoeq` | Mediciones de respuesta en frecuencia (oratory1990, Super Review, Auriculares Argentina, Rtings) y curvas objetivo | MIT para el código; **las mediciones son de cada reviewer** | Atribución; pedir permiso a los reviewers para un uso comercial |

- El catálogo muestra la atribución al pie, con los datos de `GET /fuentes-datos`.
- OPRA pide que los productos comerciales sirvan su propia copia de los datos: el importador los baja una vez y no consulta su espejo.
- No se cargan datos sin licencia o cuyos términos prohíben el uso fuera de su sitio (por ejemplo, el SINAD de Audio Science Review o los datos directos de RTINGS).

## Importador (`backend/scripts/importarDatos/`)

```bash
cd backend
npm run datos:descargar   # baja los datasets a database/datos_fuente/ (fuera de git)
npm run datos:importar    # actualiza el catálogo en una transacción
```

### `descargar.js`
- Baja los CSV de The Phone Path y el archivo de OPRA.
- De AutoEq hace un **clon parcial con git** (unos 25 MB): solo las curvas objetivo y las carpetas de los reviewers.
- Escribe `manifest.json` con el commit de cada fuente.

### `importar.js`
- Todo en **una sola transacción**: si algo falla, la base queda como estaba.
- **No toca los datos de los usuarios:**
  - Auriculares, fuentes, curvas y perfiles oficiales se actualizan con *upsert* (marca + modelo, nombre, auricular + id de OPRA). Los IDs se conservan, así los setups, perfiles e inventarios siguen siendo válidos.
  - Las mediciones de AutoEq se reemplazan completas.
  - Un equipo que desaparece del dataset se borra solo si nadie lo usa; si alguien lo usa, queda y se informa.
  - No pisa las firmas cargadas a mano (`sound_signature_origin = 'manual'`).
  - Nunca toca los equipos propios de los usuarios.
- Omite perfiles incoherentes (target de IEM en auriculares over-ear) y duplicados.
- Escribe `database/datos_fuente/reporte_importacion.json` y corre con el usuario de la app.

### Configuración (`config.js`)
- **Reviewers**, en orden de preferencia: oratory1990, Super Review, Auriculares Argentina y Rtings.
- **Curvas objetivo:** Harman over-ear 2018 e in-ear 2019 (con y sin realce de graves), AutoEq in-ear, oratory1990 over-ear e in-ear, campo difuso ISO 11904-1 y B&K 5128, y Harman en el rig de Rtings.

## Normalización

| Dato | Regla |
|---|---|
| Sensibilidad | Se guarda en dB/mW (la que usa la sinergia) y en dB/V, con el texto original y el basis |
| Forma | `over-ear` → `over_ear`; `iem` → `in_ear`; `electrostatic` → `over_ear` + transductor electrostático + necesita energizador |
| Electrostáticos | Su sensibilidad se publica por 100 V: `sensitivity_db_mw = NULL` y `sensitivity_basis = 'per-100V-electrostatic'` |
| Tipo de fuente | `desktop` → amplificador de escritorio, `combo` → DAC/Amp, `interface` → interfaz de audio, `dongle` → DAC/Amp dongle, `dap` → DAP portátil, `portable` → amplificador portátil, `bt` → receptor Bluetooth |
| Marca y modelo de fuentes | Se separan por la primera palabra, con una lista de marcas compuestas (JDS Labs, Fosi Audio…) y alias |
| Potencia | `power_output_mw = { "32": mW, "300": mW, … }`, con el basis de cada punto en `power_output_basis` |
| Curvas | Grilla de 240 puntos entre 20 Hz y 20 kHz, normalizadas a 0 dB en 1 kHz |

### Unión de nombres entre datasets
La unión es **estricta, sin coincidencias aproximadas**, porque "HD 600" y "HD 650" son equipos distintos.

1. **Exacta:** la clave normalizada es igual (minúsculas, sin acentos ni signos, `&` → `and`, `+` → `plus`, `Ω` → `ohm`).
2. **Sin variante:** solo si no hubo coincidencia exacta, se quita la aclaración entre paréntesis del lado del catálogo. Nunca del lado de la medición, para no unir variantes con almohadillas distintas.

El método queda guardado en `match_method`.

### Medición preferida
oratory1990 → Super Review → Auriculares Argentina → Rtings (HMS II.3 antes que B&K 5128).

## Firma sonora

Ningún dataset abierto trae la firma sonora, así que se **estima a partir de la medición** y queda marcada con `sound_signature_origin = 'heuristica_fr'`.

1. Se calcula el desvío de la medición respecto del target Harman del mismo tipo de rig en tres zonas: **graves** (60–250 Hz), **presencia** (1–4 kHz) y **agudos** (4–10 kHz), con los medios (500 Hz–1,5 kHz) como referencia.
2. Se resta la mediana de los auriculares de la misma forma, porque casi ninguno llega al realce de Harman.
3. Se aplican estas reglas en orden:

| # | Condición (dB) | Firma |
|---|---|---|
| 1 | graves ≥ +2 y agudos ≥ +1,5 | V |
| 2 | graves ≥ +2 y agudos ≤ −1,5 | cálido |
| 3 | agudos ≥ +2,5 | brillante |
| 4 | graves ≤ −2,5 | analítico |
| 5 | agudos ≤ −2,5 | oscuro |
| 6 | graves ≥ +2,5 | cálido |
| 7 | presencia ≥ +2 | analítico |
| 8 | resto | neutro |

Los desvíos quedan en `technical_specs.firma_heuristica` (la API los expone como `desvio_firma`) y los usa el recomendador. Un administrador puede fijar la firma a mano y el importador la respeta. Los auriculares sin medición no tienen firma.

## Cómo leer los datos

1. **Son specs de fabricante, no mediciones propias.** Si un número no coincide con el documento del fabricante (`source_url`), vale el documento.
2. **Sensibilidad dudosa:** cuando el fabricante no declara la unidad, el valor puede estar corrido 10–15 dB. La interfaz lo marca con ⚠.
3. **Potencia:** cada punto tiene su basis (publicado, extrapolado, interpolado, limitado por tensión o calculado).
4. **SNR y SINAD** no se mezclan: el SNR es del fabricante y el SINAD es una medición independiente.
5. **Rigs:** una medición en HMS II.3 o en B&K 5128 no se compara directamente con un target pensado para GRAS o IEC 711. La app lo avisa.
6. **Electrostáticos:** no se calcula la sinergia, porque necesitan un energizador.
7. **La firma sonora es una estimación**, no una reseña.
8. El catálogo incluye auriculares con cable (over-ear e IEM); no incluye inalámbricos.
