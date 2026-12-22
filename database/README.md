# MixxMatch: base de datos

PostgreSQL 16. La base se llama **"Asesor Hi-Fi 2"** (con espacios: va entre comillas en la terminal).

| Archivo | Para qué |
|---|---|
| `schema.sql` | Esquema completo, para crear la base desde cero |
| `migrations/` | Cambios de esquema en orden, para una base que ya existe |
| `crear_usuario_app.sh` | Crea el usuario `mixxmatch_app`, que solo lee y escribe datos, y lo deja en `backend/.env`. También sirve para cambiarle la contraseña |

Desde la raíz del proyecto, con `backend/.env` ya creado y con los datos de `postgres`:

```bash
createdb -h localhost -U postgres "Asesor Hi-Fi 2"
psql -h localhost -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql
bash database/crear_usuario_app.sh
```

El catálogo no viene en el repositorio: se baja de sus fuentes y se importa con `npm run datos:descargar` y `npm run datos:importar`, desde `backend/`.

Más detalle: [tablas, restricciones y migraciones](../docs/base-de-datos.md) y [datos del catálogo](../docs/datos-del-catalogo.md).
