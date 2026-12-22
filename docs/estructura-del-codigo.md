# Estructura del código

Cada archivo de código empieza con una cabecera que dice qué es y qué hace, y cada función o componente tiene una nota corta arriba. Esta página es el mapa completo.

```
MixxMatch/
├── backend/            API REST (Node.js + Express + PostgreSQL)
├── frontend/           Aplicación web (React + Vite + TypeScript + Tailwind)
│   └── e2e/            Tests de punta a punta (Playwright)
├── escritorio/         App de escritorio (Electron) con el mismo frontend
├── database/           Esquema, migraciones y creación del usuario de la app
├── docs/               Esta documentación (y las capturas del README en capturas/)
└── .github/            Integración continua, Dependabot y plantillas de issues y pull requests
```

`backend/`, `frontend/`, `escritorio/` y `database/` tienen cada una su `README.md`, con los comandos y qué hay adentro. En la raíz están también `LICENSE` (MIT), `SECURITY.md` (cómo avisar una vulnerabilidad) y `.gitattributes` (fin de línea LF también en Windows).

## backend/

| Archivo | Qué es |
|---|---|
| `index.js` | Punto de entrada: carga el `.env`, aplica helmet, CORS y el límite de body, monta todas las rutas, expone `/health` y traduce los errores de PostgreSQL en el manejador global |
| `db.js` | Pool de conexiones a PostgreSQL con las variables `DB_*` |

### middlewares/
| Archivo | Qué es |
|---|---|
| `bodyMiddleware.js` | `asegurarCuerpo`: si la petición no trae un JSON, deja `req.body` como objeto vacío para que el controlador responda 400 por los datos que faltan y no 500 |
| `authMiddleware.js` | `requerirAutenticacion` (token válido y versión de sesión vigente) y `autenticacionOpcional` (para rutas públicas que muestran algo más al dueño) |
| `ownershipMiddleware.js` | `soloPropietario(param)`: solo el dueño del recurso o un admin |
| `adminMiddleware.js` | `verificarRol(...roles)`: control de rol leído de la base |

### routes/ y controllers/
Cada recurso tiene un archivo de rutas (qué URL, qué middlewares) y un controlador (la lógica y las consultas).

| Recurso | Rutas | Controlador | Qué hace |
|---|---|---|---|
| Cuentas | `usuariosRoutes.js` | `usuariosControllers.js` | Registro, login, logout, perfil, cambio de contraseña, borrar cuenta, preferencias y setup activo |
| Recuperar contraseña | `usuariosRoutes.js` | `recuperacionControllers.js` | Pedir el link por email y crear la contraseña nueva con el token |
| Auriculares | `headphonesRoutes.js` | `headphonesControllers.js` | Listado con filtros, ficha, mediciones FR y CRUD de administrador |
| Fuentes | `sourcesRoutes.js` | `sourcesControllers.js` | Listado con filtros, ficha y CRUD de administrador |
| Curvas objetivo | `targetCurvesRoutes.js` | `targetCurvesControllers.js` | Listar, ver y (admin) crear curvas de referencia |
| Perfiles oficiales | `dspProfilesRoutes.js` | `dspProfilesControllers.js` | Perfiles de EQ publicados por auricular; clonarlos como propios |
| Perfiles del usuario | `customConfigsRoutes.js` | `customConfigsControllers.js` | CRUD de los perfiles de EQ propios |
| Setups | `setupsRoutes.js` | `setupsControllers.js` | Cadenas con nombre: auricular + DAC + amplificador opcional y ambiente |
| Inventario | `inventarioRoutes.js` | `inventarioControllers.js` | Equipos que tiene cada usuario, con notas |
| Equipos propios | `equiposPropiosRoutes.js` | `equiposPropiosControllers.js` | Auriculares y fuentes que el usuario carga para sí (privados) |
| Fuentes de datos | `fuentesDatosRoutes.js` | `fuentesDatosControllers.js` | Procedencia y licencias del catálogo |
| Administración | `adminRoutes.js` | (en el mismo archivo) | Resumen con conteos y equipos propios repetidos |

