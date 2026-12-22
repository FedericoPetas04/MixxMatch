# Puesta en producción

Qué hay que configurar para que MixxMatch funcione en un servidor con usuarios reales: la base de datos protegida, el backend en modo producción y el email de recuperación de contraseña. Sirve con cualquier hosting: un servidor propio (VPS) o servicios administrados.

Las piezas:

- **Web:** el build de `frontend/` (archivos estáticos).
- **API:** `backend/`, con Node.js 20 o posterior.
- **Base:** PostgreSQL 16.
- **App de escritorio:** usa la misma API (ver [App de escritorio](app-de-escritorio.md)).

## 1. Base de datos

### Una base aparte para producción

La base de producción es otra instancia, con sus propias contraseñas, nunca la de desarrollo. La de desarrollo puede seguir aceptando conexiones de la red local (por ejemplo, para administrarla con pgAdmin); la de producción no se publica en internet.

### Que no se pueda llegar desde internet

La API se conecta a la base **sin cifrado**: `backend/db.js` no configura `ssl`. Por eso la base y la API tienen que estar **en la misma máquina** o **en la misma red privada**, nunca separadas por internet.

- **Base en la misma máquina que la API.** En `postgresql.conf`:
  ```ini
  listen_addresses = 'localhost'
  ```
- **Base en otra máquina de la red privada.** Escuchar solo en la IP privada:
  ```ini
  listen_addresses = '10.0.0.5'   # la IP privada del servidor de la base
  ```
- **Firewall.** Cerrar el puerto de PostgreSQL (5432) hacia afuera; si la base está en otra máquina, abrirlo solo para la IP de la API.
- **Base administrada** (un servicio que da PostgreSQL listo). Usar su red o conexión privada y su lista de IPs permitidas, con solo la de la API.

Los cambios en `postgresql.conf` se aplican al reiniciar PostgreSQL. Los de `pg_hba.conf`, con `SELECT pg_reload_conf();`.

### Quién entra y cómo (`pg_hba.conf`)

Solo dos tipos de acceso, siempre con `scram-sha-256` (PostgreSQL 16 ya guarda las contraseñas así por defecto: `password_encryption = scram-sha-256`):

```text
# TIPO   BASE              USUARIO          ORIGEN          MÉTODO
local    all               postgres                         peer
host     "Asesor Hi-Fi 2"  mixxmatch_app    127.0.0.1/32    scram-sha-256
# Si la API está en otra máquina de la red privada, en lugar de la línea anterior:
# host   "Asesor Hi-Fi 2"  mixxmatch_app    10.0.0.4/32     scram-sha-256
```

- `postgres` entra solo desde la propia máquina (`peer`: el usuario del sistema `postgres`), para administrar y correr migraciones.
- La API entra solo con su rol y solo a su base, desde su IP.
- No dejar ninguna línea con `trust`, `md5` ni `0.0.0.0/0`.

### Roles

- **`postgres`** (superusuario): solo para crear la base, aplicar `schema.sql` y las migraciones. Su contraseña es larga, aleatoria y distinta de la de desarrollo. Nunca va en el `.env` de la API.
- **El rol de la API** (`mixxmatch_app`): lo crea `database/crear_usuario_app.sh` con lo mínimo:
  - leer, agregar, cambiar y borrar datos;
  - no crear ni cambiar tablas, ni crear roles;
  - solo esa base, con un máximo de 20 conexiones.

  El script genera una contraseña aleatoria de 40 caracteres y la deja en `backend/.env`. Ver [Base de datos](base-de-datos.md#usuario-de-la-app-mixxmatch_app).

### Secretos

- `DB_PASSWORD`, `JWT_SECRET` y `SMTP_PASS` van en `backend/.env` del servidor (con permisos `600`) o en los secretos del hosting. Nunca en git.
- Son distintos de los de desarrollo. Para generar uno:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- Si un secreto se filtra:
  - `DB_PASSWORD`: se cambia volviendo a correr `crear_usuario_app.sh`.
  - `JWT_SECRET`: al cambiarlo, se cierran todas las sesiones.

### Copias de seguridad

Una copia diaria con `pg_dump` en formato comprimido, guardada **fuera del servidor**:

```bash
# Por ejemplo, en el crontab del usuario postgres, todos los días a las 4
0 4 * * * pg_dump -Fc "Asesor Hi-Fi 2" > /var/backups/mixxmatch/mixxmatch-$(date +\%F).dump
# Borrar las de más de 30 días
30 4 * * * find /var/backups/mixxmatch -name '*.dump' -mtime +30 -delete
```

Copiar las copias a otro lugar (otro servidor o un almacenamiento externo). De vez en cuando, **probar que se pueden restaurar** en una base aparte:

```bash
createdb prueba_restauracion
pg_restore -d prueba_restauracion /var/backups/mixxmatch/mixxmatch-AAAA-MM-DD.dump
psql -d prueba_restauracion -c "SELECT count(*) FROM usuarios;"
dropdb prueba_restauracion
```

### Administrarla con pgAdmin

No hace falta abrir el puerto: se entra por un túnel SSH.

- **En pgAdmin:** en la conexión al servidor, la pestaña **SSH Tunnel** (host del servidor, usuario y clave SSH). En **Connection**, host `localhost` y puerto `5432`.
- **A mano:**
  ```bash
  ssh -N -L 6543:localhost:5432 usuario@tu-servidor
  ```
  Después, pgAdmin a `localhost:6543`.

### Mantenimiento

Aplicar las versiones menores de PostgreSQL 16 (correcciones de seguridad) con el sistema de paquetes del servidor.

### Comprobar que quedó cerrada

| Qué | Cómo | Esperado |
|---|---|---|
| Desde afuera no se llega | `psql -h <ip-pública> -U postgres` desde otra red | Error de conexión, no pedido de contraseña |
| Escucha solo donde debe | `SHOW listen_addresses;` | `localhost` o la IP privada |
| Reglas de acceso | `SELECT type, database, user_name, address, auth_method FROM pg_hba_file_rules;` | Solo las líneas de arriba, sin `trust` ni `md5` |
| Contraseñas con scram | `SHOW password_encryption;` | `scram-sha-256` |
| La API no es superusuario | `\du mixxmatch_app` | Sin `Superuser`, `Create role` ni `Create DB` |
| La API funciona | `GET /health` | `{"estado":"ok","base":"ok"}` |

## 2. Backend

- `NODE_ENV=production`.
- `FRONTEND_URL` con el origen exacto de la web, con `https`, sin comodines. El de la app de escritorio (`app://mixxmatch`) se permite siempre.
- La API detrás de HTTPS: un proxy inverso (Nginx o Caddy) o el del hosting.
- `JWT_SECRET` propio de producción (ver Secretos).
- Las demás variables, en [Instalación y configuración](instalacion-y-configuracion.md#variables-de-entorno).

## 3. Email de recuperación de contraseña

Sin SMTP configurado, en producción nadie puede recuperar su cuenta. La configuración (Gmail con una contraseña de aplicación, o un servicio de envío con dominio propio) y la prueba con `npm run email:probar` están en [Email de recuperación de contraseña](instalacion-y-configuracion.md#email-de-recuperación-de-contraseña). En producción, `APP_URL` lleva la dirección pública de la web, con `https`.
