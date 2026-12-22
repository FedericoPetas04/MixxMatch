# API

Base por defecto: `http://localhost:3000`. Todas las respuestas son JSON y los errores tienen la forma `{ "error": "mensaje" }`.

**Permisos:** 🌐 público · 🔑 con sesión · 👤 solo el dueño del recurso (o un admin) · 🛡️ solo admin.

Todos los endpoints se pueden probar desde el panel de administración → **Explorador de API**.

## Estado

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| GET | `/health` | 🌐 | `{ estado, base, hora }`: 200 si la API y la base responden, 503 si la base no |

## Usuarios (`/usuarios`)

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| POST | `/usuarios/register` | 🌐 (5 por hora) | `{ username, email, password }` → `{ usuario, token }` |
| POST | `/usuarios/login` | 🌐 (10 cada 15 min) | `{ email, password }` → `{ usuario, token }` |
| POST | `/usuarios/forgot-password` | 🌐 (5 cada 15 min) | `{ email }`. Si la cuenta existe, manda el link de recuperación por email. **Responde lo mismo exista o no** |
| POST | `/usuarios/reset-password` | 🌐 (10 cada 15 min) | `{ token, password }`. Token de un solo uso, válido 30 minutos. Cambia la contraseña y cierra todas las sesiones. 400 si venció, ya se usó o no existe |
| POST | `/usuarios/logout` | 🔑 | Cierra todas las sesiones del usuario |
| POST | `/usuarios/change-password` | 🔑 (5 cada 15 min) | `{ oldPassword, newPassword }` → token nuevo; cierra las demás sesiones |
| GET | `/usuarios/profile/:id` | 👤 | Usuario, email, rol, preferencias, ambiente y fecha de alta |
| PUT | `/usuarios/update-preferences/:id` | 👤 | `{ musical_preferences?, environment? }` (se puede mandar una sola) |
| GET | `/usuarios/setup/:id` | 👤 | Setup activo con auricular y fuente |
| DELETE | `/usuarios/delete-account/:id` | 👤 | Borra la cuenta y, en cascada, todo lo suyo |

## Inventario (`/usuarios/:usuarioId/inventario`) 👤

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/` | Equipos del usuario: `{ id, tipo, item_id, nombre, notas }` |
| POST | `/` | `{ tipo: 'headphone' \| 'source', item_id, notas? }` → 201; repetido → 409; inexistente → 404 |
| POST | `/sincronizar` | `{ headphone_ids: [], source_ids: [] }`: agrega los que falten |
| PUT | `/:id` | `{ notas }`; `notas: null` las borra |
| DELETE | `/:id` o `/?tipo=&item_id=` | Quita un equipo |

## Setups (`/usuarios/:usuarioId/setups`) 👤

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/` | Setups con `headphone` (con `dac_integrado`), `source` (o null), `amp` (o null), `ambiente` y el perfil de EQ activo (`config_activa`) |
| POST | `/` | `{ setup_name, headphone_id, source_id, amp_id?, ambiente?, is_active? }`. `source_id` puede faltar o ser `null` solo si el auricular tiene `dac_integrado`; sin fuente no se acepta `amp_id` (400) |
| GET | `/:id` | Un setup |
| PUT | `/:id` | Actualiza solo los campos enviados; `amp_id: null`, `ambiente: null` o `source_id: null` (con un auricular con DAC integrado) los borran. Se valida la cadena como queda: sin fuente con un auricular que la necesita → 400. Amplificador igual al DAC → 400 |
| DELETE | `/:id` | Borra el setup |

Solo puede haber un setup activo por usuario.

## Equipos propios (`/usuarios/:usuarioId/equipos`) 👤

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/` | `{ headphones: [], sources: [] }` del usuario, con las mismas columnas que el catálogo |
| POST | `/` | `{ tipo: 'headphone' \| 'source', ...campos }` → 201. Repetido (marca + modelo) → 409. Máximo 50 por usuario |
| PUT | `/:tipo/:id` | Edita (recalcula la sensibilidad derivada como en el catálogo) |
| DELETE | `/:tipo/:id` | Lo quita del inventario y lo borra; si lo usa un setup o un perfil → 409 |

Inventario, setups y perfiles solo aceptan equipos del catálogo o propios del usuario.

## Perfiles de EQ del usuario (`/usuarios/:usuarioId/custom-configs`) 👤

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/` | Perfiles propios |
| POST | `/` | `{ headphone_id, config_name, peq_settings, source_id?, parent_profile_id?, is_active? }`. Nombre único por usuario |
| GET | `/:id` | Un perfil |
| PUT | `/:id` | `{ config_name?, peq_settings?, is_active?, source_id? }` |
| DELETE | `/:id` | Borra el perfil |

