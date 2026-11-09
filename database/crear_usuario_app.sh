#!/usr/bin/env bash
# =========================================================================
# MIXXMATCH - USUARIO PROPIO DE POSTGRESQL PARA LA APP (punto S3 de REVISION_CODIGO.md)
#
# Uso, desde la raíz del proyecto:
#     bash database/crear_usuario_app.sh
#
# Qué hace:
#   1. Lee la conexión de backend/.env (hoy la app entra como "postgres", que es superusuario).
#   2. Genera una contraseña aleatoria de 40 caracteres. No se muestra ni se pasa por la línea
#      de comandos: va a psql por la entrada estándar y a backend/.env.
#   3. Crea o actualiza el rol "mixxmatch_app": puede leer y escribir datos de "Asesor Hi-Fi 2"
#      (SELECT, INSERT, UPDATE, DELETE), pero no crear ni borrar tablas. En las otras bases puede
#      abrir una conexión (PostgreSQL se lo permite a todos los roles), pero no leer ni crear nada.
#      Las migraciones se siguen aplicando con postgres.
#   4. Cambia DB_USER y DB_PASSWORD en backend/.env y le deja permisos 600.
#   5. Prueba la conexión con el usuario nuevo. Si falla, restaura backend/.env como estaba.
#
# Se puede volver a correr para rotar la contraseña. Si backend/.env ya usa mixxmatch_app,
# psql pide la contraseña del administrador (por defecto "postgres"; otro: ADMIN_DB_USER=...).
#
# No cambia la contraseña de "postgres": hacelo vos con  psql ... -c '\password postgres'
# y actualizala donde la uses (pgAdmin, DBeaver, etc.).
# =========================================================================

# Si se lo llama con "sh" (dash en Ubuntu), se vuelve a ejecutar con bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi

set -euo pipefail
trap 'echo "El script se detuvo por un error en la línea $LINENO." >&2' ERR

ROL_APP="mixxmatch_app"
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$RAIZ/backend/.env"

[ -f "$ENV_FILE" ] || { echo "No encuentro $ENV_FILE" >&2; exit 1; }
command -v psql >/dev/null || { echo "Falta psql. En WSL: sudo apt install postgresql-client" >&2; exit 1; }
command -v openssl >/dev/null || { echo "Falta openssl" >&2; exit 1; }

# Lee una variable de .env sin ejecutarlo (DB_NAME tiene espacios); vacía si no está
leer() { { grep -E "^$1=" "$ENV_FILE" || true; } | head -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/\r$//'; }

DB_HOST="$(leer DB_HOST)"; DB_PORT="$(leer DB_PORT)"; DB_NAME="$(leer DB_NAME)"
USUARIO_ACTUAL="$(leer DB_USER)"
for VAR in DB_HOST DB_NAME USUARIO_ACTUAL; do
    [ -n "${!VAR}" ] || { echo "Falta ${VAR/USUARIO_ACTUAL/DB_USER} en backend/.env" >&2; exit 1; }
done
export PGHOST="$DB_HOST" PGPORT="${DB_PORT:-5432}" PGDATABASE="$DB_NAME"

if [ "$USUARIO_ACTUAL" = "$ROL_APP" ]; then
    export PGUSER="${ADMIN_DB_USER:-postgres}"
    unset PGPASSWORD
    echo "backend/.env ya usa $ROL_APP: se rota su contraseña. psql va a pedir la de $PGUSER."
else
    export PGUSER="$USUARIO_ACTUAL"
    PGPASSWORD="$(leer DB_PASSWORD)"; export PGPASSWORD
fi

echo "Conectando como $PGUSER a \"$DB_NAME\" ($DB_HOST:$PGPORT)..."
if ! psql -X -At -c "SELECT 1" >/dev/null; then
    echo "No me pude conectar como $PGUSER. Revisá DB_HOST, DB_PORT y la contraseña en backend/.env." >&2
    exit 1
fi
SUPER="$(psql -X -At -c "SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user")"
[ "$SUPER" = "t" ] || { echo "$PGUSER no puede crear roles: usá un administrador (ADMIN_DB_USER=postgres)." >&2; exit 1; }

ALEATORIO="$(openssl rand -base64 64 | tr -dc 'A-Za-z0-9')"
NUEVA_CLAVE="${ALEATORIO:0:40}"; unset ALEATORIO
[ "${#NUEVA_CLAVE}" -eq 40 ] || { echo "No se pudo generar la contraseña" >&2; exit 1; }

echo "Creando o actualizando el rol $ROL_APP en \"$DB_NAME\" ($DB_HOST)..."
# -1: todo en una transacción; si algo falla no queda nada a medias y .env no se toca
psql -X -q -1 -v ON_ERROR_STOP=1 -v rol="$ROL_APP" -v base="$DB_NAME" -v admin="$PGUSER" -f - <<SQL
\set clave '$NUEVA_CLAVE'
SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'rol') AS crear \gset
\if :crear
    CREATE ROLE :"rol" LOGIN;
\endif
ALTER ROLE :"rol" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 20 PASSWORD :'clave';

-- Solo esta base: nadie más entra por defecto
REVOKE CONNECT ON DATABASE :"base" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"base" TO :"rol";

-- Datos sí, estructura no
GRANT USAGE ON SCHEMA public TO :"rol";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"rol";
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO :"rol";

-- Las tablas que creen migraciones futuras (como postgres) heredan los mismos permisos
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin" IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"rol";
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin" IN SCHEMA public
    GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO :"rol";
SQL

# Copia temporal de .env por si la prueba de conexión falla (se borra al salir)
RESPALDO="$(mktemp)"; chmod 600 "$RESPALDO"
trap 'rm -f "$RESPALDO" "$ENV_FILE.tmp"' EXIT
cp "$ENV_FILE" "$RESPALDO"

# La contraseña pasa a awk por el entorno, no por argumentos (no aparece en ps)
ROL_APP="$ROL_APP" NUEVA_CLAVE="$NUEVA_CLAVE" awk '
    /^DB_USER=/     { print "DB_USER=" ENVIRON["ROL_APP"]; next }
    /^DB_PASSWORD=/ { print "DB_PASSWORD=" ENVIRON["NUEVA_CLAVE"]; next }
    { print }
' "$RESPALDO" > "$ENV_FILE.tmp"
chmod 600 "$ENV_FILE.tmp"
mv "$ENV_FILE.tmp" "$ENV_FILE"

echo "Probando la conexión con $ROL_APP..."
if PGUSER="$ROL_APP" PGPASSWORD="$NUEVA_CLAVE" psql -X -At -c \
    "SELECT current_user, has_table_privilege('usuarios', 'DELETE'), has_database_privilege(current_database(), 'CREATE')" \
    | grep -qx "$ROL_APP|t|f"; then
    echo "Listo. backend/.env ahora usa $ROL_APP (contraseña nueva de 40 caracteres, permisos 600)."
    echo "Reiniciá el backend para que tome la conexión nueva."
else
    cp "$RESPALDO" "$ENV_FILE"; chmod 600 "$ENV_FILE"
    echo "La conexión con $ROL_APP falló: backend/.env quedó como estaba. Revisá pg_hba.conf." >&2
    exit 1
fi
