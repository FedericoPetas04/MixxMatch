# Tests

| Suite | Herramienta | Dónde | Cómo se corre | Qué cubre |
|---|---|---|---|---|
| Backend | `node:test` | `backend/test/` | `cd backend && npm test` | Validaciones de entrada, reglas del catálogo, conversiones, normalización de nombres, remuestreo de curvas, firma sonora, CSV, email y tokens de recuperación |
| Frontend | Vitest | `frontend/src/**/*.test.ts` | `cd frontend && npm test` | Sinergia (con amplificador), filtros PEQ y coeficientes, importación y exportación de EQ, curvas, AutoEQ, textos de los avisos de error de pantalla, monitor de conexión con el servidor, configuración (la definición de los ajustes coincide con el esquema de la app de escritorio y valida igual, misma regla de atajos, buscador, almacén de la web, migración del tema y respaldos), copia para leer sin conexión, paleta de comandos (comandos por plataforma y estado, filtro, atajos de la app), subir un perfil de la app a la cuenta y, de la app de escritorio, los primeros pasos (Equalizer APO listo, búsqueda de auriculares, qué perfil proponer) y la navegación (ítems por plataforma, ítem activo y títulos) y lo que muestra el Inicio (chequeos de Equalizer APO, pasos pendientes, últimos perfiles y preamp) |
| Escritorio | `node:test` | `escritorio/*.test.js` | `cd escritorio && npm test` | Equalizer APO en una carpeta temporal (validación, `Include` sin duplicar, aplicar, apagar para comparar y quitar); EQ del sistema (perfiles guardados, EQ automático por salida con ID fijo y asociaciones guardadas por nombre, encendido y apagado, errores de escritura y orden de las operaciones); ajustes guardados (validación, conversión del archivo de la versión anterior con su copia, archivos dañados o más nuevos y almacén con un solo escritor); preferencias (esquema, validación de cada tipo, atajos sin repetir, restablecer, importar y avisos); atajos globales (cuáles se aceptan y por qué se rechazan los demás); reglas para las salidas sin perfil, rotación de perfiles y texto de un perfil guardado; puente y validación (origen del pedido, validador obligatorio, datos de más); registro local (formato, datos personales ocultos, rotación y tope por minuto) y CSP; ventana y mini ventana (qué se guarda, dónde abren según las pantallas conectadas y colores del tema); menú del clic derecho; detección de la salida (líneas del ayudante y Chromium); ayudante simulado con un script de Node (estados, pedidos y reintentos); menú de la bandeja |
| De punta a punta | Playwright | `frontend/e2e/` | `cd frontend && npm run e2e` | Recorridos reales en Chromium y en la app de Electron |

Ninguna suite unitaria necesita la base de datos ni servicios externos.

## Tests de punta a punta (Playwright)

```bash
cd frontend
npx playwright install chromium   # la primera vez
npm run e2e                       # todo
npm run e2e:web                   # solo la web
npm run e2e:escritorio            # solo la app de escritorio (arma antes el build de escritorio)
```

- Levantan el backend y Vite si no están corriendo.
- Usan la base del `.env` del backend. `global-setup.ts` crea un usuario de prueba **directo en la base** (`e2e_*@example.test`), un perfil de EQ y la sesión guardada; `global-teardown.ts` lo borra al final con todo lo suyo. Nunca tocan otras cuentas.
- Corren con un solo worker, porque comparten la base y los límites de intentos del backend. Los de la app de escritorio van en serie: cada uno parte de lo que dejó el anterior y, si uno falla, los que siguen no corren.
- Si un test falla, quedan la captura y la traza en `frontend/e2e/.resultados/` (fuera de git).