Solo un perfil activo por usuario y auricular.

## Catálogo

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| GET | `/headphones` | 🌐 | Lista del catálogo (filtros: `form_factor`, `acoustic_design`, `driver_type`, `signature`, `con_medicion`). Incluye `dac_integrado`, `desvio_firma`, `tiene_medicion` y `perfiles_oficiales` |
| GET | `/headphones/:id` | 🌐 | Ficha con procedencia y resumen de mediciones. Un equipo propio solo lo ven su dueño y los admins |
| GET | `/headphones/:id/fr-measurements` | 🌐 | Mediciones de respuesta en frecuencia (la preferida primero; `?preferida=true` solo esa) |
| POST / PUT / DELETE | `/headphones[/:id]` | 🛡️ | Alta, edición (recalcula la sensibilidad derivada) y baja. Acepta `dac_integrado` (booleano) |
| GET | `/sources` | 🌐 | Lista de fuentes (filtros: `type`, `form_factor`) |
| GET | `/sources/:id` | 🌐 | Ficha con procedencia |
| POST / PUT / DELETE | `/sources[/:id]` | 🛡️ | Alta, edición y baja |
| GET | `/target-curves` | 🌐 | Curvas objetivo (sin los puntos) |
| GET | `/target-curves/:id` | 🌐 | Curva objetivo con sus puntos (`curve_data`) |
| POST | `/target-curves` | 🛡️ | Nueva curva objetivo |
| GET | `/fuentes-datos` | 🌐 | Fuentes de datos con licencia y texto de atribución |

Los listados públicos excluyen los equipos propios de los usuarios.

## Perfiles de EQ oficiales (`/headphones/:headphoneId/dsp-profiles`)

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| GET | `/` | 🌐 | Perfiles del auricular (orden: oratory1990 → AutoEQ → Rtings), con autor, preamp, bandas y atribución |
| GET | `/:id` | 🌐 | Un perfil |
| POST / PUT / DELETE | `/[:id]` | 🛡️ | Gestión de perfiles oficiales |
| POST | `/:id/clone` | 🔑 | Lo copia como perfil propio del usuario |

## Administración (`/admin`) 🛡️

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/admin/resumen` | Conteos de usuarios, catálogo, mediciones, perfiles, setups, inventarios y equipos propios, y la última importación |
| GET | `/admin/equipos-propios-repetidos` | Equipos propios que cargaron 2 o más usuarios: tipo, marca, modelo y cantidad (sin datos personales) |

## Formatos

**Banda de EQ** (`peq_settings`, `peq_parameters`):
```json
{ "band": 1, "type": "Peak", "frequency": 1000, "gain": -3.5, "q_factor": 1.41 }
```
`type`: `Peak`, `LowShelf` o `HighShelf`. Frecuencia 20–20.000 Hz, ganancia ±24 dB, 0 < Q ≤ 20, de 1 a 20 bandas.

**Curva** (`fr_measurements.data`, `target_curves.curve_data`):
```json
{ "freq": [20, 20.6, …, 20000], "db": [-1.2, -1.1, …, -8.4] }
```

**Potencia de una fuente** (`power_output_mw`): mW por carga en ohmios, con claves `bal_*` para la salida balanceada.
```json
{ "32": 1000, "300": 120, "bal_32": 2000 }
```

## Códigos de respuesta

| Código | Cuándo |
|---|---|
| 400 | Entrada inválida, petición sin los datos necesarios, JSON mal formado o valor fuera de rango |
| 401 | Sin token, token vencido o sesión cerrada |
| 403 | Recurso de otro usuario o falta el rol de admin |
| 404 | No existe |
| 409 | Duplicado o recurso en uso |
| 413 | Cuerpo de más de 100 KB |
| 429 | Demasiados intentos (límites por IP) |
| 503 | `/health`: la base no responde |

Si un controlador no maneja un error de PostgreSQL, el manejador global lo traduce: `22001`, `22P02`, `23502` y `23514` → 400; `23503` y `23505` → 409; cualquier otro → 500 sin detalles internos.
