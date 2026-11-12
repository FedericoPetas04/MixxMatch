# MixxMatch 1.0

Asesor de audio para auriculares: arma tu cadena (fuente → auricular), comprueba si la fuente alimenta bien al auricular, compara mediciones reales contra curvas objetivo y gestiona perfiles de ecualización paramétrica (PEQ).

La documentación completa vive en el vault de Obsidian **MixxMatch** (empezá por *00 Inicio*). En este repositorio están además:

- `REVISION_CODIGO.md`: revisiones de código y estado de las correcciones.
- `MIGRACION_DATOS.md`: carga del catálogo desde datos abiertos y sus licencias.
- `MEJORAS_PROPUESTAS.md`: propuestas de mejora y hoja de ruta.

## Stack

| Parte | Tecnología |
|---|---|
| Backend | Node.js 20, Express 5, node-postgres, JWT, bcrypt |
| Base de datos | PostgreSQL 16, base "Asesor Hi-Fi 2" |
| Frontend | React 18, Vite 6, TypeScript, Tailwind 4, recharts |
| Tests | `node:test` (backend) y Vitest (frontend) |

## Puesta en marcha

### 1. Base de datos
En esta máquina, el PostgreSQL de WSL escucha en el puerto **5433**, porque el 5432 lo usa un PostgreSQL de Windows.

```bash
# Esquema completo (o restaurar un respaldo de backups/)
psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql
# Usuario propio de la app (sin privilegios de administrador)
bash database/crear_usuario_app.sh
```

Las migraciones nuevas se aplican en orden y con `postgres`:
```bash
psql -h 127.0.0.1 -p 5433 -U postgres -d "Asesor Hi-Fi 2" -f database/migrations/<archivo>.sql
```

### 2. Backend
```bash
cd backend
cp .env.example .env        # completar: JWT_SECRET, DB_*, FRONTEND_URL
npm install
npm run datos:descargar     # baja los datasets abiertos (solo la primera vez)
npm run datos:importar      # actualiza el catálogo sin tocar datos de usuarios
npm run dev                 # API en http://localhost:3000
```
Para dar el rol de administrador: `npm run crear-admin -- usuario@email.com`.

### 3. Frontend
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## Scripts

| Dónde | Script | Qué hace |
|---|---|---|
| backend | `npm test` | Tests de validaciones, conversiones e importador |
| backend | `npm run datos:importar` | Importa el catálogo (upsert, conserva los IDs) |
| frontend | `npm test` | Tests de sinergia (con amplificador), PEQ, AutoEQ, exportación, curvas y plataforma |
| frontend | `npm run typecheck` | Chequeo de tipos |
| frontend | `npm run build` | Build web en `dist/` |
| frontend | `npm run dev:escritorio` / `build:escritorio` | El mismo frontend en modo "escritorio" (ver abajo) |

`GET /health` responde si la API y la base están disponibles.

## Preparado para la app de escritorio
La futura app de escritorio va a reutilizar este frontend. Todo lo necesario está en `frontend/src/plataforma/`:

- `plataforma.ts` detecta si corre como web o escritorio: por el build `--mode escritorio` o porque la app nativa inyectó `window.mixxmatchEscritorio`. También define el contrato del puente nativo (`PuenteEscritorio`).
- `funciones.ts` es el registro de funciones con las plataformas donde está disponible cada una. Para que una función quede **solo en escritorio**, se cambia su lista a `['escritorio']`, y la pestaña o el botón desaparecen de la web.
- `SoloEn.tsx` muestra su contenido solo si la función está disponible y, si no, un aviso con la misma estética.

Hoy todas las funciones siguen disponibles en la web. Cuando exista la app, hay que agregar su origen a `FRONTEND_URL` del backend (CORS).

## Datos y licencias
El catálogo sale de The Phone Path (CC BY 4.0), OPRA (CC BY-SA 4.0) y AutoEq (mediciones de cada reviewer). Antes de publicar MixxMatch como producto, revisá `MIGRACION_DATOS.md` §3.
