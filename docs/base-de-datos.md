# Base de datos

PostgreSQL 16, base **"Asesor Hi-Fi 2"**. El esquema completo está en [`database/schema.sql`](../database/schema.sql). Los IDs son UUID (`uuid_generate_v4()`, extensión `uuid-ossp`), salvo `fuentes_datos` (texto) y `recuperaciones_password` (entero).

```mermaid
erDiagram
  usuarios ||--o{ usuario_setups : tiene
  usuarios ||--o{ usuario_custom_configs : tiene
  usuarios ||--o{ usuario_inventario : tiene
  usuarios ||--o{ recuperaciones_password : pide
  usuarios ||--o{ headphones : "equipos propios"
  usuarios ||--o{ sources : "equipos propios"
  headphones ||--o{ usuario_inventario : en
  sources ||--o{ usuario_inventario : en
  headphones ||--o{ usuario_setups : usa
  sources ||--o{ usuario_setups : "DAC y amplificador"
  headphones ||--o{ usuario_custom_configs : para
  dsp_profiles ||--o{ usuario_custom_configs : "clonado de"
  headphones ||--o{ dsp_profiles : tiene
  headphones ||--o{ fr_measurements : tiene
  target_curves ||--o{ dsp_profiles : apunta
  fuentes_datos ||--o{ headphones : origen
  fuentes_datos ||--o{ sources : origen
  fuentes_datos ||--o{ fr_measurements : origen
```

## Tablas

| Tabla | Contenido |
|---|---|
| `usuarios` | Cuenta: `username`, `email`, `password_hash` (bcrypt), `role` (user/admin), `token_version` (versión de sesión), `musical_preferences` (JSON) y `environment` |
| `usuario_setups` | Cadenas con nombre: auricular + fuente (DAC) + amplificador opcional (`amp_id`) y `ambiente`. Varias por usuario, una sola activa. La fuente (`source_id`) puede quedar vacía solo si el auricular tiene DAC integrado (lo controla el backend); sin fuente no hay amplificador (`chk_setups_amp_con_fuente`) |
| `usuario_inventario` | Equipos de cada usuario: un auricular **o** una fuente por fila, con notas. Sin repetidos |
| `usuario_custom_configs` | Perfiles de EQ propios (`peq_settings`), con `parent_profile_id` si se clonaron de uno oficial. Nombre único por usuario; uno activo por usuario y auricular |
| `headphones` | Auriculares. `propietario_id` NULL = catálogo; con valor = equipo propio y privado. Marca, modelo, impedancia, sensibilidad (dB/mW y dB/V con su basis), forma, diseño, transductor, firma sonora y su origen, `dac_integrado` (trae su propio DAC y amplificador: USB o inalámbrico), `technical_specs` (JSON) y procedencia |
| `sources` | Fuentes (DAC, amplificador, DAP, dongle…). `propietario_id` como en `headphones`. Tipo, formato, potencia por carga (`power_output_mw`) con su basis, impedancia de salida, tensión máxima, ruido, SNR/SINAD y formatos PCM/DSD |
| `fr_measurements` | Curvas de respuesta en frecuencia remuestreadas (`data: { freq[], db[] }`), reviewer, rig y `is_preferred` (una por auricular) |
| `target_curves` | Curvas objetivo con `applies_to` (forma) y rig |
| `dsp_profiles` | Perfiles de EQ oficiales (`peq_parameters`), autor, preamp, target y `external_id` de OPRA |
| `fuentes_datos` | The Phone Path, OPRA y AutoEq, con licencia y texto de atribución |
| `recuperaciones_password` | Pedidos de recuperación de contraseña: `token_hash` (SHA-256), `expira_en`, `usado_en` |

## Tipos (enums)

| Tipo | Valores |
|---|---|
| `forma_auricular` | over_ear, on_ear, in_ear, earbud |
| `diseno_acustico` | abierto, semi_abierto, cerrado |
| `transductor_tipos` | dinamico, planar_magnetico, balanced_armature, electrostatico, hibrido, otro |
| `componente_tipos` | DAC, amplificador, DAP, interfaz_audio, DAC/Amp, receptor_bluetooth |
| `forma` (fuentes) | desktop, portable, dongle |
| `firmas_sonoras_tipos` | analitico, calido, V, neutro, brillante, oscuro |
| `ambiente_tipos` | home_office, office, travel, studio, outdoor |

## Restricciones importantes

