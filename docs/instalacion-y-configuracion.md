# Instalación y configuración

## Requisitos

- Node.js 20
- PostgreSQL 16 con la extensión `uuid-ossp`
- Git
- Para la app de escritorio en Windows: [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) si se quiere aplicar el EQ a todo el sistema

## 1. Base de datos

```bash
# Crear la base y cargar el esquema completo
createdb -h <host> -p <puerto> -U postgres "Asesor Hi-Fi 2"
psql -h <host> -p <puerto> -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql

# Rol propio de la app (sin privilegios de administrador); actualiza backend/.env
bash database/crear_usuario_app.sh
```

Si la base ya existía, alcanza con aplicar las migraciones que falten, en orden y con `postgres`. Ver [Base de datos](base-de-datos.md#migraciones).

## 2. Backend

```bash
cd backend
cp .env.example .env        # completar las variables (ver abajo)
npm install
npm run datos:descargar     # baja los datasets abiertos (la primera vez)
npm run datos:importar      # carga o actualiza el catálogo
npm run dev                 # API en http://localhost:3000
```

Para dar el rol de administrador a un usuario registrado:

```bash
npm run crear-admin -- usuario@ejemplo.com
```

## 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## 4. App de escritorio (opcional)

```bash
cd escritorio
npm install
npm start
```

Ver [App de escritorio](app-de-escritorio.md).

## Comprobación rápida

- `GET http://localhost:3000/health` responde `{"estado":"ok","base":"ok"}`.
- En el navegador: crear una cuenta en `/auth`, entrar al dashboard y ver el catálogo.

## Variables de entorno

### `backend/.env`

El archivo queda fuera de git. `backend/.env.example` tiene todas las claves sin valores.

| Variable | Uso | Ejemplo |
|---|---|---|
| `PORT` | Puerto de la API | `3000` |
| `JWT_SECRET` | Firma de los tokens. Obligatoria: sin ella el backend no arranca | Texto aleatorio largo: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_URL` | Orígenes permitidos por CORS, separados por coma. El de la app de escritorio (`app://mixxmatch`) está permitido siempre | `http://localhost:5173` |
| `DB_USER` | Usuario de PostgreSQL | `mixxmatch_app` |
| `DB_PASSWORD` | Su contraseña | La genera `crear_usuario_app.sh` |
| `DB_HOST` | Host de PostgreSQL | `127.0.0.1` |
| `DB_NAME` | Base | `Asesor Hi-Fi 2` |
| `DB_PORT` | Puerto de PostgreSQL | `5432` |
| `SMTP_HOST` | Servidor de email para la recuperación de contraseña. Sin él, en desarrollo el link se muestra en la consola del backend | `smtp.gmail.com` |
| `SMTP_PORT` / `SMTP_SECURE` | Puerto y TLS directo | `587` (STARTTLS) o `465` (TLS; `SMTP_SECURE` se deduce del puerto) |
| `SMTP_USER` / `SMTP_PASS` | Cuenta del servidor de email | Con Gmail: la cuenta y una *contraseña de aplicación* |
| `EMAIL_REMITENTE` | Remitente que ve el usuario | Por defecto, `SMTP_USER` |
| `APP_URL` | URL pública del frontend para el link del email | Por defecto, el primer origen `http(s)` de `FRONTEND_URL` |
| `NODE_ENV` | Con `production`, el link de recuperación nunca se muestra en la consola | — |

### `frontend/.env`

| Variable | Uso |
|---|---|
| `VITE_API_URL` | URL de la API (por defecto `http://localhost:3000`). En el build de escritorio queda también en `config-escritorio.json`: la app solo permite conexiones a esa URL |

### Variables de prueba

| Variable | Uso |
|---|---|
| `MIXXMATCH_APO_CONFIG` | Carpeta config de Equalizer APO para la app de escritorio (la usan los tests) |
| `MIXXMATCH_DATOS_APP` | Carpeta de datos de la app de escritorio (ajustes, registros y sesión), para que los tests no usen la real |
| `MIXXMATCH_SALIDA_PRUEBA` | Archivo que simula la salida de audio en la app de escritorio: una línea con el mismo JSON que escribe el ayudante de audio de Windows |
| `MIXXMATCH_LIBS_EXTRA` | Carpeta con librerías del sistema para Chromium y Electron en los tests E2E, si no se pueden instalar |
| `E2E_API_URL`, `E2E_WEB_URL` | URLs de la API y de la web para los tests E2E |

## Scripts

| Dónde | Script | Qué hace |
|---|---|---|
| backend | `npm start` / `npm run dev` | Levanta la API (`dev` reinicia al guardar) |
| backend | `npm test` | Tests de validaciones, importador y recuperación de contraseña |
| backend | `npm run datos:descargar` | Baja los datasets abiertos |
| backend | `npm run datos:importar` | Actualiza el catálogo (upsert, conserva los IDs) |
| backend | `npm run crear-admin -- <email>` | Da el rol de administrador |
| backend | `npm run migrar-passwords` | Pasa a bcrypt las contraseñas heredadas |
| frontend | `npm run dev` | Servidor de desarrollo |
| frontend | `npm test` | Tests de cálculos (Vitest) |
| frontend | `npm run typecheck` | Chequeo de tipos |
| frontend | `npm run build` | Build web en `dist/` |
| frontend | `npm run dev:escritorio` / `build:escritorio` | El frontend en modo escritorio (`dist-escritorio/`) |
| frontend | `npm run e2e` | Tests de punta a punta (web y escritorio) |
| frontend | `npm run e2e:web` / `e2e:escritorio` | Solo la web o solo la app de escritorio |
| escritorio | `npm start` | Abre la app |
| escritorio | `npm run dist:win` | Zip para Windows (compila antes el ayudante de audio) |
| escritorio | `npm run nativo` / `nativo:probar` | Compila el ayudante de audio de Windows / muestra qué salidas detecta |
| escritorio | `npm test` | Tests del EQ del sistema, Equalizer APO, ajustes, preferencias, puente, registro, CSP, salida de audio y bandeja |
