# Instalación y configuración

## Requisitos

- Node.js 20 o posterior (el CI usa la 24)
- PostgreSQL 16 con la extensión `uuid-ossp`, y sus programas `psql` y `createdb`
- Git, bash y `openssl`. En Windows, la forma probada es WSL con Ubuntu
- Para la app de escritorio en Windows: [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) si se quiere aplicar el EQ a todo el sistema

Los comandos se corren desde la raíz del proyecto.

## 1. Configuración

```bash
cp backend/.env.example backend/.env
```

En `backend/.env` hay que completar `JWT_SECRET` y `DB_PASSWORD` (la contraseña de `postgres`), y revisar `DB_HOST` y `DB_PORT`. El resto ya tiene valores que sirven para desarrollo. Ver [Variables de entorno](#variables-de-entorno).

## 2. Base de datos

```bash
# Crear la base y cargar el esquema completo
createdb -h <host> -p <puerto> -U postgres "Asesor Hi-Fi 2"
psql -h <host> -p <puerto> -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql

# Rol propio de la app (sin privilegios de administrador): entra con los datos de backend/.env
# y los reemplaza por los del rol nuevo
bash database/crear_usuario_app.sh
```

Si la base ya existía, alcanza con aplicar las migraciones que falten, en orden y con `postgres`. Ver [Base de datos](base-de-datos.md#migraciones).

## 3. Backend

```bash
cd backend
npm install
npm run datos:descargar     # baja los datasets abiertos (la primera vez)
npm run datos:importar      # carga o actualiza el catálogo
npm run dev                 # API en http://localhost:3000
```

Para dar el rol de administrador a un usuario registrado:

```bash
npm run crear-admin -- usuario@ejemplo.com
```

## 4. Frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## 5. App de escritorio (opcional)

Usa el frontend del paso anterior y la misma API:

```bash
cd escritorio
npm install
npm start                   # la primera vez baja Electron
```

Ver [App de escritorio](app-de-escritorio.md).

## Comprobación rápida

- `GET http://localhost:3000/health` responde `{"estado":"ok","base":"ok"}`.
- En el navegador: crear una cuenta en `/auth`, entrar al dashboard y ver el catálogo.

## Email de recuperación de contraseña

"¿Olvidaste tu contraseña?" manda por email un link que vence a los 30 minutos y sirve una sola vez. El backend lo envía por SMTP con la configuración `SMTP_*` de `backend/.env`.

- **Sin `SMTP_HOST`, en desarrollo:** el email no sale; el link aparece en la consola del backend para poder probar el flujo.
- **Sin `SMTP_HOST`, en producción** (`NODE_ENV=production`): el link no se muestra nunca, así que nadie puede recuperar su cuenta. El backend lo avisa al arrancar.
- **Con Gmail pero sin `SMTP_USER` o `SMTP_PASS` todavía:** igual que sin `SMTP_HOST`.
- **Direcciones de dominios reservados para pruebas** (`.test`, `.example`, `.invalid`, `localhost`, `example.com/.net/.org`), como las de los usuarios de los tests de punta a punta: nunca se les manda nada, así los tests no envían emails reales ni generan rebotes. En desarrollo, el link de esas cuentas va a la consola.

### Opción A: Gmail con una contraseña de aplicación

Es lo más rápido. Sirve para desarrollo y para pocos usuarios.

1. En la cuenta de Google, activar **Seguridad › Verificación en 2 pasos**.
2. Entrar a **Contraseñas de aplicaciones** (myaccount.google.com/apppasswords), crear una con el nombre "MixxMatch" y copiar las 16 letras que muestra.
3. En `backend/.env`:
   ```ini
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=tu-cuenta@gmail.com
   SMTP_PASS=abcd efgh ijkl mnop
   ```
   - `SMTP_PASS` es la contraseña de aplicación. Puede ir con los espacios que muestra Google o sin ellos.
   - El remitente queda como "MixxMatch <tu-cuenta@gmail.com>" sin configurar nada más.
4. Probar con `npm run email:probar` (ver abajo).

Lo que hay que saber:
- Gmail siempre envía desde la cuenta con la que se conecta. Si `EMAIL_REMITENTE` tiene otra dirección, la reemplaza, salvo que esa dirección esté agregada en Gmail como "Enviar como". El backend lo avisa.
- Las contraseñas de aplicación no están disponibles en cuentas sin verificación en 2 pasos, ni en algunas de trabajo o de estudio. Si la opción no aparece, es por eso.
- Si se cambia la contraseña de la cuenta de Google, la de aplicación deja de valer: hay que crear otra.
- Tiene un límite de envíos por día.
- Al salir de una cuenta personal, algunos emails pueden terminar en spam.

### Opción B: un servicio de envío de emails con dominio propio

Es lo recomendado para producción. Por ejemplo: Brevo, Resend, Amazon SES o Postmark.

1. Crear la cuenta en el servicio y **verificar el dominio**: el servicio da unos registros (SPF, DKIM y DMARC) que se agregan en el DNS del dominio. Con eso los proveedores de email confían en los mensajes y no los mandan a spam.
2. Crear las **credenciales SMTP** del servicio. No son la contraseña de la cuenta web del servicio.
3. En `backend/.env`:
   ```ini
   SMTP_HOST=el-servidor-smtp-del-servicio
   SMTP_PORT=587
   SMTP_USER=usuario-smtp-del-servicio
   SMTP_PASS=clave-smtp-del-servicio
   EMAIL_REMITENTE=MixxMatch <no-responder@tu-dominio.com>
   ```
   El remitente tiene que ser una dirección del dominio verificado.
4. Probar con `npm run email:probar`.

### Probar la configuración

```bash
cd backend
npm run email:probar -- tu@email.com
```

Muestra el servidor, el usuario, el remitente y a dónde llevan los links (nunca la contraseña), con los avisos de lo que falta o parece mal. Después manda un email de prueba. Si falla, explica por qué:

| Mensaje | Qué revisar |
|---|---|
| Rechazó el usuario o la contraseña | `SMTP_USER` y `SMTP_PASS`. Con Gmail, la contraseña de aplicación, no la de la cuenta |
| No se encontró el servidor | `SMTP_HOST` mal escrito |
| Rechazó la conexión | `SMTP_PORT`: 465 o 587, según el servicio |
| Falló el cifrado | Con 465 va `SMTP_SECURE=true` (o vacío); con 587, `false` (o vacío) |
| No respondió a tiempo | El puerto, y que la red o el hosting dejen salir conexiones SMTP (algunos bloquean el 25, el 465 o el 587) |
| No aceptó el remitente o el destinatario | `EMAIL_REMITENTE` tiene que ser una dirección autorizada en el servicio |

Al arrancar, el backend hace la misma revisión. Si hay SMTP, prueba la conexión y el usuario sin enviar nada: muestra `[EMAIL] Conexión con … verificada` o el motivo del problema. Nunca frena el arranque.

### En producción

- `APP_URL` con la dirección pública de la web, con `https`: los links del email llevan ahí. Si queda en `localhost` o sin `https`, el backend lo avisa al arrancar.
- `NODE_ENV=production`.
- `SMTP_PASS` va solo en `backend/.env` (fuera de git) o en los secretos del hosting.

Ver también [Puesta en producción](produccion.md).

## Variables de entorno

### `backend/.env`

El archivo queda fuera de git. `backend/.env.example` tiene todas las claves, sin los secretos.

| Variable | Uso | Ejemplo |
|---|---|---|
| `PORT` | Puerto de la API | `3000` |
| `JWT_SECRET` | Firma de los tokens. Obligatoria: sin ella el backend no arranca | Texto aleatorio largo: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_URL` | Orígenes permitidos por CORS, separados por coma. El de la app de escritorio (`app://mixxmatch`) está permitido siempre | `http://localhost:5173` |
| `DB_USER` | Usuario de PostgreSQL. Para instalar, `postgres`; `crear_usuario_app.sh` lo cambia por el de la app | `mixxmatch_app` |
| `DB_PASSWORD` | Su contraseña | La genera `crear_usuario_app.sh` |
| `DB_HOST` | Host de PostgreSQL | `127.0.0.1` |
| `DB_NAME` | Base | `Asesor Hi-Fi 2` |
| `DB_PORT` | Puerto de PostgreSQL | `5432` |
| `SMTP_HOST` | Servidor de email para la recuperación de contraseña (ver [Email de recuperación de contraseña](#email-de-recuperación-de-contraseña)). Sin él, en desarrollo el link se muestra en la consola del backend | `smtp.gmail.com` |
| `SMTP_PORT` / `SMTP_SECURE` | Puerto y TLS directo | `587` (STARTTLS) o `465` (TLS; `SMTP_SECURE` se deduce del puerto) |
| `SMTP_USER` / `SMTP_PASS` | Cuenta del servidor de email | Con Gmail: la cuenta y una *contraseña de aplicación* (con o sin espacios) |
| `EMAIL_REMITENTE` | Remitente que ve el usuario | `MixxMatch <no-responder@tu-dominio.com>`. Por defecto, `MixxMatch <SMTP_USER>` |
| `APP_URL` | URL pública del frontend para el link del email. En producción, con `https` | Por defecto, el primer origen `http(s)` de `FRONTEND_URL` |
| `NODE_ENV` | Con `production`, el link de recuperación nunca se muestra en la consola y el backend avisa al arrancar si el email no está listo | — |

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
| `E2E_API_URL`, `E2E_WEB_URL` | URLs de la API y de la web para los tests E2E de la web (por defecto `http://localhost:3000` y `http://localhost:5173`). Los de la app de escritorio usan siempre la API en el 3000, que es la dirección que trae la app |

## Scripts

| Dónde | Script | Qué hace |
|---|---|---|
| backend | `npm start` / `npm run dev` | Levanta la API (`dev` reinicia al guardar) |
| backend | `npm test` | Tests de validaciones, importador, recuperación de contraseña y envío de emails |
| backend | `npm run email:probar -- <email>` | Revisa la configuración SMTP y manda un email de prueba, explicando qué falla |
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
| escritorio | `npm run dist:win` | Instalador y zip para Windows (compila antes el ayudante de audio) |
| escritorio | `npm run nativo` / `nativo:probar` | Compila el ayudante de audio de Windows / muestra qué salidas detecta |
| escritorio | `npm test` | Tests del EQ del sistema, Equalizer APO, ajustes, preferencias, puente, registro, CSP, salida de audio y bandeja |
