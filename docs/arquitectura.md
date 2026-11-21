# Arquitectura

```mermaid
flowchart LR
  N[Navegador] -->|HTTP| F[Frontend React + Vite]
  E[App de escritorio<br/>Electron] -->|app://mixxmatch| F
  F -->|fetch JSON + JWT| B[Backend Express]
  B -->|pool pg| D[(PostgreSQL 16)]
  E -->|puente nativo| A[Equalizer APO<br/>Windows]
  I[Importador<br/>backend/scripts/importarDatos] -->|upsert| D
  X[Datasets abiertos<br/>The Phone Path, OPRA, AutoEq] -->|descarga| I
  B -->|SMTP| M[Email de recuperación]
```

## Piezas

| Pieza | Carpeta | Puerto por defecto | Qué es |
|---|---|---|---|
| Frontend | `frontend/` | 5173 (Vite) | SPA en React + TypeScript. La URL de la API sale de `VITE_API_URL` |
| Backend | `backend/` | 3000 (`PORT`) | API REST en JSON con Express 5 |
| Base de datos | `database/` | 5432 (`DB_PORT`) | PostgreSQL 16. La app entra con un rol sin privilegios de administrador |
| App de escritorio | `escritorio/` | — | Electron: carga el mismo frontend y expone funciones nativas (EQ del sistema, EQ automático por salida, salidas de audio de Windows con volumen y formato, bandeja y atajos). Ver [App de escritorio](app-de-escritorio.md) |
| Importador | `backend/scripts/importarDatos/` | — | Descarga y carga el catálogo desde datos abiertos. Ver [Datos del catálogo](datos-del-catalogo.md) |

## Flujo de un pedido

1. El frontend llama a la API con `apiFetch()` (`services/api.ts`), que agrega el token si hace falta.
2. El backend aplica los middlewares globales (helmet, CORS, límite de 100 KB, log).
3. En las rutas protegidas, `requerirAutenticacion` valida el token y la **versión de sesión**; `soloPropietario` y `verificarRol` controlan el dueño del recurso y el rol.
4. El controlador valida la entrada y consulta PostgreSQL **con parámetros** (nunca concatena SQL; las columnas dinámicas salen de listas blancas).
5. Los errores de PostgreSQL que el controlador no maneja se traducen a 400 o 409 en el manejador global; el resto es un 500 sin detalles internos.

## Decisiones de diseño

- **Cálculos en el frontend.** Sinergia, filtros PEQ, AutoEQ y el recomendador corren en el navegador con los datos del catálogo, que se carga una sola vez. La API solo guarda y entrega datos.
- **Datos con procedencia.** Cada fila del catálogo apunta a su fuente (`fuente_datos_id`) y guarda el "basis" de cada número (publicado, extrapolado, calculado…).
- **Curvas en una grilla común.** Todas las curvas se remuestrean a 240 puntos logarítmicos, así se comparan punto a punto.
- **El rol se lee de la base** en cada pedido, no del token.
- **Equipos propios privados.** Los equipos que carga un usuario viven en las mismas tablas que el catálogo, con `propietario_id`; los listados públicos los excluyen y nadie más puede usarlos.
- **Una sola base de código para web y escritorio.** Un registro de funciones decide qué se muestra en cada plataforma (`frontend/src/plataforma/`).
- **Sin valores monetarios.** MixxMatch no maneja precios ni presupuestos.

## Autenticación y sesiones

### Registro e inicio de sesión
- `POST /usuarios/register`: usuario de 3 a 30 caracteres (letras, números, `.`, `-`, `_`), email válido y contraseña de 8 a 72 caracteres. El email se guarda en minúsculas.
- `POST /usuarios/login`: compara con bcrypt en tiempo constante, incluso si el email no existe (usa un hash ficticio para no delatar qué emails están registrados).
- Las contraseñas heredadas en texto plano se migran a bcrypt la primera vez que el usuario entra.

### Token (JWT)
- HS256, firmado con `JWT_SECRET`, válido 24 horas.
- Contiene `id`, `role` (informativo) y `tv`, la versión de sesión.
- El frontend lo guarda en `localStorage` y lo manda como `Authorization: Bearer <token>`.

### Revocación de sesiones
La columna `usuarios.token_version` permite invalidar tokens antes de que venzan.

```mermaid
sequenceDiagram
  participant N as Navegador
  participant A as API
  participant DB as PostgreSQL
  N->>A: pedido con token (tv = 3)
  A->>DB: SELECT id, role, token_version
  DB-->>A: token_version = 3
  A-->>N: 200 (tv coincide)
  N->>A: POST /usuarios/logout
  A->>DB: token_version = token_version + 1
  N->>A: pedido con el token viejo (tv = 3)
  A-->>N: 401 "La sesión fue cerrada"
```