- **Únicos:** `usuarios (email)`, `usuarios (username)`, `target_curves (name)`, `fr_measurements (headphone_id, source_path)`, `dsp_profiles (headphone_id, external_id)`, `recuperaciones_password (token_hash)`.
- **Marca + modelo:** única dentro del catálogo (`uq_*_catalogo`, donde `propietario_id IS NULL`) y, por separado, dentro de los equipos propios de cada usuario (`uq_*_propio`).
- **Índices únicos parciales:** un setup activo por usuario, un perfil activo por usuario y auricular, una medición preferida por auricular.
- **Borrado en cascada:** borrar un usuario borra sus setups, perfiles, inventario, equipos propios y pedidos de recuperación; borrar un auricular borra sus mediciones y perfiles oficiales. Si se borra el amplificador de un setup, el setup queda sin amplificador.
- **CHECK:** impedancia > 0; sensibilidad 60–140 dB/mW (60–160 dB/V); DSD en 64/128/256/512/1024; el amplificador de un setup no puede ser su mismo DAC; JSON con la forma esperada.
- **Índices** en todas las claves foráneas.
- **Sin valores monetarios:** no hay precios, monedas ni presupuestos.

## Migraciones

Están en `database/migrations/` y se aplican en orden **con el usuario `postgres`** (el usuario de la app no puede cambiar el esquema):

```bash
psql -h <host> -p <puerto> -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/<archivo>.sql
```

| Migración | Qué hace |
|---|---|
| `001_indices_y_restricciones.sql` | Índices sobre claves foráneas, índices únicos parciales (un setup activo, un perfil activo por auricular), unicidad de marca + modelo y `CHECK` del rol |
| `002_catalogo_datos_abiertos.sql` | Prepara el catálogo para datos abiertos: `fuentes_datos`, `fr_measurements`, columnas de procedencia, sensibilidad en dos unidades, potencia por carga y tipos nuevos |
| `003_revocacion_sesiones.sql` | `usuarios.token_version` para poder cerrar sesiones antes de que venza el token |
| `004_sin_precios_inventario_indices.sql` | Quita precios y presupuesto, crea `usuario_inventario` e indexa las claves foráneas |
| `005_setups_equipos_propios_amplificador.sql` | `propietario_id` (equipos propios), unicidad separada para catálogo y usuarios, `amp_id` y `ambiente` en los setups |
| `006_sin_gama_ni_conectores.sql` | Quita la gama (`tier`) y las columnas de conectores y puertos |
| `007_recuperar_password.sql` | Crea `recuperaciones_password` |
| `008_dac_integrado.sql` | `headphones.dac_integrado` y la fuente opcional en `usuario_setups` (con el `CHECK` de que sin fuente no hay amplificador) |

Cada migración corre en una transacción. Después de aplicar una, se regenera el esquema:

```bash
pg_dump -h <host> -p <puerto> -U postgres --schema-only --no-owner --no-privileges "Asesor Hi-Fi 2" > database/schema.sql
```

pg_dump 16.10 o posterior agrega líneas `\restrict` / `\unrestrict` con una clave al azar; se borran del archivo para que no cambie en cada volcado.

## Usuario de la app (`mixxmatch_app`)

El backend no entra como `postgres` (superusuario), sino con un rol propio:

| Puede | No puede |
|---|---|
| `SELECT`, `INSERT`, `UPDATE`, `DELETE` en las tablas | `TRUNCATE`, crear o borrar tablas, crear esquemas |
| Conectarse a "Asesor Hi-Fi 2" (hasta 20 conexiones) | Crear bases o roles |
| Usar `uuid_generate_v4()` | Ver datos de otras bases |

Las tablas que crea `postgres` en migraciones nuevas le dan permisos automáticamente (permisos por defecto).

### `database/crear_usuario_app.sh`

```bash
bash database/crear_usuario_app.sh
```

1. Lee la conexión de `backend/.env` y pide la contraseña del administrador de la base si hace falta.
2. Genera una contraseña aleatoria de 40 caracteres, que no se muestra ni pasa por la línea de comandos.
3. Crea o actualiza el rol y le da los permisos, todo en una transacción.
4. Actualiza `DB_USER` y `DB_PASSWORD` en `backend/.env` y prueba la conexión; si falla, restaura el archivo.

También sirve para **rotar la contraseña**.

| Tarea | Usuario |
|---|---|
| Backend e importador de datos | `mixxmatch_app` |
| Migraciones y `pg_dump` | `postgres` |