### utils/
| Archivo | Qué es |
|---|---|
| `validaciones.js` | Reglas de entrada: email, usuario, contraseña, bandas PEQ, nombres y booleanos |
| `catalogo.js` | Enums válidos, reglas de auriculares y fuentes, y conversiones de sensibilidad dB/mW ↔ dB/V |
| `acceso.js` | Filtros y comprobaciones para que nadie vea ni use el equipo propio de otro usuario |
| `passwords.js` | Hash bcrypt y verificación en tiempo constante (con migración de contraseñas heredadas) |
| `tokens.js` | Tokens de un solo uso y su hash SHA-256 |
| `email.js` | Envío del email de recuperación por SMTP (nodemailer), revisión de la configuración al arrancar y explicación de los errores del servidor de email |

### scripts/
| Archivo | Qué es |
|---|---|
| `crearAdmin.js` | Da el rol de administrador a un usuario (`npm run crear-admin -- email`) |
| `probarEmail.js` | Revisa la configuración SMTP y manda un email de prueba (`npm run email:probar -- email`) |
| `migrarPasswords.js` | Pasa a bcrypt las contraseñas heredadas en texto plano |
| `importarDatos/descargar.js` | Baja los datasets abiertos a `database/datos_fuente/` |
| `importarDatos/importar.js` | Actualiza el catálogo en una transacción, sin tocar los datos de los usuarios |
| `importarDatos/config.js` | Reviewers por prioridad, curvas objetivo y fuentes de datos con su licencia |
| `importarDatos/agregados.js` | Auriculares agregados a mano con la hoja de datos del fabricante (no están en The Phone Path), por ejemplo el Redragon H510 Zeus-X por USB |
| `importarDatos/lib/csv.js` | Lector de CSV (RFC 4180) |
| `importarDatos/lib/normalizar.js` | Claves de comparación, marca y modelo, sensibilidad, potencia, voltaje y distorsión |
| `importarDatos/lib/curvas.js` | Remuestreo de curvas a la grilla común y estimación de la firma sonora |

### test/
`validaciones.test.js`, `importador.test.js`, `recuperacion.test.js`, `body.test.js` y `email.test.js`: tests con `node:test`, sin base de datos (`email.test.js` levanta un servidor SMTP de prueba dentro del test). Ver [Tests](tests.md).

## frontend/

| Archivo o carpeta | Qué es |
|---|---|
| `index.html` | Página base donde se monta React, con la descripción, el color del tema y el ícono |
| `vite.config.ts` | Configuración de Vite: plugins de React y Tailwind, alias `@` → `src/`, librerías base (React y motion) en archivos aparte y `e2e/.resultados/` fuera de lo que vigila el servidor de desarrollo. En el build de escritorio deja `config-escritorio.json` con la URL de la API |
| `ATTRIBUTIONS.md` | Atribuciones: foto de la portada, íconos y el ayudante `cn` |
| `playwright.config.ts` | Configuración de los tests de punta a punta |
| `src/main.tsx` | Punto de entrada: monta la app y carga los estilos |
| `src/app/App.tsx` | Componente raíz: el router |
| `src/app/routes.tsx` | Rutas `/`, `/auth`, `/restablecer`, `/dashboard` y `/admin` (todas menos la landing se cargan aparte) y el título de la pestaña del navegador |
| `src/app/pages/` | Páginas y pestañas. Ver [Componentes del frontend](componentes-del-frontend.md) |
| `src/app/pages/dashboard/` | Datos y acciones del dashboard (`useDashboard.ts`), registro de secciones (`secciones.ts`), pestañas, modales y módulos de cálculo |
| `src/app/pages/admin/` | Secciones del panel de administración |
| `src/app/components/` | `ProtectedRoute`, `AdminRoute`, `ThemeProvider`, el aviso ante errores de pantalla (`ErrorPantalla.tsx` y `errores.ts`), los estados vacíos y de carga (`Estados.tsx`), el diálogo modal común (`Dialogo.tsx`), el diálogo de confirmación (`Confirmar.tsx`), el interruptor, la ballena en pixel art de la landing (`BallenaPixel.tsx`), las pestañas accesibles (`Pestanas.tsx`) y el teclado de menús y paneles (`teclado.ts`) |
| `src/app/components/ui/utils.ts` | `cn()`, para unir clases de Tailwind sin choques |
| `src/services/` | Un servicio por recurso de la API, más el cliente HTTP (`api.ts`) y el monitor de conexión con el servidor (`conexion.ts`) |
| `src/plataforma/` | Detección web/escritorio, registro de funciones por plataforma, `<SoloEn>`, el estado del EQ del sistema (`useEstadoApp`) y lo común de las salidas de audio (`salidas.ts`) |
| `src/comandos/` | Paleta de comandos (`Ctrl+K`) y atajos de teclado dentro de la app |
| `src/configuracion/` | Ajustes de la app: definición, almacén (navegador o app de escritorio), hooks y la pantalla de Configuración |
| `src/escritorio/` | Disposición propia de la app de escritorio: marco de la ventana, barra de título, barra lateral, Inicio y panel Mi cadena. Se carga aparte; la web no la descarga |
| `src/styles/` | Estilos globales, Tailwind y variables base del tema |
| `public/` | Lo que se sirve tal cual: la portada de la landing (`img/`), el ícono (`favicon.png`) y `robots.txt` (las pantallas con sesión no se indexan) |
| `e2e/` | Tests de punta a punta: `web/`, `sesion/` y `escritorio/`, con `apoyo.ts`, `global-setup.ts` y `global-teardown.ts` |