- **Cerrar sesión** cierra todas las sesiones del usuario, en cualquier dispositivo.
- **Cambiar la contraseña** incrementa la versión y devuelve un token nuevo para la sesión actual.
- **Recuperar la contraseña** también incrementa la versión.

### Recuperar la contraseña por email
1. `POST /usuarios/forgot-password { email }`:
   - Si la cuenta existe, invalida los links anteriores y crea un token de 32 bytes al azar. En `recuperaciones_password` guarda solo su **hash SHA-256**, con vencimiento a los 30 minutos.
   - Manda el link `/restablecer#token=…` por email, sin esperar el envío.
   - La respuesta es la misma exista o no la cuenta (y no espera el envío del email, para que el tiempo tampoco lo delate).
2. `POST /usuarios/reset-password { token, password }`:
   - Consume el token de forma atómica (`UPDATE … WHERE usado_en IS NULL AND expira_en > now()`), así no se puede usar dos veces.
   - Cambia la contraseña y cierra todas las sesiones.
3. El token viaja en el **fragmento** de la URL (`#`): el navegador no lo manda a ningún servidor y la página lo borra de la barra de direcciones al leerlo.

El email sale por SMTP (`backend/utils/email.js`). Sin `SMTP_HOST`, en desarrollo el link se muestra en la consola del backend; con `NODE_ENV=production`, nunca. Al arrancar, el backend revisa la configuración y prueba la conexión sin enviar nada; los errores del servidor de email quedan en el registro explicados en castellano, sin la contraseña. Cómo configurarlo: [Email de recuperación de contraseña](instalacion-y-configuracion.md#email-de-recuperación-de-contraseña).

### En el frontend
- **Sin conexión:** cada lectura que sale bien queda copiada en el navegador (IndexedDB, `services/cache.ts`); si el servidor no responde, se muestra la última copia avisando de qué fecha es. Solo lectura: lo que se quiere guardar falla con un mensaje claro. Las copias de la cuenta se borran al cerrar la sesión.
- En la app de escritorio `/dashboard` no exige sesión: lo local (Inicio, EQ del sistema) y lo público (catálogo, curvas, perfiles oficiales) funcionan sin cuenta, y lo que vive en la cuenta lo sigue protegiendo el backend.
- En la web, `ProtectedRoute` impide entrar a `/dashboard` sin sesión; `AdminRoute` deja `/admin` solo a administradores (la verificación real la hace el backend).
- Ante un 401 en una llamada autenticada, `apiFetch` borra la sesión y vuelve a `/auth`.

## Seguridad

| Medida | Dónde |
|---|---|
| Cabeceras de seguridad | `helmet()` en `backend/index.js` |
| CORS limitado a los orígenes de `FRONTEND_URL` más el de la app de escritorio (`app://mixxmatch`) | `backend/index.js` |
| Cuerpo de hasta 100 KB | `express.json({ limit: '100kb' })` |
| Contraseñas con bcrypt (12 rondas) y comparación en tiempo constante | `backend/utils/passwords.js` |
| Sesiones revocables | `token_version` + `requerirAutenticacion` |
| Sin acceso a recursos de otros usuarios | `soloPropietario` en todas las rutas `/usuarios/:id/...` y `utils/acceso.js` para los equipos |
| Límites de intentos por IP | Login 10 cada 15 min, registro 5 por hora, cambio de contraseña 5 cada 15 min, pedir link de recuperación 5 cada 15 min, restablecer 10 cada 15 min |
| Consultas parametrizadas | Todos los controladores |
| Rol de base de datos sin privilegios de administrador | `database/crear_usuario_app.sh` |
| Tokens de recuperación hasheados, de un solo uso y con vencimiento | `recuperacionControllers.js` |
| App de escritorio aislada: `contextIsolation`, `sandbox`, sin Node en la página, navegación solo dentro de la app | `escritorio/main.js` |
| App de escritorio con CSP (solo corre el código del build y solo se conecta a la API) y con cada pedido de la ventana validado | `escritorio/csp.js`, `puente.js` y `validar.js` |
| Registro de errores de la app de escritorio solo local y sin datos personales | `escritorio/registro.js` |
| Ayudante de audio con pedidos de una lista cerrada, solo sobre salidas que él mismo listó y con datos validados antes de mandarlos; la interfaz no documentada de Windows se comprueba al arrancar y el formato nuevo vuelve solo si no se confirma | `escritorio/audioDeWindows.js`, `controlDeAudio.js` y `nativo/MixxMatchAudio.cs` |
| Logs sin datos sensibles: sin query string ni contraseñas (el link de recuperación solo se muestra en desarrollo sin SMTP) | Middleware de log y controladores |
