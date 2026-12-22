# MixxMatch: backend

API REST con Node.js, Express 5 y PostgreSQL. Atiende a la web y a la app de escritorio: catálogo, cuentas, inventario, setups, perfiles de EQ y administración.

```bash
cp .env.example .env     # completar JWT_SECRET y la conexión a la base
npm install
npm run dev              # http://localhost:3000, se reinicia al guardar
npm test                 # no necesita la base de datos
```

`GET /health` responde `{"estado":"ok","base":"ok"}` cuando la API y la base están bien.

| Carpeta | Qué hay |
|---|---|
| `routes/`, `controllers/` | Un archivo por recurso: las rutas con sus permisos y la lógica con las consultas |
| `middlewares/` | Sesión, dueño del recurso y rol de administrador |
| `utils/` | Validaciones, contraseñas, email y reglas del catálogo |
| `scripts/` | Descarga e importación del catálogo, crear un administrador y probar el email |
| `test/` | Tests con `node:test` |

| Comando | Para qué |
|---|---|
| `npm run datos:descargar` | Baja los datasets abiertos del catálogo |
| `npm run datos:importar` | Carga o actualiza el catálogo sin tocar los datos de los usuarios |
| `npm run crear-admin -- <email>` | Da el rol de administrador a una cuenta |
| `npm run email:probar -- <email>` | Revisa la configuración SMTP y manda un email de prueba |

Más detalle: [API](../docs/api.md), [arquitectura](../docs/arquitectura.md), [variables de entorno](../docs/instalacion-y-configuracion.md#variables-de-entorno) y [puesta en producción](../docs/produccion.md).