| Proyecto | Archivo | Recorridos |
|---|---|---|
| `web` | `e2e/web/publico.spec.ts` | La landing carga y los degradados se pintan; login; contraseña equivocada; recuperación de contraseña completa (pedir el link, contraseñas distintas, guardar, entrar con la nueva, el link no sirve dos veces); link sin código |
| `web-sesion` | `e2e/sesion/dashboard.spec.ts` | Catálogo y buscador; Ajustar sonido con el perfil, la exportación y sin el panel de escritorio en la web; links viejos; aviso cuando una sección no se puede descargar (el resto sigue andando) y cuando la ruta no existe; cargar, ver y borrar un equipo propio, y crear un setup que persiste al recargar y borrarlo, los dos con el diálogo de confirmación (cancelar no borra); Configuración desde el menú del usuario: solo lo de la web, tema y tamaño que se recuerdan, rejilla y sección de inicio aplicadas en el dashboard, respaldo exportado e importado y restablecer todo; paleta de comandos (secciones, equipos, tema, Recomendador, `Ctrl+,`); sin conexión, la copia guardada con su aviso y el mensaje al querer guardar |
| `escritorio` | `e2e/escritorio/app.spec.ts` | Arranca en los primeros pasos y, omitidos, en Inicio, sin cuenta y sin la landing, con la barra de título propia; Electron carga `app://mixxmatch` con el puente nativo y sin acceso a Node; la CSP bloquea el código en línea, el código armado desde un texto y las conexiones a otro servidor; las preferencias se cambian por el puente, se validan y quedan guardadas; los errores de la ventana quedan en el registro local sin datos personales; el tema elegido pinta la ventana y se guarda; la barra lateral lleva a cada sección, se pliega y recuerda cómo quedó, igual que Mi cadena; con la ventana angosta el contenido conserva su lugar; Configuración: tema, densidad, zoom de la ventana, búsqueda, captura de atajos con sus rechazos, servidor validado, respaldo, registro local apagado y restablecer; aplica y quita el EQ del perfil; el Inicio muestra en vivo la salida, el perfil, el preamp y Equalizer APO, y cambia de perfil con un clic; la mini ventana (perfil, flechas, comparar, lugar recordado); la paleta de comandos y los atajos de la app; sin el servidor, el catálogo desde la copia guardada y guardar explicado; subir un perfil de la app a la cuenta (con nombre repetido y cambiado); en EQ del sistema: apagar y encender para comparar, EQ automático al cambiar la salida (simulada con el formato del ayudante), tipo de salida y aviso de las que no tienen Equalizer APO, perfil para otra salida, opciones guardadas y borrar el perfil que suena. Equalizer APO, los datos de la app y la salida de audio son carpetas y archivos de prueba |
| `escritorio` | `e2e/escritorio/primer-arranque.spec.ts` | Primeros pasos completos con el perfil oficial de un auricular y, al volver a verlos, con un AutoEQ de otro; no vuelven a aparecer. Sin Equalizer APO: cómo instalarlo, seguir igual y aplicar deshabilitado |
| `escritorio` | `e2e/escritorio/ventana.spec.ts` | La ventana vuelve a abrir con el mismo tamaño, lugar y tema; si lo guardado quedó fuera de las pantallas, abre en la principal |
| `escritorio` | `e2e/escritorio/migracion.spec.ts` | La app abre con un `ajustes-escritorio.json` de la versión anterior: conserva perfiles, lo que suena y preferencias, deja la copia `.v1.json` y lo anota en el registro |

### Librerías del sistema en Linux
Chromium y Electron necesitan `libnss3`, `libnspr4` y `libasound2`. Si no se pueden instalar con `apt` (por ejemplo, sin `sudo`), se pueden bajar con `apt-get download` y desempaquetar con `dpkg-deb -x` en `~/.local/share/mixxmatch-libs/raiz` o en la carpeta que indique `MIXXMATCH_LIBS_EXTRA`; los tests las usan solas.

## Integración continua

`.github/workflows/ci.yml` corre en cada push y pull request:

| Job | Qué hace |
|---|---|
| Backend | `npm ci`, sintaxis de todos los archivos, `npm test` y `npm audit` de producción |
| Frontend | `npm ci`, chequeo de tipos, `npm test`, build web, build de escritorio y `npm audit` de producción |
| Escritorio | Sintaxis y todos los tests de `escritorio/` |
| Escritorio en Windows | Compila el ayudante de audio con el compilador de Windows y comprueba que conteste (`nativo/probar.js`) |

Los tests de punta a punta no corren en CI porque necesitan la base de datos.
