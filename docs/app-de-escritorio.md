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
- **Enlaces y archivos:** se abre con enlaces `mixxmatch://` (desde la web, "Abrir en la app") y con archivos de EQ (`.mixxeq` y `.txt`), siempre con vista previa. Ver [Enlaces, archivos y barra de tareas](#enlaces-archivos-y-barra-de-tareas).
- **Avisos y barra de tareas:** avisos de Windows cuando el EQ automático cambia el perfil, lista de saltos con los perfiles recientes y botones en la miniatura.
- **Copiar diagnóstico:** un resumen para pedir ayuda, sin datos personales, que queda en el portapapeles.
- **Instalador y actualizaciones:** instalador por usuario (sin administrador) y actualizaciones con canal estable o beta, con la firma de cada versión verificada antes de descargarla. Ver [Instalador y actualizaciones](#instalador-y-actualizaciones).

## Uso

```bash
cd escritorio
npm install
npm start            # arma el frontend en modo escritorio y abre la app
npm run dist:win     # compila el ayudante de audio y genera el instalador y el zip para Windows x64 (ver Instalador y actualizaciones)
npm run actualizaciones:claves  # crea el par de claves para firmar las versiones (una sola vez)
npm run nativo       # solo compila el ayudante de audio (nativo/bin/MixxMatchAudio.exe)
npm run nativo:probar  # muestra qué detecta el ayudante en esta PC: salidas, formato, volumen y si se pueden cambiar (solo lee)
npm test             # tests del EQ del sistema, ajustes, preferencias, atajos, puente, registro, CSP, ventana, salida de audio, control de audio, bandeja, enlaces, archivos, avisos, barra de tareas, diagnóstico y actualizaciones
```

- **Instalador** (`MixxMatch-Setup-<versión>.exe`): por usuario, sin pedir administrador; se actualiza solo. El **zip** es portable: se descomprime y se abre `MixxMatch.exe`, pero no se actualiza.
- La app usa la misma API que la web (`VITE_API_URL`, por defecto `http://localhost:3000`). El build de escritorio deja esa URL en `config-escritorio.json`, junto al frontend, y la app solo permite conexiones a ella. Sin el backend, el Inicio, el EQ del sistema y los perfiles guardados en la app siguen funcionando; el catálogo, las curvas y lo de la cuenta no se pueden cargar, y la app lo avisa.
- El ejecutable y el instalador no tienen firma de Windows (Authenticode): Windows puede mostrar el aviso de SmartScreen la primera vez. Las actualizaciones llevan una firma propia (ver abajo).
- Se abre una sola instancia: abrirla de nuevo muestra la ventana que ya está, y lo que traiga (un enlace, un archivo o una acción de la lista de saltos) lo atiende esa ventana.

## Cómo funciona

```mermaid
flowchart LR
  subgraph Electron
    M[main.js<br/>proceso principal] -->|protocolo app://mixxmatch| R[Frontend<br/>dist-escritorio]
    P[preload.js] -->|window.mixxmatchEscritorio| R
    R -->|IPC| M
    M <-->|estado y pedidos| A[MixxMatchAudio.exe<br/>ayudante nativo]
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
| `diagnostico.js` | Texto de "Copiar diagnóstico" |
| `actualizaciones.js` | Busca, descarga e instala versiones nuevas con electron-updater |
| `firmaActualizaciones.js` | Firma Ed25519 de los manifiestos de actualización y su verificación |
| `scripts/instalador.js` y `scripts/clavesActualizacion.js` | Arman el instalador y el zip y firman la versión; crean las claves |
| `instalador/installer.nsh` | Lo que el instalador suma a lo de electron-builder: protocolo, "Abrir con" de los `.txt` y limpieza al desinstalar |
| `pruebas/actualizadorSimulado.js` | Actualizador simulado para los tests (no va en la app empaquetada) |
| `argumentos.js` | Lee la línea de comandos con la que se abre la app (lista cerrada) |
| `enlaces.js` | Lee los enlaces `mixxmatch://` (tres formas aceptadas) |
| `archivos.js` | Lee un archivo de EQ que pasó el sistema: extensión, tamaño y codificación |
| `notificaciones.js` | Decide qué avisos mostrar a partir de cada cambio de estado |
| `barraTareas.js` | Lista de saltos y botones de la miniatura de la barra de tareas |
| `nativo/MixxMatchAudio.cs` | Ayudante nativo de Windows (C#): salidas de audio con Core Audio, Equalizer APO por salida, formato, volumen y silencio; atiende pedidos (ver [Dispositivos](#dispositivos)) |
| `nativo/compilar.js` y `nativo/probar.js` | Compilan el ayudante y lo prueban en la PC |
| `nativo/ayudanteSimulado.js` | Ayudante simulado en Node, con el mismo protocolo, para los tests (no va en la app empaquetada) |
| `audioDeWindows.js` | Abre el ayudante, lee lo que informa, le manda pedidos con número y tiempo de espera, y lo reabre si se cierra |
| `controlDeAudio.js` | Pedidos de la sección Dispositivos: los valida contra la lista del ayudante y maneja el formato pendiente de confirmación |
| `eqSistema.js` | Decide qué EQ suena: perfiles guardados, EQ automático por salida y encendido/apagado |
| `ajustes.js` | Lo que la app recuerda entre sesiones (`ajustes-escritorio.json`): versión del archivo, conversión desde la versión anterior y validación al leerlo |
| `preferencias.js` | Esquema y valores de las preferencias del usuario |
| `atajos.js` | Qué atajos globales se aceptan y por qué se rechazan los demás |
| `salidaDeAudio.js` | Traduce lo que informan el ayudante o Chromium a un mismo formato de salida |
| `equalizerApo.js` | Escribe en Equalizer APO |
| `bandeja.js` y `menuBandeja.js` | Ícono de la bandeja y su menú |
| `recursos/` | Íconos de la ventana, de la bandeja y de los botones de la miniatura |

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
| `estadoEqSistema()` | Si Equalizer APO está instalado, en qué carpeta, si `config.txt` ya incluye MixxMatch, si hay un EQ sonando, si su ejemplo de fábrica está activo o ya se desactivó (y la copia de antes) y las otras instrucciones activas que se suman al perfil |
| `aplicarEqSistema(textoApo, nombre?)` | Hace sonar el EQ en todo Windows y lo guarda en la app con su nombre |
| `quitarEqSistema()` | Deja el sistema sin EQ |
| `textoPerfilGuardado(id)` | Nombre y texto de un perfil guardado en la app (para subirlo a la cuenta) |
| `estadoApp()` | Estado del EQ del sistema: perfiles guardados, cuál suena, su preamp (`preampDb`), si está encendido, salidas (con formato, volumen y silencio), perfil de cada salida, opciones y `audio` (qué se puede controlar y el formato que espera confirmación) |
| `alCambiarEstadoApp(callback)` | Avisa cada cambio de ese estado (desde la ventana, la bandeja, el atajo o un cambio de salida). Devuelve la función para dejar de escuchar |
| `usarPerfilGuardado(id)` | Hace sonar un perfil guardado (`null` = sin EQ) |
| `encenderEq(encendido)` | Enciende o apaga el EQ que suena |
| `borrarPerfilGuardado(id)` | Borra un perfil guardado |
| `asignarPerfilASalida(salida, id)` | Asocia un perfil a una salida de audio (`null` = sin EQ) |
| `configurarApp(opciones)` | Cambia `eqAutomatico`, `atajo` (encender y apagar) o `arrancarConSistema` |
| `audio.formatos(id)` | Formatos (frecuencia y bits) que acepta una salida |
| `audio.exclusivo(id)` | Si otro programa tiene la salida en modo exclusivo (`null` = no se sabe) |
| `audio.volumen(id, valor)` / `audio.silenciar(id, silencio)` | Volumen de 0 a 100 y silencio de una salida |
| `audio.predeterminar(id)` | La deja como salida predeterminada de Windows |
| `audio.cambiarFormato(id, hz, bits)` | Cambia el formato en modo compartido; queda pendiente hasta `audio.confirmarFormato()` y, si no se confirma en 10 s (o con `audio.deshacerFormato()`), vuelve al anterior |
| `audio.escanear()` | Vuelve a leer las salidas y Equalizer APO |
| `preferencias.leer()` | Todas las preferencias, por sección |
| `preferencias.cambiar(ruta, valor)` | Cambia una preferencia (`"seccion.clave"`). Rechaza las rutas que no existen y los valores que no corresponden |
| `preferencias.restablecer(seccion?)` | Vuelve una sección, o todas, a los valores iniciales |
| `preferencias.alCambiar(callback)` | Avisa cada cambio de las preferencias. Devuelve la función para dejar de escuchar |
| `preferencias.exportar()` / `importar()` | Guarda todas las preferencias en un archivo o las trae de uno. El archivo se elige con el diálogo del sistema (la ventana nunca pasa una ruta). Al importar se valida entero, con tope de 256 KB: cambia lo que trae con un valor válido y deja lo demás. Devuelven `false` si se canceló |
| `sistema.info()` | Versión de la app, de Electron y de Chromium, carpeta de datos, carpeta de registros, servidor en uso y si arrancó con la aceleración por hardware |
| `sistema.abrirCarpeta(cual)` | Abre la carpeta de `'datos'` o la de `'registros'` (rutas fijas) |
| `sistema.reiniciar()` | Reinicia la app (para aplicar un servidor nuevo) |
| `actualizaciones.buscar()` / `descargar()` / `instalar()` | Busca una versión nueva, descarga la que pasó la verificación de la firma, o cierra la app para instalarla (vuelve a abrir sola). En qué quedó cada paso llega en `estadoApp().actualizaciones` |
| `ventana.abrirMini()` / `cerrarMini()` | Abre o cierra la mini ventana |
| `ventana.mostrarPrincipal()` | Trae al frente la ventana principal (desde la mini ventana) |
| `sistema.primerArranque(hecho)` | Marca los primeros pasos como hechos, o los vuelve a ofrecer con `false` |
| `sistema.abrirConfigurador()` | Abre el programa de Equalizer APO donde se eligen las salidas (Device Selector o Configurator). La ruta sale del registro de Windows; de la ventana no llega nada |
| `sistema.abrirSonido()` | Abre la configuración de sonido de Windows (`ms-settings:sound`, dirección fija) |
| `ventana.tema(colores)` | Avisa los colores del tema activo (`fondo` y `texto`, en `#rrggbb`): la app pinta con ellos el fondo de la ventana y los botones de la barra de título, y los recuerda |
| `diagnostico.informarError(informe)` | Deja un error de la ventana en el registro local |
| `diagnostico.copiar()` | Arma el texto de "Copiar diagnóstico", lo deja en el portapapeles y lo devuelve |
| `abrir.pendientes()` | Los enlaces y archivos que llegaron por el sistema y la ventana todavía no recogió (se entregan una sola vez) |
| `abrir.alHaberPedidos(callback)` | Avisa cuando llega uno nuevo. Devuelve la función para dejar de escuchar |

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
- **Inicio** (`InicioEscritorio.tsx`): la primera pantalla. Muestra en vivo la salida de audio (con su volumen y un aviso si un programa la usa en modo exclusivo), el perfil que suena con su preamp, el interruptor del EQ, los chequeos de Equalizer APO (instalado, puesto en la salida actual, incluido en su configuración y, si está instalado, que nada más se sume al perfil), los últimos perfiles para cambiar con un clic y los pasos pendientes. Se actualiza sola cuando el cambio viene de la bandeja, del atajo o de enchufar otro auricular.
- **Mi cadena** (`PanelCadena.tsx`): la cadena activa y el inventario, en un panel a la derecha que se abre y se cierra. Usa las mismas piezas que la barra lateral de la web. Sin cuenta, la cadena elegida se recuerda en esta PC.
- La sección sigue en la URL (`?tab=` y `?vista=`), igual que en la web: los links son los mismos y el botón "atrás" funciona.
- La app recuerda si la barra quedó plegada y si Mi cadena quedó abierta.
- **Ventana angosta:** por debajo de 1240 px la barra lateral queda en solo íconos, y por debajo de 1400 px Mi cadena se abre por encima del contenido en lugar de correrlo. El contenido nunca queda apretado.

### Mini ventana
Una segunda ventana (`/mini`, `MiniVentana.tsx`) de 340 × 172, sin marco, siempre visible y fuera de la barra de tareas: la salida actual, el perfil que suena con su preamp, las flechas para pasar al perfil anterior o siguiente, la lista de perfiles, el interruptor para comparar, volver a la app y cerrarla. Toda la ventana sirve para arrastrarla y recuerda su lugar; la primera vez abre abajo a la derecha. Se abre desde el Inicio, la paleta de comandos, el menú del ícono de la bandeja o su atajo global. El estado se publica a todas las ventanas, así que las dos se actualizan juntas.

### Primeros pasos
La primera vez que se abre la app, sin perfiles guardados, se muestran tres pasos (`/bienvenida`, `PrimerArranque.tsx`):

1. **Equalizer APO:** si está instalado, puesto en la salida actual e incluido en su configuración. Si falta, cómo instalarlo, con el link a su página y "Volver a comprobar"; si está pero no en la salida actual, abre su programa para elegir las salidas.
2. **Tu auricular:** se busca en el catálogo; los que tienen perfil oficial o medición aparecen primero y marcados. El elegido queda en Mi cadena.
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

- Usa la API **Core Audio** de Windows (`IMMDeviceEnumerator`): la salida predeterminada (rol *consola*) y las activas, cada una con su **ID fijo**, su nombre, su formato (`PKEY_AudioEngine_DeviceFormat`), su volumen y silencio (`IAudioEndpointVolume`) y su **tipo** ("form factor": auriculares, auricular con micrófono, parlantes, línea, digital, HDMI…). El tipo es el que informa el fabricante: muchos DAC USB se presentan como parlantes.
- **Avisa al momento** cualquier cambio (`IMMNotificationClient` y los avisos de volumen de cada salida): otra salida predeterminada, un dispositivo conectado o desconectado, otro formato, otro volumen. Junta los avisos seguidos (250 ms) y solo informa si algo cambió.
- **Equalizer APO por salida:** busca en el registro los efectos de audio registrados como Equalizer APO (`HKLM\SOFTWARE\Classes\AudioEngine\AudioProcessingObjects`) y se fija si cada salida los tiene en su clave `FxProperties`. Solo lee el registro.
- Escribe una línea JSON por estado, atiende los pedidos de la sección [Dispositivos](#dispositivos) y termina cuando la app se cierra. No necesita permisos de administrador.
- Si se cierra solo, la app lo vuelve a abrir (hasta 3 veces seguidas); si sigue fallando, pasa al respaldo.

Ejemplo de línea:

```json
{"tipo":"estado","predeterminada":"{0.0.0.00000000}.{…}","apoInstalado":true,"cambios":true,"motivoCambios":null,"salidas":[{"id":"{0.0.0.00000000}.{…}","nombre":"Auriculares (USB DAC)","factorForma":3,"apo":true,"formato":{"hz":48000,"bits":24,"canales":2,"flotante":false},"volumen":40,"silencio":false}]}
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

## Dispositivos

La sección **Dispositivos** (`frontend/src/escritorio/DispositivosTab.tsx`) muestra las salidas de audio de Windows en vivo, con la predeterminada primero:

- Tipo, si tiene Equalizer APO y qué perfil suena con ella (EQ automático).
- **Volumen y silencio**, con aviso cuando cambian desde Windows (las teclas del teclado, el mezclador).
- **Formato** en modo compartido (frecuencia y bits), elegido entre los que acepta la salida.
- **Usar como predeterminada.**
- Equalizer APO (carpeta, en qué salidas está y el botón para abrir su programa), "Volver a escanear" y una guía corta de formato, bit-perfect y EQ.

El Inicio muestra el volumen de la salida actual, y Configuración › Dispositivos tiene la salida predeterminada, Equalizer APO y "Volver a escanear". En la web, la misma pestaña es el **Panel DAC**: lo que el navegador puede ver (frecuencia de mezcla, latencia, canales y, si los da, los nombres de las salidas), el DAC del setup y la misma guía.

### Pedidos al ayudante
La ventana pide por el puente (`audio.*`) y el proceso principal se lo pasa al ayudante por su entrada estándar, una línea por pedido: `<número> <pedido> <datos…>`. El ayudante contesta con una línea `{"tipo":"respuesta","n":<número>,"ok":true,"datos":…}` o `{"ok":false,"error":"…"}`.

| Pedido | Qué hace | API de Windows |
|---|---|---|
| `estado` | Vuelve a escribir el estado | `IMMDeviceEnumerator` |
| `formatos <salida>` | Frecuencias (44,1 a 384 kHz) y bits (16, 24 y 32) que acepta la salida, como los lista el panel de Sonido | `IAudioClient::IsFormatSupported` en modo exclusivo (solo pregunta) |
| `exclusivo <salida>` | Si otro programa la tiene en modo exclusivo | `IAudioClient::Initialize` en modo compartido, sin arrancar, con la sesión oculta del mezclador: Windows contesta `AUDCLNT_E_DEVICE_IN_USE` |
| `volumen <salida> <0-100>` y `silenciar <salida> <0\|1>` | Volumen y silencio | `IAudioEndpointVolume` |
| `predeterminar <salida>` | Salida predeterminada (consola y multimedia) | `IPolicyConfig::SetDefaultEndpoint` (no documentada) |
| `formato <salida> <hz> <bits>` | Formato de la salida y de mezcla, como el panel de Sonido | `IPolicyConfig::SetDeviceFormat` (no documentada) |

- `audioDeWindows.js` solo manda pedidos de esa lista, con datos de caracteres visibles y sin espacios; cada pedido espera su respuesta 8 s y, si el ayudante se cierra, los pendientes fallan con un mensaje claro.
- `controlDeAudio.js` comprueba antes que la salida esté en la última lista del ayudante y que el volumen o el formato estén dentro de las opciones. El ayudante lo vuelve a comprobar: solo acepta salidas que él mismo listó y prueba el formato contra el controlador antes de pedirlo.

### Salida predeterminada y formato: la interfaz no documentada
Windows no tiene una API documentada para cambiar la salida predeterminada ni el formato en modo compartido; lo hace con `IPolicyConfig`, la misma interfaz que usa el panel de Sonido (no pide administrador). Como Microsoft podría cambiarla, hay salvaguardas:

- **Al arrancar**, el ayudante crea la interfaz y lee con ella el formato de mezcla de la salida predeterminada, sin cambiar nada. Si no responde como se espera, el estado dice `cambios: false` con el motivo: esos dos controles quedan deshabilitados, con la explicación y el botón para abrir la configuración de sonido de Windows. El volumen sigue funcionando.
- **El formato nuevo queda pendiente**: arriba de cualquier sección aparece "¿Se escucha bien?" con una cuenta regresiva. Si no se confirma en 10 segundos, vuelve solo al anterior; el foco queda en "Volver al anterior". Mientras espera no se puede pedir otro, y si la app se cierra con un formato sin confirmar, también vuelve.
- Solo se cambia un formato al que se puede volver (PCM entero de la lista); una salida en coma flotante se cambia desde Windows.
- `npm run nativo:probar -- --estricto` falla si la interfaz deja de existir, y lo corre la CI en Windows.

### Modo exclusivo
Cuando un reproductor usa la salida en modo exclusivo (WASAPI exclusivo o ASIO), Windows no pasa el audio por sus efectos y el EQ de MixxMatch no suena. Dispositivos y el Inicio lo avisan: preguntan cada 5 segundos por la salida actual, solo mientras la ventana se ve.

### Al volver de la suspensión
Al volver de la suspensión o desbloquear la PC (`powerMonitor`), la app vuelve a pedir las salidas (los avisos de Windows pudieron perderse), registra de nuevo los atajos globales y, si Equalizer APO no tiene lo que tiene que sonar (alguien vació el archivo o sacó MixxMatch de su configuración), lo vuelve a escribir (`controlador.reaplicar()`) y lo anota en el registro local.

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
| `notificaciones.cambioSalida` | Avisar cada cambio de salida | `false` |
| `notificaciones.perfilAutomatico` | Avisar cuando el EQ automático cambia el perfil | `true` |
| `notificaciones.errores` | Avisar si no se puede aplicar el EQ | `true` |
| `notificaciones.sonido` | Avisos con sonido | `false` |
| `actualizaciones.automaticas` | Buscar y descargar versiones nuevas solas | `true` |
| `actualizaciones.canal` | `estable` o `beta` | `estable` |
| `avanzado.apiUrl` | Servidor al que se conecta la app, o `null` (el del build) | `null` |
| `avanzado.aceleracion` | Usar la placa de video para dibujar la ventana | `true` |

- Cada cambio se guarda y se aplica al instante: `main.js` registra los atajos, cambia el zoom de la ventana (`apariencia.escala`) o, al activar el EQ automático, asocia lo que suena a la salida actual, y avisa a todas las ventanas y a la bandeja. `configurarApp()` y el menú de la bandeja cambian estas mismas preferencias.
- `avanzado.apiUrl` se aplica al reiniciar: la CSP se arma con esa dirección y la app solo se conecta a ella.
- `avanzado.aceleracion` también se aplica al reiniciar: Electron tiene que saberlo antes de abrir cualquier ventana, así que `main.js` la lee del archivo de ajustes al arrancar (`preferenciaAlArrancar` de `ajustes.js`). Configuración avisa que falta reiniciar y lo ofrece.
- La pantalla es **Configuración** (`frontend/src/configuracion/`), la misma que en la web. El frontend tiene la lista de ajustes con sus textos (`definicion.ts`) y un test la compara con este esquema para que no se desfasen. Ver [Componentes del frontend](componentes-del-frontend.md#configuración-srcconfiguracion).

## Enlaces, archivos y barra de tareas

Todo lo que el sistema le pasa a la app llega por la línea de comandos (también a la instancia que ya está abierta, por `second-instance`). `argumentos.js` toma solo esta lista cerrada y descarta lo demás:

| Argumento | Qué hace | Quién lo usa |
|---|---|---|
| `--oculta` | Arranca sin ventana | Arrancar con Windows |
| `--alternar` | Enciende o apaga el EQ, sin mostrar la ventana | Lista de saltos |
| `--perfil=<id>` | Hace sonar un perfil guardado (`ninguno` = sin EQ), sin mostrar la ventana; el id se comprueba contra los perfiles guardados | Lista de saltos |
| `mixxmatch://abrir/…` | Un enlace (ver abajo) | El navegador, "Abrir en la app" |
| Ruta a un `.mixxeq` o `.txt` | Un archivo de EQ | Doble clic, "Abrir con" |

### Enlaces `mixxmatch://`

`enlaces.js` acepta tres formas y descarta cualquier otra (con datos de más, otro dominio o un ID que no es un UUID):

- `mixxmatch://abrir/seccion/<sección>`: una sección de la app (las de "Sección de inicio" más `configuracion`).
- `mixxmatch://abrir/auricular/<id>`: la ficha del auricular en el catálogo.
- `mixxmatch://abrir/perfil/<id>`: un perfil de la cuenta, abierto en Ecualizar (hace falta la sesión de esa cuenta).

**Un enlace nunca aplica nada:** lleva a la pantalla y el usuario decide. El instalador registra el protocolo para el usuario (`HKCU\Software\Classes\mixxmatch`); la copia portable lo registra al arrancar, si no estaba registrado con ese mismo programa. En la web, "Abrir en la app" está en la ficha de cada auricular y en la exportación de un perfil: intenta abrir la app y explica qué hacer si no pasa nada, con un link a la descarga (`/#descargar` en la landing).

### Archivos de EQ

- **`.mixxeq`:** el perfil completo de MixxMatch, un JSON con `formato`, `version`, nombre, auricular (id del catálogo y nombre), preamp y bandas. Se descarga desde la exportación de Ecualizar (web y app).
- **`.txt`:** el texto de Equalizer APO, AutoEQ o squig.link, leído con el importador de siempre. Un GraphicEQ no se abre: no tiene bandas.

Un archivo se abre con doble clic o "Abrir con" (la app), arrastrándolo a la ventana (web y app) o con "Abrir un archivo de EQ…" de la paleta de comandos. El proceso principal solo lee archivos que pasó el sistema (`archivos.js`: extensión de la lista, archivo común, hasta 128 KB, texto en UTF-8, UTF-16 o Latin-1); el frontend los interpreta (`frontend/src/app/pages/dashboard/mixxeq.ts`) y siempre los muestra en una **vista previa** (`VistaPreviaEq.tsx`): curva, bandas y preamp, con "Aplicar al sistema" (si Equalizer APO está listo) y "Guardar en mi cuenta" (con sesión). Con la app instalada, el doble clic en un `.mixxeq` la abre y aparece en "Abrir con" de los `.txt`; con el zip, "Abrir con" funciona eligiendo `MixxMatch.exe`.

### Avisos

`notificaciones.js` compara cada estado nuevo del EQ del sistema con el anterior y decide qué avisar, según Configuración › Notificaciones: el cambio de perfil del EQ automático (sí), cada cambio de salida (no), los errores al aplicar el EQ (sí) y si suenan (no). Con la ventana al frente no se avisa: ya se ve en la app. En Windows el aviso sale por el ícono de la bandeja (funciona sin instalador y respeta el "no molestar"); en otros sistemas, como notificación de Electron. Un clic en el aviso abre la ventana.

### Barra de tareas (Windows)

- **Lista de saltos** (clic derecho en el ícono): "Perfiles recientes" (los cinco usados hace menos tiempo), "Encender o apagar el EQ" y "Sin EQ". Cada ítem abre la app con su argumento, así funciona aunque esté cerrada. Se escribe solo con la app empaquetada y solo cuando cambian los perfiles recientes; si el usuario apagó los elementos recientes de Windows, quedan solo las tareas.
- **Botones de la miniatura:** perfil anterior, encender o apagar y perfil siguiente, con íconos que se leen sobre la barra clara y la oscura.

## Registro local de errores

`escritorio/registro.js` anota los errores y avisos de la app en `registros/mixxmatch.log`, dentro de la carpeta de datos: una línea JSON por entrada (`t`, `nivel`, `origen`, `mensaje` y, si hay, `detalle`). **Nada sale de la PC.**

- Se puede desactivar en Configuración › Privacidad (`privacidad.registroLocal`).
- Anota los errores del proceso principal, los de la ventana (pantallas que fallan y errores que nadie atajó), los del ayudante de audio, los del puente y lo que pasó con los ajustes al abrir.
- Antes de escribir se sacan la carpeta del usuario, los emails y los tokens de sesión. Nunca se anota el texto de un EQ.
- El archivo rota al llegar a 1 MB y se conservan tres (`mixxmatch.log`, `.1.log` y `.2.log`). Hay un tope de 120 entradas por minuto.

### Copiar diagnóstico

Configuración › Avanzado › **Copiar diagnóstico** (`diagnostico.js`) arma un texto para pedir ayuda: versión de la app, de Electron y de Chromium, sistema, aceleración por hardware, Equalizer APO (con el estado de su ejemplo de fábrica y cuántas instrucciones ajenas tiene `config.txt`), cuántos perfiles hay y si suena uno, EQ automático, las salidas con su tipo, formato y volumen, qué se puede controlar, los atajos que fallaron y los últimos 20 errores y avisos del registro. No lleva los nombres ni el texto de los perfiles ni nada de la cuenta, y pasa por el mismo filtro que el registro (carpeta del usuario, emails y tokens). Queda en el portapapeles y se muestra en la pantalla: **nada sale de la PC**.

## Equalizer APO

[Equalizer APO](https://sourceforge.net/projects/equalizerapo/) es un ecualizador gratuito para Windows que aplica al instante lo que dice su archivo `config.txt`. `escritorio/equalizerApo.js`:

1. **Busca la carpeta config** en el registro (`HKLM\SOFTWARE\EqualizerAPO\ConfigPath`) o en `C:\Program Files\EqualizerAPO\config`. Si no existe, la app explica cómo instalar Equalizer APO.
2. **Valida el texto:** solo acepta líneas `Preamp:`, `Filter N: ON PK|LSC|HSC…` y `GraphicEQ:`, más comentarios, hasta 64 KB. Rechaza cualquier otro comando de Equalizer APO.
3. **Escribe el EQ** en `MixxMatch.txt`, con el nombre del perfil y la fecha (hora de 0 a 23). Apagado para comparar, escribe solo el `Preamp:`.
4. **Agrega una sola vez** `Include: MixxMatch.txt` al final de `config.txt`, sin tocar la configuración que el usuario ya tenga.
5. **Desactiva el ejemplo de fábrica.** Equalizer APO se instala con un `config.txt` de ejemplo activo: `Preamp: -6 dB`, `Include: example.txt` (realza los graves) y un `GraphicEQ` plano. Como se sumaría a cada perfil, si `config.txt` tiene solo esas tres líneas (además de las de MixxMatch), al escribir el EQ las comenta con `# Desactivado por MixxMatch (ejemplo de Equalizer APO):`. Antes guarda la configuración en `config.antes-de-MixxMatch.txt`, en la misma carpeta, si esa copia no existe. La comparación no distingue mayúsculas ni espacios.
6. **Informa lo que se suma.** Cualquier otra instrucción activa de `config.txt` no se toca: `estado()` la devuelve en `otrasLineas` (hasta 20). Inicio y los primeros pasos lo muestran en el chequeo "solo", y EQ del sistema lista esas líneas y explica cómo desactivarlas.
7. **Sin EQ** deja `MixxMatch.txt` sin filtros (el `Include` queda, sin efecto).

Las escrituras son atómicas (archivo temporal + renombrar). Si Windows no deja escribir, el mensaje explica que hay que abrir el Configurator de Equalizer APO una vez o ejecutar la app como administrador.

## En la interfaz

- **Inicio** (`escritorio/InicioEscritorio.tsx`): el resumen en vivo, ver [La ventana y la navegación](#la-ventana-y-la-navegación).
- **Exportación de EQ** (en Ecualizar y en Probá antes de comprar): el bloque **EQ en todo el sistema** (`EqSistemaPanel.tsx`) aplica o quita el perfil, dice qué suena y a qué salida queda asociado, y lleva a la sección EQ del sistema.
- **Dispositivos** (`escritorio/DispositivosTab.tsx`): las salidas de audio, ver [Dispositivos](#dispositivos).
- **EQ del sistema** (`EqSistemaTab.tsx`): lo que suena y la salida actual (con su tipo y un aviso si no tiene Equalizer APO), el interruptor de encendido, el perfil que suena, las opciones (EQ automático, arrancar con Windows y el atajo, que se cambia en Configuración), los perfiles guardados (con sesión, cada uno se puede subir a la cuenta eligiendo su auricular y su nombre: `SubirPerfilACuenta.tsx`) y el perfil de cada salida, con cómo se detectan.

Estas partes aparecen solo en la app de escritorio.

## Funciones por plataforma

`frontend/src/plataforma/funciones.ts` declara en qué plataformas está cada función. Hoy todas están en la web y en la app, salvo las que necesitan acceso nativo, que son solo de escritorio: **Inicio**, **Mini ventana**, **Primer arranque**, **Dispositivos**, **Aplicar el EQ al sistema**, **EQ automático por salida**, **Bandeja del sistema**, **Atajo para comparar**, **Enlaces mixxmatch://**, **Avisos de Windows**, **Barra de tareas**, **Copiar diagnóstico** y **Actualizaciones**. El **Panel DAC** y **Abrir en la app** son solo de la web: en la app, la misma pestaña es Dispositivos, y abrir la app desde la app no tiene sentido. **Abrir archivos de EQ** está en las dos. Para reservar otra función para la app se cambia su lista a `['escritorio']`; ver [Componentes del frontend](componentes-del-frontend.md#plataforma-srcplataforma).

## Pruebas

Los tests no tocan la PC: variables de entorno cambian las carpetas y simulan la salida de audio o el ayudante entero.

| Variable | Uso |
|---|---|
| `MIXXMATCH_APO_CONFIG` | Carpeta config de Equalizer APO |
| `MIXXMATCH_DATOS_APP` | Carpeta de datos de la app (ajustes, registros, sesión) |
| `MIXXMATCH_SALIDA_PRUEBA` | Archivo que reemplaza la detección de la salida de audio: una línea con el mismo JSON que escribe el ayudante nativo |
| `MIXXMATCH_ARCHIVO_PRUEBA` | Archivo que se usa al exportar e importar ajustes, en lugar de abrir el diálogo del sistema |
| `MIXXMATCH_AYUDANTE_PRUEBA` | Script que se abre como ayudante de audio (`nativo/ayudanteSimulado.js`). Solo fuera de la app empaquetada |
| `MIXXMATCH_SIMULADO_ARCHIVO` | Estado del ayudante simulado (salidas, formatos que acepta cada una, modo exclusivo y si hay cambios); si el archivo cambia, es como un aviso de Windows |
| `MIXXMATCH_SIMULADO_REGISTRO` | Archivo donde el ayudante simulado anota cada pedido que recibe |
| `MIXXMATCH_AVISOS_PRUEBA` | Archivo donde se anotan los avisos (una línea JSON cada uno) en lugar de mostrarlos |
| `MIXXMATCH_ACTUALIZACIONES_PRUEBA` | Carpeta con los manifiestos e instaladores del actualizador simulado (`pruebas/actualizadorSimulado.js`). Solo fuera de la app empaquetada |
| `MIXXMATCH_ACTUALIZACIONES_CLAVE` | Clave pública con la que se verifican esos manifiestos. Solo fuera de la app empaquetada |

Ver [Tests](tests.md).

## Instalador y actualizaciones

### Armar el instalador

`npm run dist:win` arma el frontend, compila el ayudante y corre `scripts/instalador.js`, que deja en `escritorio/dist/`:

- `MixxMatch-Setup-<versión>.exe`: instalador NSIS por usuario (en `%LOCALAPPDATA%\Programs\mixxmatch`, sin administrador), con accesos directos en el escritorio y en Inicio.
- `MixxMatch-<versión>-win.zip`: la misma app, portable.
- `win-unpacked/`: la app sin comprimir.
- Si se configuró un servidor de actualizaciones, los manifiestos `latest.yml`, `beta.yml` y `alpha.yml` (firmados) y el `.blockmap` del instalador, que se suben al servidor junto con el instalador.

| Variable u opción | Qué hace |
|---|---|
| `MIXXMATCH_ACTUALIZACIONES_URL` | Dirección del servidor de actualizaciones (`https`, o `http` de la misma PC para probar). Sin ella, la app armada no busca actualizaciones |
| `MIXXMATCH_CLAVE_PRIVADA` | Clave para firmar (por defecto `~/.mixxmatch/clave-actualizaciones.pem`). Se comprueba que corresponda a la pública que va dentro de la app |
| `--version <x.y.z[-beta.n]>` | Versión de esta build (una con `-beta` va al canal beta) |
| `--notas "<texto>"` | Notas de la versión, que la app muestra antes de descargarla |
| `--solo-instalador` | Sin el zip |

- **Desde WSL o Linux, sin Wine:** electron-builder edita el ícono y los datos del ejecutable con una biblioteca en JavaScript, y para sacar el desinstalador del instalador el script usa su lector en JavaScript (el que usa en macOS) en lugar de Wine.
- **Lo que registra el instalador** (todo para el usuario, en `HKCU`): la app en "Agregar o quitar programas", el protocolo `mixxmatch://`, la extensión `.mixxeq` y MixxMatch en "Abrir con" de los `.txt`, **sin** quedar como programa predeterminado de los `.txt` (`instalador/installer.nsh`).
- **Al desinstalar** se borra todo eso, más las descargas de las actualizaciones. Los datos del usuario (`%APPDATA%\MixxMatch`) quedan.
- **Dependencias y `npm audit`:** lo que viaja dentro de la app (electron-updater) no tiene avisos; `package.json` fija con `overrides` el `semver` 7 corregido que usan electron-updater y electron-builder. Los avisos que quedan (glob, minimatch y tar dentro de electron-builder 26.18, la última estable) son de las herramientas que arman el instalador en la PC del desarrollador con los archivos propios del proyecto: no llegan al usuario. No se usa `npm audit fix --force`, que bajaría electron-builder a la 24.

### Actualizaciones

Solo la app **instalada** y armada con un servidor de actualizaciones las busca; la portable, la de desarrollo o una sin clave pública lo dicen en Configuración › Acerca de, y la sección Actualizaciones no aparece.

- **Firma propia:** el ejecutable no tiene firma de Windows, así que cada versión lleva una firma Ed25519 del manifiesto (versión, cada archivo con su sha512 y tamaño, y las notas). La app trae la clave pública (`recursos/clave-actualizaciones.pub.pem`) y **verifica la firma antes de descargar**; electron-updater comprueba después que lo descargado tenga ese sha512. Una versión con la firma mal no se descarga y queda en el registro local.
- **Canal:** estable o beta (Configuración › Actualizaciones). Nunca vuelve a una versión anterior.
- **Automáticas** (activadas al principio): busca al rato de abrir y cada 6 horas y descarga sola lo que esté bien firmado. Lo descargado se instala con "Reiniciar y actualizar" (la app vuelve a abrir sola) o al salir de la app (no vuelve a abrir). Cuando una versión queda lista, la app avisa una vez.
- **Sin automáticas:** "Buscar ahora", y "Descargar" cuando aparece una versión.
- Las notas se muestran como texto (sin HTML).

### Claves

`npm run actualizaciones:claves` crea el par de claves Ed25519: la **privada** fuera del repositorio (`~/.mixxmatch/clave-actualizaciones.pem`, solo legible por el usuario; quien la tenga puede publicar versiones) y la **pública** en `recursos/`. No pisa una privada que ya existe, salvo con `--nueva`: las apps instaladas con la pública anterior no aceptarían las versiones firmadas con la nueva. Los `.pem` no se suben a git.