### Módulos de cálculo (`src/app/pages/dashboard/`)
| Archivo | Qué calcula |
|---|---|
| `sinergia.ts` | Potencia y volumen alcanzables, margen, relación de impedancias, ruido y resumen de la cadena |
| `peq.ts` | Respuesta de los filtros (biquads), preamp, importación y exportación de EQ |
| `curvas.ts` | Grilla de 240 puntos, interpolación, suavizado, ajustes del target, desvío y hooks de datos |
| `autoeq.ts` | Las bandas de EQ que llevan una medición hacia un target |

Detalle en [Cálculos](calculos.md).

## escritorio/

| Archivo | Qué es |
|---|---|
| `main.js` | Proceso principal de Electron: ventana sin marco, protocolo `app://mixxmatch` con CSP, seguridad de navegación, pedidos nativos, ícono de la bandeja, atajo global, arranque con Windows, consulta de la salida de audio, control de las salidas, regreso de la suspensión, enlaces y archivos que llegan por el sistema, avisos, barra de tareas, diagnóstico y aceleración por hardware |
| `puente.js` | Registro central de los pedidos de la ventana: cada canal declara cómo se validan sus datos |
| `validar.js` | Validación de textos, números, opciones y objetos que llegan de la ventana |
| `csp.js` | Política de seguridad de contenido del frontend y lectura de `config-escritorio.json` |
| `registro.js` | Registro local de errores, con rotación y sin datos personales |
| `diagnostico.js` | Texto de "Copiar diagnóstico": versión, sistema, Equalizer APO, salidas y últimos errores, sin datos personales |
| `actualizaciones.js` | Búsqueda, descarga e instalación de versiones nuevas con electron-updater: canal, automáticas y nada sin firma válida |
| `firmaActualizaciones.js` | Firma Ed25519 de los manifiestos de actualización y su verificación |
| `scripts/instalador.js` | Arma el instalador NSIS y el zip (también desde WSL, sin Wine) y firma los manifiestos |
| `scripts/clavesActualizacion.js` | Crea el par de claves para firmar las versiones |
| `instalador/installer.nsh` | Agregados al instalador: protocolo `mixxmatch://`, "Abrir con" de los `.txt` y limpieza al desinstalar |
| `pruebas/actualizadorSimulado.js` | Actualizador simulado, con los eventos de electron-updater, para los tests (no se empaqueta) |
| `argumentos.js` | Lista cerrada de argumentos con los que se abre la app (`--oculta`, `--alternar`, `--perfil=<id>`, enlaces y archivos de EQ) |
| `enlaces.js` | Las tres formas aceptadas de enlace `mixxmatch://abrir/…` |
| `archivos.js` | Lectura de un archivo de EQ que pasó el sistema (extensión, tamaño, codificación) |
| `notificaciones.js` | Qué avisar al cambiar el estado del EQ del sistema, según las preferencias |
| `barraTareas.js` | Lista de saltos y botones de la miniatura de la barra de tareas de Windows |
| `estadoVentana.js` | Tamaño, posición y colores con los que abren la ventana y la mini ventana, según lo guardado y las pantallas conectadas |
| `menuContextual.js` | Menú del clic derecho (cortar, copiar, pegar y seleccionar todo) |
| `preload.js` | Puente nativo `window.mixxmatchEscritorio` que usa el frontend; también avisa qué salidas de audio hay |
| `eqSistema.js` | Qué EQ suena: perfiles guardados en la app, EQ automático por salida y encendido/apagado |
| `ajustes.js` | Ajustes guardados en la PC (`ajustes-escritorio.json`): versión, conversión desde la versión anterior, validación y almacén con un solo escritor |
| `preferencias.js` | Esquema de las preferencias del usuario, validación de cada cambio, importación y aviso para aplicarlo |
| `atajos.js` y `atajos.casos.json` | Regla de los atajos globales y los casos con los que se prueba (también desde el frontend) |
| `salidaDeAudio.js` | Traduce lo que informan el ayudante nativo o Chromium (respaldo) a salidas `{ id, nombre, tipo, apo, formato, volumen, silencio }`, y lee las respuestas a los pedidos |
| `audioDeWindows.js` | Abre el ayudante de audio de Windows, lee lo que informa, le manda pedidos con número y tiempo de espera, y lo reabre si se cierra |
| `controlDeAudio.js` | Pedidos de la sección Dispositivos (volumen, silencio, salida predeterminada, formato): validación contra la lista del ayudante y formato pendiente de confirmación, con vuelta atrás |
| `nativo/MixxMatchAudio.cs` | Ayudante nativo (C#, .NET Framework 4): salidas de audio con Core Audio, avisos de cambios, Equalizer APO por salida, formato, volumen y silencio; atiende pedidos y cambia la salida predeterminada y el formato con `IPolicyConfig` |
| `nativo/ayudanteSimulado.js` | Ayudante simulado en Node, con el mismo protocolo, para los tests y los e2e (no se empaqueta) |
| `nativo/compilar.js` | Compila el ayudante con el compilador de C# que trae Windows (también desde WSL) |
| `nativo/probar.js` | Corre el ayudante una vez y muestra lo que detecta, y si existe la función de cambios (`--estricto` falla si no; lo usa la CI) |
| `equalizerApo.js` | Aplicar, apagar para comparar (solo el preamp) y quitar el EQ en Equalizer APO (Windows) |
| `bandeja.js` | Ícono de la bandeja de Windows |
| `menuBandeja.js` | Menú y texto del ícono de la bandeja |
| `recursos/` | Íconos de la ventana, de la bandeja (encendido y apagado) y de los botones de la miniatura |
| `*.test.js` | Tests de Equalizer APO, del EQ del sistema, de los ajustes y su conversión, de las preferencias, del puente y la validación, del registro y la CSP, de la ventana, de la salida de audio, del ayudante (simulado), del menú de la bandeja, de enlaces, argumentos y archivos (`apertura.test.js`) de avisos, barra de tareas y diagnóstico (`avisos.test.js`) y de las actualizaciones (`actualizaciones.test.js`) |
| `package.json` | Scripts (`start`, `dist:win`, `actualizaciones:claves`, `nativo`, `nativo:probar`, `test`) y configuración de electron-builder (instalador NSIS por usuario y zip) |

Ver [App de escritorio](app-de-escritorio.md).

## database/

| Archivo | Qué es |
|---|---|
| `schema.sql` | Esquema completo (generado con `pg_dump --schema-only`) |
| `migrations/001…008` | Cambios de esquema, en orden. Ver [Base de datos](base-de-datos.md#migraciones) |
| `crear_usuario_app.sh` | Crea o rota el rol `mixxmatch_app` que usa el backend |

## .github/

| Archivo | Qué es |
|---|---|
| `workflows/ci.yml` | Integración continua. Ver [Tests](tests.md#integración-continua) |
| `dependabot.yml` | Un pull request por mes y por carpeta con las versiones menores y los parches de las dependencias; las mayores se hacen a mano |
| `release.yml` | Cómo se agrupan las notas automáticas de cada versión |
| `ISSUE_TEMPLATE/`, `pull_request_template.md` | Formularios para errores y mejoras, y lista de control de los pull requests |

## Convenciones

- **Idioma:** nombres, comentarios y mensajes en español. Algunas rutas y columnas heredadas están en inglés (`/headphones`, `brand`, `model`).
- **Cabeceras:** cada archivo empieza con un bloque `// ====` con el área (`BACKEND`, `FRONTEND`, `ESCRITORIO`, `E2E`) y qué hace.
- **Errores de la API:** siempre `{ "error": "mensaje" }`.
- **Estética:** variables CSS del tema (`--c-*`), tarjetas `rounded-[2rem]` / `rounded-[2.5rem]`, botones redondeados y degradados con `bg-linear-to-*` (Tailwind 4).
- **Datos sensibles:** nunca en logs ni en la URL; los `.env` quedan fuera de git.
