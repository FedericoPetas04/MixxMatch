# App de escritorio

La app de escritorio (carpeta `escritorio/`, **Electron**) es la misma aplicación que la web, construida en modo escritorio, con una disposición propia y funciones nativas:

- **Ventana y navegación propias:** sin marco del sistema, con barra de título de la app, barra lateral con las secciones e **Inicio** en vivo. Arranca directo en la app (no en la landing) y se puede usar **sin cuenta**. Ver [La ventana y la navegación](#la-ventana-y-la-navegación).
- **EQ en todo el sistema:** aplica el EQ a todo el audio de Windows con Equalizer APO.
- **EQ automático por salida:** al cambiar de auricular o DAC, suena el perfil que se usó la última vez con esa salida.
- **Ícono en la bandeja del sistema:** encender, apagar o cambiar el EQ sin abrir la ventana. Cerrar la ventana no cierra la app, y puede arrancar con Windows.
- **Atajos globales:** encender y apagar el EQ al mismo volumen (para comparar), pasar al perfil siguiente o anterior y mostrar la ventana, desde cualquier programa.
- **Configuración:** todos los ajustes de la app, guardados en la PC. Ver [Preferencias](#preferencias).
- **Mini ventana:** chica y siempre visible, con el perfil que suena, para cambiarlo o comparar sin abrir la app.
- **Primeros pasos:** la primera vez, tres pasos para dejar un EQ sonando (Equalizer APO, tu auricular y su perfil).

## Uso

```bash
cd escritorio
npm install
npm start            # arma el frontend en modo escritorio y abre la app
npm run dist:win     # compila el ayudante de audio y genera dist/MixxMatch-1.0.0-win.zip (Windows x64)
npm run nativo       # solo compila el ayudante de audio (nativo/bin/MixxMatchAudio.exe)
npm run nativo:probar  # muestra qué salidas detecta el ayudante en esta PC (solo lee)
npm test             # tests del EQ del sistema, ajustes, preferencias, atajos, puente, registro, CSP, ventana, salida de audio y bandeja
```

- El zip es **portable**: se descomprime y se abre `MixxMatch.exe`. No tiene instalador.
- La app usa la misma API que la web (`VITE_API_URL`, por defecto `http://localhost:3000`). El build de escritorio deja esa URL en `config-escritorio.json`, junto al frontend, y la app solo permite conexiones a ella. Sin el backend, el Inicio, el EQ del sistema y los perfiles guardados en la app siguen funcionando; el catálogo, las curvas y lo de la cuenta no se pueden cargar, y la app lo avisa.
- El ejecutable no está firmado: Windows puede mostrar el aviso de SmartScreen la primera vez.
- Se abre una sola instancia: abrirla de nuevo muestra la ventana que ya está.

## Cómo funciona

```mermaid
flowchart LR
  subgraph Electron
    M[main.js<br/>proceso principal] -->|protocolo app://mixxmatch| R[Frontend<br/>dist-escritorio]
    P[preload.js] -->|window.mixxmatchEscritorio| R
    R -->|IPC| M
    A[MixxMatchAudio.exe<br/>ayudante nativo] -->|salidas de audio| M
    P -.->|respaldo: salidas por Chromium| M
    M --> C[eqSistema.js<br/>perfiles, EQ automático,<br/>encendido]
    M --> B[bandeja.js<br/>ícono y menú]
    C --> J[ajustes-escritorio.json]
  end
  R -->|fetch| API[Backend]
  C --> APO[Equalizer APO<br/>config.txt + MixxMatch.txt]
  A -->|Core Audio y registro| W[Audio de Windows]
```

- `npm start` corre `vite build --mode escritorio` (genera `frontend/dist-escritorio/`) y abre Electron.
- `main.js` sirve ese build desde el protocolo propio **`app://mixxmatch`**, con una política de seguridad de contenido (CSP). Es un esquema `standard` y `secure`, así el router de React y `fetch` funcionan igual que en la web. Cualquier ruta que no sea un archivo devuelve `index.html`.
- El backend permite siempre el origen `app://mixxmatch` en CORS.

| Archivo | Qué hace |
|---|---|
| `main.js` | Ventana sin marco, protocolo, seguridad, pedidos del puente, ícono de la bandeja, atajo global, arranque con Windows y detección de la salida de audio |
| `estadoVentana.js` | Tamaño, posición y colores con los que abren la ventana y la mini ventana, revisados contra las pantallas conectadas |
| `menuContextual.js` | Menú del clic derecho: cortar, copiar y pegar en los campos de texto, y copiar el texto seleccionado |
| `preload.js` | Puente `window.mixxmatchEscritorio` y, como respaldo, aviso de las salidas de audio que ve Chromium |
| `puente.js` y `validar.js` | Registro central de los pedidos que atiende el proceso principal y validación de cada dato que llega de la ventana |
| `csp.js` | Política de seguridad de contenido con la que se sirve el frontend |
| `registro.js` | Registro local de errores |
| `nativo/MixxMatchAudio.cs` | Ayudante nativo de Windows (C#): salidas de audio con Core Audio y Equalizer APO por salida |
| `nativo/compilar.js` y `nativo/probar.js` | Compilan el ayudante y lo prueban en la PC |
| `audioDeWindows.js` | Abre el ayudante, lee lo que informa y lo reabre si se cierra |
| `eqSistema.js` | Decide qué EQ suena: perfiles guardados, EQ automático por salida y encendido/apagado |
| `ajustes.js` | Lo que la app recuerda entre sesiones (`ajustes-escritorio.json`): versión del archivo, conversión desde la versión anterior y validación al leerlo |
| `preferencias.js` | Esquema y valores de las preferencias del usuario |
| `atajos.js` | Qué atajos globales se aceptan y por qué se rechazan los demás |
| `salidaDeAudio.js` | Traduce lo que informan el ayudante o Chromium a un mismo formato de salida |
| `equalizerApo.js` | Escribe en Equalizer APO |
| `bandeja.js` y `menuBandeja.js` | Ícono de la bandeja y su menú |
| `recursos/` | Íconos de la ventana y de la bandeja |

### Seguridad
- `contextIsolation` y `sandbox` activados, sin `nodeIntegration`: la página no tiene acceso a Node.
- La ventana solo navega dentro de `app://mixxmatch/`; los links `http(s)` se abren en el navegador del sistema. No se puede incrustar otra página (`<webview>`).
- **CSP:** el frontend se sirve con `default-src 'none'`, `script-src 'self'` y `connect-src` limitado a la API. No corre código en línea, ni `eval`, ni de otro origen, y la ventana no puede conectarse a otro servidor. Los estilos en línea se permiten porque React, motion y los avisos los usan.
- **Puente con validación central** (`puente.js`): cada canal se llama `dominio:accion` y no se puede registrar sin declarar cómo se validan sus datos. Un pedido solo se atiende si viene del frontend propio, no trae datos de más y cada dato pasa su validación (tipos, largos, opciones y objetos solo con claves conocidas, en `validar.js`). El texto del EQ, además, solo puede tener líneas de MixxMatch.
- En la app empaquetada no hay menú de Electron, así que tampoco están sus atajos para recargar ni las herramientas de desarrollo.

## Puente nativo (`window.mixxmatchEscritorio`)

Lo implementa `escritorio/preload.js` siguiendo el contrato `PuenteEscritorio` de `frontend/src/plataforma/plataforma.ts`. En la web no existe y `puenteEscritorio()` devuelve `null`.

| Función | Qué hace |
|---|---|
| `version` | Versión de la app |
| `apiUrl` | Servidor elegido en Configuración con el que arrancó la app (`null` = el del build) |
| `capacidades` | Lo que la app puede hacer en este sistema: `sistema` (`windows`, `mac` o `linux`), `motorEq` (`equalizer-apo` o `null`) y `botonesVentana` (de qué lado dibuja el sistema los botones de la ventana). La interfaz lo consulta en lugar de dar por hecho Windows |
| `listarDispositivosSalida()` | Salidas de audio del sistema |
| `estadoEqSistema()` | Si Equalizer APO está instalado, en qué carpeta, si `config.txt` ya incluye MixxMatch y si hay un EQ sonando |
| `aplicarEqSistema(textoApo, nombre?)` | Hace sonar el EQ en todo Windows y lo guarda en la app con su nombre |
| `quitarEqSistema()` | Deja el sistema sin EQ |
| `textoPerfilGuardado(id)` | Nombre y texto de un perfil guardado en la app (para subirlo a la cuenta) |
| `estadoApp()` | Estado del EQ del sistema: perfiles guardados, cuál suena, su preamp (`preampDb`), si está encendido, salida actual, perfil de cada salida y opciones |
| `alCambiarEstadoApp(callback)` | Avisa cada cambio de ese estado (desde la ventana, la bandeja, el atajo o un cambio de salida). Devuelve la función para dejar de escuchar |
| `usarPerfilGuardado(id)` | Hace sonar un perfil guardado (`null` = sin EQ) |
| `encenderEq(encendido)` | Enciende o apaga el EQ que suena |
| `borrarPerfilGuardado(id)` | Borra un perfil guardado |
| `asignarPerfilASalida(salida, id)` | Asocia un perfil a una salida de audio (`null` = sin EQ) |
| `configurarApp(opciones)` | Cambia `eqAutomatico`, `atajo` (encender y apagar) o `arrancarConSistema` |
| `obtenerEstadoDac()` | Frecuencia de la salida predeterminada y buffer; `bits` y `exclusivo` son `null` (no se pueden saber sin un driver propio) |
| `preferencias.leer()` | Todas las preferencias, por sección |
| `preferencias.cambiar(ruta, valor)` | Cambia una preferencia (`"seccion.clave"`). Rechaza las rutas que no existen y los valores que no corresponden |
| `preferencias.restablecer(seccion?)` | Vuelve una sección, o todas, a los valores iniciales |
| `preferencias.alCambiar(callback)` | Avisa cada cambio de las preferencias. Devuelve la función para dejar de escuchar |
| `preferencias.exportar()` / `importar()` | Guarda todas las preferencias en un archivo o las trae de uno. El archivo se elige con el diálogo del sistema (la ventana nunca pasa una ruta). Al importar se valida entero, con tope de 256 KB: cambia lo que trae con un valor válido y deja lo demás. Devuelven `false` si se canceló |
| `sistema.info()` | Versión de la app, de Electron y de Chromium, carpeta de datos, carpeta de registros y servidor en uso |
| `sistema.abrirCarpeta(cual)` | Abre la carpeta de `'datos'` o la de `'registros'` (rutas fijas) |
| `sistema.reiniciar()` | Reinicia la app (para aplicar un servidor nuevo) |
| `ventana.abrirMini()` / `cerrarMini()` | Abre o cierra la mini ventana |
| `ventana.mostrarPrincipal()` | Trae al frente la ventana principal (desde la mini ventana) |
| `sistema.primerArranque(hecho)` | Marca los primeros pasos como hechos, o los vuelve a ofrecer con `false` |
| `sistema.abrirConfigurador()` | Abre el programa de Equalizer APO donde se eligen las salidas (Device Selector o Configurator). La ruta sale del registro de Windows; de la ventana no llega nada |
| `ventana.tema(colores)` | Avisa los colores del tema activo (`fondo` y `texto`, en `#rrggbb`): la app pinta con ellos el fondo de la ventana y los botones de la barra de título, y los recuerda |
| `diagnostico.informarError(informe)` | Deja un error de la ventana en el registro local |

`frontend/src/plataforma/useEstadoApp.ts` es el hook que usa la interfaz: pide el estado y se actualiza solo con cada aviso.

## La ventana y la navegación

El código propio de la disposición de escritorio está en `frontend/src/escritorio/` y se carga aparte: la web no lo descarga. Usa los mismos datos, secciones y modales que el dashboard web; solo cambia cómo se acomodan.

### Ventana sin marco
- La ventana no tiene el marco ni el menú del sistema (`titleBarStyle: 'hidden'`). La **barra de título** la dibuja la app (`BarraTitulo.tsx`): sirve para arrastrar la ventana y muestra el logo, la pantalla actual, si el servidor responde y el selector de tema.
- Los botones de minimizar, maximizar y cerrar los dibuja **el sistema** encima de esa barra (`titleBarOverlay`), con los colores del tema. Así se conservan los diseños de acople de Windows 11 y la accesibilidad. La barra les deja el lugar libre con las variables `titlebar-area-*` que informa la ventana.
- Al cambiar de tema, la interfaz avisa los colores (`ventana.tema`) y la app repinta los botones y el fondo de la ventana.
- El título de la ventana (barra de tareas y Alt+Tab) es el de la pantalla actual: "Inicio · MixxMatch".

### Tamaño, posición y tema recordados
`estadoVentana.js` decide cómo abre la ventana a partir de lo guardado y de las pantallas conectadas:

- Vuelve al mismo lugar, con el mismo tamaño y maximizada si lo estaba.
- Si la pantalla donde estaba ya no está conectada, abre centrada en la principal. Si no entra, se achica y se corre lo justo para quedar entera.
- La primera vez abre de 1440 × 900; si la pantalla es más chica, abre maximizada.
- Abre con el color de fondo del último tema y se muestra recién cuando la página ya pintó con ese tema, así no hay destello blanco. Si ese aviso no llega, se muestra igual un momento después de cargar.

### Barra lateral, Inicio y Mi cadena
- **Barra lateral** (`BarraLateral.tsx`): reemplaza a las pestañas de la web. Las secciones salen del mismo registro que la web (`pages/dashboard/secciones.ts`), agrupadas, y cada vista de Ajustar sonido es un ítem más. Abajo están el Recomendador y la cuenta. Se pliega a solo íconos.
- **Inicio** (`InicioEscritorio.tsx`): la primera pantalla. Muestra en vivo la salida de audio, el perfil que suena con su preamp, el interruptor del EQ, los tres chequeos de Equalizer APO (instalado, puesto en la salida actual, incluido en su configuración), los últimos perfiles para cambiar con un clic y los pasos pendientes. Se actualiza sola cuando el cambio viene de la bandeja, del atajo o de enchufar otro auricular.
- **Mi cadena** (`PanelCadena.tsx`): la cadena activa y el inventario, en un panel a la derecha que se abre y se cierra. Usa las mismas piezas que la barra lateral de la web.
- La sección sigue en la URL (`?tab=` y `?vista=`), igual que en la web: los links son los mismos y el botón "atrás" funciona.
- La app recuerda si la barra quedó plegada y si Mi cadena quedó abierta.
- **Ventana angosta:** por debajo de 1240 px la barra lateral queda en solo íconos, y por debajo de 1400 px Mi cadena se abre por encima del contenido en lugar de correrlo. El contenido nunca queda apretado.

### Mini ventana
Una segunda ventana (`/mini`, `MiniVentana.tsx`) de 340 × 172, sin marco, siempre visible y fuera de la barra de tareas: la salida actual, el perfil que suena con su preamp, las flechas para pasar al perfil anterior o siguiente, la lista de perfiles, el interruptor para comparar, volver a la app y cerrarla. Toda la ventana sirve para arrastrarla y recuerda su lugar; la primera vez abre abajo a la derecha. Se abre desde el Inicio, la paleta de comandos, el menú del ícono de la bandeja o su atajo global. El estado se publica a todas las ventanas, así que las dos se actualizan juntas.

### Primeros pasos
La primera vez que se abre la app, sin perfiles guardados, se muestran tres pasos (`/bienvenida`, `PrimerArranque.tsx`):

1. **Equalizer APO:** si está instalado, puesto en la salida actual e incluido en su configuración. Si falta, cómo instalarlo, con el link a su página y "Volver a comprobar"; si está pero no en la salida actual, abre su programa para elegir las salidas.
2. **Tu auricular:** se busca en el catálogo; los que tienen perfil oficial o medición aparecen primero y marcados.
3. **Tu perfil:** el oficial del auricular (prefiere oratory1990, después AutoEQ) o, si no tiene, un AutoEQ calculado con su medición hacia la curva objetivo de su forma. Se ve la curva y se aplica a todo el sistema; queda guardado en la app.

Se puede omitir en cualquier momento y volver a ver desde Configuración › General. No se ofrece a quien ya tiene perfiles guardados ni en un sistema sin motor de EQ.

### Sin conexión
Sin el servidor de MixxMatch la app sigue andando:
- El Inicio, el EQ del sistema, la mini ventana, los perfiles guardados y Configuración son locales.
- El catálogo, las curvas, las mediciones y lo de la cuenta se ven como estaban la última vez que se cargaron (`services/cache.ts`). La barra de título dice "Sin conexión · datos del …".
- Lo que se guarda en la cuenta falla con un mensaje claro. No hay una cola de cambios pendientes.

### Paleta de comandos y atajos de la app
`Ctrl+K` (o el buscador de la barra de título) abre la paleta: ir a una sección o a un ajuste, cambiar el tema, ver un equipo en el catálogo, encender o apagar el EQ, cambiar de perfil, abrir la mini ventana o el Recomendador. Además: `Ctrl+,` abre Configuración, `Ctrl+B` pliega la barra lateral y `Ctrl+1` a `Ctrl+9` van a cada sección. En macOS, Cmd en lugar de Ctrl.

### Clic derecho
Como la app no tiene el menú de Electron, `menuContextual.js` arma el del clic derecho: cortar, copiar, pegar y seleccionar todo en los campos de texto, y copiar cuando hay texto seleccionado.

### Sin cuenta
En la app de escritorio `/dashboard` no exige sesión. Sin cuenta funcionan el Inicio, el EQ del sistema, el catálogo, las curvas y los perfiles oficiales; el inventario, los setups y los perfiles propios piden iniciar sesión. La raíz (`/`) lleva directo a la app, y desde las pantallas de acceso se vuelve con "Volver a la app". En la web no cambia nada: `/dashboard` sigue pidiendo sesión.

## EQ del sistema

### Perfiles guardados en la app
Cada vez que se toca **Aplicar al sistema**, el perfil queda guardado en la app con su nombre. Si ya había uno con el mismo nombre (sin importar mayúsculas), se actualiza. Así se puede elegir después desde la bandeja o desde la vista EQ del sistema, sin abrir el perfil. Se guardan hasta 30; si hay más, se descartan los más viejos que no suenan ni están asociados a una salida.

### EQ automático por salida
La **salida de audio** es el dispositivo por el que suena Windows: un auricular, un DAC USB, los parlantes. Cada una se reconoce por su **ID fijo de Windows**, así que renombrarla o tener dos con el mismo nombre no confunde al EQ automático.

- Lo que se elige mientras suena una salida (aplicar un perfil, elegir otro o dejarla sin EQ) queda asociado a esa salida.
- Al cambiar la salida predeterminada de Windows, suena el perfil asociado a la nueva. Si no tiene, por defecto no suena ninguno: un EQ es de un auricular y no tiene sentido en otro. En Configuración › Audio y EQ se puede elegir que siga lo que venía sonando o que suene un perfil por defecto.
- Al activar la opción, lo que suena en ese momento queda asociado a la salida actual, así no cambia nada de golpe.
- Las asociaciones también se pueden ver y cambiar a mano, incluso para salidas desconectadas.
- Funciona mientras la app está abierta, aunque sea oculta en la bandeja. Con la app cerrada, Equalizer APO sigue aplicando el último EQ.
- Equalizer APO tiene que estar instalado en cada salida (se elige en su Configurator) para que el EQ suene en ella. La app avisa en las salidas que no lo tienen.

### Cómo se detectan las salidas
**En Windows, con el ayudante nativo** (`nativo/MixxMatchAudio.exe`). Es un programa chico en C# que la app abre en segundo plano, sin ventana:

- Usa la API **Core Audio** de Windows (`IMMDeviceEnumerator`): la salida predeterminada (rol *consola*) y las activas, cada una con su **ID fijo**, su nombre y su **tipo** ("form factor": auriculares, auricular con micrófono, parlantes, línea, digital, HDMI…). El tipo es el que informa el fabricante: muchos DAC USB se presentan como parlantes.
- **Avisa al momento** cualquier cambio (`IMMNotificationClient`): otra salida predeterminada, un dispositivo conectado o desconectado. Junta los avisos seguidos (250 ms) y solo informa si algo cambió.
- **Equalizer APO por salida:** busca en el registro los efectos de audio registrados como Equalizer APO (`HKLM\SOFTWARE\Classes\AudioEngine\AudioProcessingObjects`) y se fija si cada salida los tiene en su clave `FxProperties`. Solo lee el registro.
- Escribe una línea JSON por estado y termina cuando la app se cierra. No necesita permisos de administrador.
- Si se cierra solo, la app lo vuelve a abrir (hasta 3 veces seguidas); si sigue fallando, pasa al respaldo.

Ejemplo de línea:

```json
{"tipo":"estado","predeterminada":"{0.0.0.00000000}.{…}","apoInstalado":true,"salidas":[{"id":"{0.0.0.00000000}.{…}","nombre":"Auriculares (USB DAC)","factorForma":3,"apo":true}]}
```

**Respaldo, con Chromium** (sin el ayudante, o fuera de Windows): `preload.js` lee las salidas con `navigator.mediaDevices.enumerateDevices()` al cargar, cuando Chromium avisa un cambio de dispositivos y cada 2 segundos. Chromium agrega una entrada virtual `default` llamada "Predeterminado - *nombre real*", con el prefijo en el idioma del sistema; `salidaDeAudio.js` busca la salida real cuyo nombre completa ese texto. Acá no hay ID fijo (se usa el nombre), ni tipo, ni estado de Equalizer APO.

Las asociaciones guardadas con el nombre (por el respaldo o por versiones anteriores) se reconocen igual y pasan al ID fijo la primera vez que el ayudante ve esa salida.

**El ayudante se compila** con el compilador de C# de .NET Framework 4 que ya trae Windows (`npm run nativo`, también desde WSL), así que no hace falta instalar nada. `npm run dist:win` lo compila y lo incluye en el zip (`resources/nativo/`).

### Encendido y apagado (comparar)
Apagar el EQ deja **solo el preamp**, sin filtros. Así la comparación con y sin EQ es al mismo volumen: si no, la versión sin EQ sonaría más fuerte y parecería mejor. Para dejar el sistema realmente sin EQ se elige **Sin EQ**.

### Ícono en la bandeja (Windows)
- Rosa cuando suena un EQ, gris cuando está apagado o no hay ninguno. Al pasar el mouse dice qué suena.
- **Clic:** abre la ventana. **Clic derecho:** lo que suena y la salida actual, *EQ encendido*, *Perfil* (sin EQ o cualquier perfil guardado), *EQ automático por salida*, *Arrancar con Windows*, *Mini ventana*, *Abrir MixxMatch* y *Salir*.
- Cerrar la ventana la oculta: el EQ automático y el atajo siguen andando. La primera vez aparece un aviso. Para cerrar la app, **Salir** en el menú del ícono. Al apagar o cerrar la sesión de Windows, la app se cierra sola.
- El ícono actual es genérico (`recursos/bandeja.png` y `bandeja-apagada.png`, con su versión `@2x`); se reemplaza cambiando esos archivos.

### Atajos globales
Funcionan desde cualquier programa, aunque la app esté en la bandeja. Hay cinco acciones: **encender y apagar el EQ** (`Ctrl+Alt+F9` al inicio), **perfil siguiente**, **perfil anterior**, **mostrar MixxMatch** y **abrir o cerrar la mini ventana** (sin atajo al inicio). Se eligen en Configuración › Atajos apretando la combinación.

`atajos.js` decide cuáles se aceptan:
- Tienen que llevar Ctrl, Alt o Shift.
- `Ctrl+Alt` con una letra o un número se rechaza: en muchos teclados equivale a `AltGr` y taparía caracteres como `€` o `@`.
- Con una letra, un número o una tecla de navegación hacen falta dos modificadores; con uno solo taparía atajos de casi todos los programas (`Ctrl+C`).
- Se rechazan las combinaciones de Windows (`Alt+F4`, `Ctrl+Alt+Delete`…).
- Dos acciones no pueden compartir atajo.

Si otro programa ya usa un atajo, Windows no deja registrarlo: la app lo marca en Configuración (`atajosFallidos` en el estado).

### Arrancar con Windows
Solo en la app empaquetada para Windows. Registra MixxMatch para que arranque al iniciar sesión, **oculta en la bandeja** (argumento `--oculta`; se puede desactivar en Configuración › General) y con el último EQ. Como el zip es portable, el registro apunta a la carpeta donde está `MixxMatch.exe`: si se mueve la carpeta, hay que desactivar la opción y volver a activarla.

### Dónde se guarda
En `ajustes-escritorio.json`, dentro de la carpeta de datos de la app (en Windows, `%APPDATA%\MixxMatch`). El archivo tiene `version` y tres partes:

| Parte | Contenido |
|---|---|
| `eq` | Los perfiles guardados con su texto de EQ, cuál suena, si está encendido y el perfil de cada salida |
| `preferencias` | Lo que elige el usuario, por sección (ver [Preferencias](#preferencias)) |
| `interno` | Lo que la app anota para sí: que ya mostró el aviso de la bandeja y los primeros pasos (`primerArranqueHecho`), dónde estaban la ventana (`ventana`) y la mini ventana (`mini`) y con qué colores abrir (`tema`) |

- Lo que no tiene la forma esperada se descarta al leerlo.
- Un archivo de la versión anterior (sin `version`, todo en un solo nivel) se convierte al abrir la app, sin perder nada, y queda una copia al lado: `ajustes-escritorio.v1.json`.
- De un archivo dañado queda la copia `ajustes-escritorio.invalido.json` y la app arranca con los valores iniciales. De uno de una versión más nueva queda la copia `ajustes-escritorio.v<N>.json`.
- El archivo tiene un solo escritor (`crearAlmacen`): el EQ del sistema y las preferencias guardan cada uno su parte, y las escrituras van de a una.
- Si Equalizer APO no deja escribir, nada cambia y el error se muestra en la app.

## Preferencias

`escritorio/preferencias.js` define el esquema: cada preferencia declara su tipo, sus opciones y su valor inicial. Solo existen las claves del esquema; lo que llega de la ventana se valida contra él, y lo que se lee del disco y no sirve vuelve al valor inicial.

Tipos: `booleano`, `opcion` (una de una lista), `numero` (rango y paso), `texto`, `atajo` (ver [Atajos globales](#atajos-globales)) y `url` (dirección `http(s)` de un servidor, sin ruta ni usuario).

| Preferencia | Valores | Inicial |
|---|---|---|
| `general.seccionInicial` | `predeterminada` o una sección | `predeterminada` |
| `general.alCerrar` | `bandeja` o `salir` | `bandeja` |
| `general.iniciarOculta` | Al arrancar con Windows, abrir oculta | `true` |
| `general.confirmarSalir` | Preguntar antes de salir | `false` |
| `apariencia.tema` | `sistema` o uno de los ocho temas | `sistema` |
| `apariencia.escala` | 80 a 150, de a 10 (%) | `100` |
| `apariencia.densidad` | `comoda` o `compacta` | `comoda` |
| `apariencia.movimiento` | `sistema`, `reducir` o `completo` | `sistema` |
| `apariencia.barraPlegada` | Barra lateral en solo íconos | `false` |
| `graficos.rejilla`, `graficos.grosor`, `graficos.suavizado` | Cómo se dibujan las curvas | `true`, `normal`, `0` |
| `audio.splObjetivo`, `audio.gananciaMaxAutoEq`, `audio.formatoExportacion` | Valores con los que arrancan Sinergia, AutoEQ y la exportación | `110`, `12`, `apo` |
| `audio.eqAutomatico` | `true` o `false` | `true` |
| `audio.salidaSinPerfil` | `nada`, `mantener` o `porDefecto` | `nada` |
| `audio.perfilPorDefecto` | Id de un perfil guardado, o `null` | `null` |
| `atajos.alternarEq` | Atajo o `null` | `Ctrl+Alt+F9` |
| `atajos.perfilSiguiente`, `atajos.perfilAnterior`, `atajos.mostrarVentana`, `atajos.miniVentana` | Atajo o `null` | `null` |
| `privacidad.registroLocal` | Anotar los errores en el registro local | `true` |
| `avanzado.apiUrl` | Servidor al que se conecta la app, o `null` (el del build) | `null` |

- Cada cambio se guarda y se aplica al instante: `main.js` registra los atajos, cambia el zoom de la ventana (`apariencia.escala`) o, al activar el EQ automático, asocia lo que suena a la salida actual, y avisa a todas las ventanas y a la bandeja. `configurarApp()` y el menú de la bandeja cambian estas mismas preferencias.
- `avanzado.apiUrl` se aplica al reiniciar: la CSP se arma con esa dirección y la app solo se conecta a ella.
- La pantalla es **Configuración** (`frontend/src/configuracion/`), la misma que en la web. El frontend tiene la lista de ajustes con sus textos (`definicion.ts`) y un test la compara con este esquema para que no se desfasen. Ver [Componentes del frontend](componentes-del-frontend.md#configuración-srcconfiguracion).

## Registro local de errores

`escritorio/registro.js` anota los errores y avisos de la app en `registros/mixxmatch.log`, dentro de la carpeta de datos: una línea JSON por entrada (`t`, `nivel`, `origen`, `mensaje` y, si hay, `detalle`). **Nada sale de la PC.**

- Se puede desactivar en Configuración › Privacidad (`privacidad.registroLocal`).
- Anota los errores del proceso principal, los de la ventana (pantallas que fallan y errores que nadie atajó), los del ayudante de audio, los del puente y lo que pasó con los ajustes al abrir.
- Antes de escribir se sacan la carpeta del usuario, los emails y los tokens de sesión. Nunca se anota el texto de un EQ.
- El archivo rota al llegar a 1 MB y se conservan tres (`mixxmatch.log`, `.1.log` y `.2.log`). Hay un tope de 120 entradas por minuto.

## Equalizer APO

[Equalizer APO](https://sourceforge.net/projects/equalizerapo/) es un ecualizador gratuito para Windows que aplica al instante lo que dice su archivo `config.txt`. `escritorio/equalizerApo.js`:

1. **Busca la carpeta config** en el registro (`HKLM\SOFTWARE\EqualizerAPO\ConfigPath`) o en `C:\Program Files\EqualizerAPO\config`. Si no existe, la app explica cómo instalar Equalizer APO.
2. **Valida el texto:** solo acepta líneas `Preamp:`, `Filter N: ON PK|LSC|HSC…` y `GraphicEQ:`, más comentarios, hasta 64 KB. Rechaza cualquier otro comando de Equalizer APO.
3. **Escribe el EQ** en `MixxMatch.txt`, con el nombre del perfil y la fecha. Apagado para comparar, escribe solo el `Preamp:`.
4. **Agrega una sola vez** `Include: MixxMatch.txt` al final de `config.txt`, sin tocar la configuración que el usuario ya tenga.
5. **Sin EQ** deja `MixxMatch.txt` sin filtros (el `Include` queda, sin efecto).

Las escrituras son atómicas (archivo temporal + renombrar). Si Windows no deja escribir, el mensaje explica que hay que abrir el Configurator de Equalizer APO una vez o ejecutar la app como administrador.

## En la interfaz

- **Inicio** (`escritorio/InicioEscritorio.tsx`): el resumen en vivo, ver [La ventana y la navegación](#la-ventana-y-la-navegación).
- **Exportación de EQ** (en Ecualizar y en Probá antes de comprar): el bloque **EQ en todo el sistema** (`EqSistemaPanel.tsx`) aplica o quita el perfil, dice qué suena y a qué salida queda asociado, y lleva a la sección EQ del sistema.
- **EQ del sistema** (`EqSistemaTab.tsx`): lo que suena y la salida actual (con su tipo y un aviso si no tiene Equalizer APO), el interruptor de encendido, el perfil que suena, las opciones (EQ automático, arrancar con Windows y el atajo, que se cambia en Configuración), los perfiles guardados (con sesión, cada uno se puede subir a la cuenta eligiendo su auricular y su nombre: `SubirPerfilACuenta.tsx`) y el perfil de cada salida, con cómo se detectan.

Las tres partes aparecen solo en la app de escritorio.

## Funciones por plataforma

`frontend/src/plataforma/funciones.ts` declara en qué plataformas está cada función. Hoy todas están en la web y en la app, salvo las que necesitan acceso nativo, que son solo de escritorio: **Inicio**, **Mini ventana**, **Primer arranque**, **Aplicar el EQ al sistema**, **EQ automático por salida**, **Bandeja del sistema** y **Atajo para comparar**. Para reservar otra función para la app se cambia su lista a `['escritorio']`; ver [Componentes del frontend](componentes-del-frontend.md#plataforma-srcplataforma).

## Pruebas

Los tests no tocan la PC: variables de entorno cambian las carpetas y simulan la salida de audio.

| Variable | Uso |
|---|---|
| `MIXXMATCH_APO_CONFIG` | Carpeta config de Equalizer APO |
| `MIXXMATCH_DATOS_APP` | Carpeta de datos de la app (ajustes, registros, sesión) |
| `MIXXMATCH_SALIDA_PRUEBA` | Archivo que reemplaza la detección de la salida de audio: una línea con el mismo JSON que escribe el ayudante nativo |
| `MIXXMATCH_ARCHIVO_PRUEBA` | Archivo que se usa al exportar e importar ajustes, en lugar de abrir el diálogo del sistema |

Ver [Tests](tests.md).

## Build para Windows

`npm run dist:win` usa electron-builder y genera:

- `escritorio/dist/MixxMatch-1.0.0-win.zip` (x64)
- `escritorio/dist/win-unpacked/` (la misma app sin comprimir)

El build se puede hacer desde WSL (el ayudante se compila con el compilador de Windows a través de `/mnt/c`). Con `signAndEditExecutable: false` no hace falta Wine; por eso el ejecutable no tiene ícono propio ni firma. La ventana y la bandeja sí usan los íconos de `recursos/`.
