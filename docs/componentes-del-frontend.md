# Componentes del frontend

## Rutas

| Ruta | Página | Acceso |
|---|---|---|
| `/` | `Landing.tsx` | Pública |
| `/auth` | `Auth.tsx`: iniciar sesión, crear cuenta y "¿Olvidaste tu contraseña?" | Pública |
| `/restablecer` | `Restablecer.tsx`: contraseña nueva con el link del email (`#token=…`) | Pública |
| `/dashboard` | `Dashboard.tsx` (se carga aparte) | Con sesión (`ProtectedRoute`) |
| `/admin` | `Admin.tsx` (se carga aparte) | Solo administradores (`AdminRoute`) |

Todas comparten `RootLayout` (en `routes.tsx`), que aplica el tema, monta el diálogo de confirmación y respeta "reducir movimiento" del sistema. En la app de escritorio, además, van dentro del marco de la ventana, `/` lleva directo a `/dashboard` y `/dashboard` usa la disposición de escritorio sin exigir sesión. Si una ruta falla o no existe, se muestra el aviso de `ErrorPantalla.tsx` en lugar de la pantalla en blanco.

## Páginas

### Landing (`pages/Landing.tsx`)
Presentación pública: portada, funciones, comparación web/escritorio (con lo que tiene cada una de verdad) y descarga de la app, "Sobre mí" (con la ballena en pixel art del desarrollador, `components/BallenaPixel.tsx`, si no hay foto en `FOTO_DESARROLLADOR`) y accesos a la app. La descarga lleva a `VITE_DESCARGA_URL` (solo `https`); sin esa variable, la tarjeta dice que la app para Windows llega pronto. `/#descargar` baja hasta ahí.

| Componente | Qué es |
|---|---|
| `Landing` | La página completa, con el selector de tema |
| `NavLink` | Link del menú superior que baja hasta una sección |
| `FeatureCard` | Tarjeta de una función del programa |
| `ComparisonItem` | Fila de la comparación web / escritorio |
| `Badge` | Etiqueta chica con ícono |

### Acceso (`pages/Auth.tsx` y `pages/Restablecer.tsx`)
| Componente | Qué es |
|---|---|
| `Auth` | Tarjeta con tres modos: login, registro y recuperar (solo email; la confirmación es la misma exista o no la cuenta) |
| `Restablecer` | Lee el token del fragmento de la URL, lo borra de la barra y pide la contraseña nueva dos veces |

### Dashboard (`pages/Dashboard.tsx`)
Disposición de la app con sesión: la barra lateral, el encabezado con las pestañas y el menú del usuario. Los datos y las acciones salen del hook `useDashboard`, que carga el catálogo (con los equipos propios), el inventario, los setups y la cadena activa. La pestaña activa queda en la URL (`?tab=catalog|synergy|ajustar|sources|desktop`; en Ajustar sonido también `&vista=ecualizar|comparar|probar|sistema`, con `sistema` solo en la app de escritorio).

| Componente | Archivo | Qué es |
|---|---|---|
| `useDashboard` | `dashboard/useDashboard.ts` | Hook con los datos y las acciones del dashboard, sin nada de la disposición |
| `useSeccion` y el registro de secciones | `dashboard/secciones.ts` | Pestañas y vistas de Ajustar sonido con la función de plataforma de cada una, y la sección activa según la URL |
| `SeccionActiva` | `dashboard/SeccionActiva.tsx` | Contenido de la pestaña activa; si una sección falla o no se puede descargar, muestra el aviso en su lugar |
| `ModalesDashboard` | `dashboard/ModalesDashboard.tsx` | Recomendador, Mis setups, equipo propio y Mi Cuenta, más `AperturaEq` |
| `AperturaEq` | `dashboard/AperturaEq.tsx` | Archivos de EQ arrastrados a la ventana o elegidos desde la paleta (web y app) y, en la app, los enlaces `mixxmatch://` y archivos que llegan por el sistema: lleva a la sección, a la ficha o al perfil, o abre la vista previa |
| `VistaPreviaEq` | `dashboard/VistaPreviaEq.tsx` | Vista previa de un EQ abierto desde un archivo: curva, bandas y preamp, con "Aplicar al sistema" (app con Equalizer APO) y "Guardar en mi cuenta" (con sesión). Nada se aplica sin confirmar |
| (archivos de EQ) | `dashboard/mixxeq.ts` | Arma y lee el perfil `.mixxeq` y lee los `.txt` de Equalizer APO, AutoEQ y squig.link, con la misma validación que la importación a mano |
| `InventorySidebar` | `dashboard/InventorySidebar.tsx` | Barra lateral: cadena activa (DAC → amplificador → auricular) con diagnóstico, selector de setup, "Mis setups" e inventario |
| `CatalogTab` | `dashboard/CatalogTab.tsx` | Catálogo con búsqueda sin tildes, filtros, orden, paginación, ficha, comparador, inventario y equipos propios. `?equipo=<id>` abre la ficha de ese equipo |
| `FichaEquipo` | `dashboard/FichaEquipo.tsx` | Ficha completa de un equipo, con potencia por carga, mediciones y procedencia; en la web, la de un auricular ofrece "Abrir en la app" |
| `ComparadorEquipos` | `dashboard/FichaEquipo.tsx` | Tabla que compara hasta 3 equipos del mismo tipo, resaltando diferencias |
| `EquipoPropioModal` | `dashboard/EquipoPropioModal.tsx` | Formulario para cargar o editar un auricular o fuente propia |
| `SynergyTab` | `dashboard/SynergyTab.tsx` | Sinergia: auricular, fuente, amplificador opcional y volumen objetivo; resultado y sugerencias |
| `AjustarSonidoTab` | `dashboard/AjustarSonidoTab.tsx` | Selector de las vistas de Ajustar sonido (EQ del sistema solo en la app de escritorio) |
| `ProfilesTab` | `dashboard/ProfilesTab.tsx` | Vista **Ecualizar**: perfiles propios y oficiales, crear, importar, clonar, activar, editar y exportar. `?perfil=<id>` deja elegido ese perfil de la cuenta |
| `AutoEqPanel` | `dashboard/AutoEqPanel.tsx` | Opciones y resultado de AutoEQ; guardar como perfil o reemplazar el actual |
| `ResultadoEqGraph` | `dashboard/ResultadoEqGraph.tsx` | Medición, medición con EQ y target en un gráfico, con el desvío antes y después |
| `PanelAjustesTarget` | `dashboard/ControlesCurvas.tsx` | Controles de graves, agudos e inclinación del target |
| `EscuchaEq` | `dashboard/EscuchaEq.tsx` | Reproduce un archivo local con el EQ (Web Audio), con "Con EQ / Sin EQ" e "Igualar volumen" |
| `CurvesTab` | `dashboard/CurvesTab.tsx` | Vista **Comparar curvas**: uno o dos auriculares contra un target ajustable |
| `ProbarAntesTab` | `dashboard/ProbarAntesTab.tsx` | Vista **Probá antes de comprar**: tu auricular ecualizado para parecerse a otro |
| `EqSistemaTab` | `dashboard/EqSistemaTab.tsx` | Vista **EQ del sistema** (solo app de escritorio): lo que suena y la salida actual, encendido y apagado para comparar, perfiles guardados, perfil de cada salida de audio (con su tipo y si tiene Equalizer APO) y opciones (EQ automático, atajo y arrancar con Windows) |
| `DynamicPEQGraph` | `dashboard/PeqComponents.tsx` | Curva de respuesta del EQ (plana en bypass; en la vista previa, sin la pastilla de estado) |
| `ProfileList` | `dashboard/PeqComponents.tsx` | Lista de perfiles del usuario: elegir, activar y borrar |
| `LiveDpsMonitor` | `dashboard/PeqComponents.tsx` | Faders de cada banda, bypass y guardar cambios |
| `ExportPeqPanel` | `dashboard/PeqComponents.tsx` | Exportación por app de destino (copiar o descargar `.txt`), el perfil completo `.mixxeq` y, en la web, "Abrir en la app" |
| `EqSistemaPanel` | `dashboard/EqSistemaPanel.tsx` | Solo en la app de escritorio: aplicar o quitar el EQ en todo el sistema (al aplicarlo queda guardado en la app) |
| `SourcesTab` | `dashboard/SourcesTab.tsx` | Fuentes Hi-Res: guía de servicios de streaming de alta resolución |
| `PanelDacTab` | `dashboard/PanelDacTab.tsx` y `panelDac.ts` | Panel DAC de la web: frecuencia de mezcla, latencia, canales y salidas que informa el navegador, el DAC del setup y una guía de bit-perfect. En la app de escritorio la misma pestaña es Dispositivos |
| `WizardModal` | `dashboard/WizardModal.tsx` | Recomendador de tres pasos: géneros, firma y forma, dónde escucha |
| `SetupsModal` | `dashboard/SetupsModal.tsx` | Mis setups: crear con la cadena actual, usar, renombrar, ambiente, guardar la cadena y borrar |
| `AccountModal` | `dashboard/AccountModal.tsx` | Mi Cuenta, con `SeccionPerfil`, `SeccionPreferencias` y `SeccionSeguridad` |

### Administración (`pages/Admin.tsx`)
La sección activa queda en la URL (`/admin?seccion=…`).

| Componente | Archivo | Qué es |
|---|---|---|
| `Admin` | `Admin.tsx` | Resumen con conteos y pestañas de las secciones |
| `GestorEquipos` | `admin/GestorEquipos.tsx` | Buscar, crear, editar (solo los campos cambiados) y borrar auriculares o fuentes |
| `GestorPerfiles` | `admin/GestorPerfiles.tsx` | Perfiles de EQ oficiales de un auricular: ver, crear, editar y borrar |
| `GestorCurvas` | `admin/GestorCurvas.tsx` | Curvas objetivo: lista, detalle y alta pegando puntos o JSON |
| `EquiposPropiosAdmin` | `admin/EquiposPropiosAdmin.tsx` | Equipos propios que cargaron varios usuarios (sin datos personales) |
| `ExploradorApi` | `admin/ExploradorApi.tsx` | Lista de endpoints con permiso y uso; ejecuta cualquiera y muestra la respuesta |
| `Tarjeta`, `Titulo` | `admin/ui.tsx` | Piezas visuales compartidas del panel |
| (campos) | `admin/campos.ts` | Campos de los formularios, iguales a los que acepta el backend |

El explorador avisa que POST, PUT y DELETE cambian datos reales, no deja borrar cuentas (para eso está Mi Cuenta) y no envía pedidos con parámetros sin completar.

## Componentes generales (`app/components/`)

| Componente | Qué es |
|---|---|
| `ProtectedRoute` | Muestra la página solo con sesión; si no, va a `/auth` |
| `AdminRoute` | Muestra la página solo a administradores; si no, va al dashboard |
| `ThemeProvider` / `useTheme` | Temas visuales: aplica las variables `--c-*` del tema elegido en los ajustes (`apariencia.tema`); con "Seguir al sistema" usa el claro o el oscuro |
| `ImageWithFallback` | `<img>` que muestra un ícono si la imagen no carga |
| `LimiteDeError` y `ErrorDeRuta` (`ErrorPantalla.tsx`) | Aviso cuando una parte de la pantalla falla o una sección no se puede descargar (el resto sigue andando), y aviso del router para rutas que fallan o no existen. En la app de escritorio el error queda en el registro local |
| `errores.ts` | Texto del aviso según el error y resumen que se guarda en el registro |
| `EstadoVacio`, `Esqueleto`, `EsqueletoSeccion` y `Aviso` (`Estados.tsx`) | Tarjeta para cuando no hay nada que mostrar (con el camino para seguir), bloques que ocupan el lugar de una sección mientras se descarga y franja de atención o de error |
| `confirmar()` y `AnfitrionConfirmar` (`Confirmar.tsx`) | Diálogo de confirmación con la estética de la app, en lugar del `window.confirm` del navegador. `confirmar({ titulo, detalle, … })` devuelve una promesa; el foco arranca en "Cancelar" y Escape cancela |
| `Interruptor` | Interruptor de encendido y apagado (`role="switch"`) |
| `BallenaPixel` | La ballena en pixel art del desarrollador (31 × 15 píxeles, en SVG), para la sección "Sobre mí" de la landing |
| `Pestanas` y `propsDePanel` (`Pestanas.tsx`) | Lista de pestañas accesible con el aspecto que le pasa cada pantalla: cada pestaña dice qué panel controla, solo la elegida entra en el recorrido con Tab, y las flechas, Inicio y Fin pasan a otra y la eligen. La usan el dashboard, Ajustar sonido, Mi cuenta y la administración |
| `useMenuDesplegable`, `useFocoAtrapado` e `indiceConTecla` (`teclado.ts`) | Teclado de los menús desplegables (el foco arranca en el ítem marcado o en el primero, flechas para recorrerlo, Escape lo cierra y vuelve al botón) y de los paneles que se abren encima (el foco entra, Tab da la vuelta adentro, Escape cierra y el foco vuelve). Los usan el menú del usuario, el de temas de la landing y "Mi cadena" en el celular |
| `AbrirEnLaApp` | Solo en la web: botón que abre la app de escritorio con un enlace `mixxmatch://` y, después del clic, explica qué hacer si no se abrió (link a la descarga) |
| `AvisoDatosGuardados` | En la web, avisa una vez cuando, sin conexión, se muestran datos guardados y de qué fecha son |
| `ui/*` | Componentes base generados (shadcn/ui) |

## Plataforma (`src/plataforma/`)

| Archivo | Qué es |
|---|---|
| `plataforma.ts` | `plataformaActual()` (web o escritorio), `puenteEscritorio()` y el contrato `PuenteEscritorio`, con las capacidades del sistema, las preferencias y el diagnóstico |
| `funciones.ts` | Registro de funciones con las plataformas donde está cada una, y `funcionDisponible()` |
| `SoloEn.tsx` | `<SoloEn funcion="…">`: muestra su contenido solo si la función está disponible |
| `useEstadoApp.ts` | Hook con el estado del EQ del sistema de la app de escritorio; se actualiza solo con cada cambio (ventana, bandeja, atajo o salida de audio) y comparte el último estado entre pantallas. En la web devuelve `null` |
| `salidas.ts` | Nombres de los tipos de salida de audio, a qué salida pertenece un perfil asociado y `useAccionNativa` (ejecuta una acción del puente y avisa si falla) |
| `enlaces.ts` | Arma los enlaces `mixxmatch://abrir/…` (misma lista de secciones que la app; un test las compara) y los abre desde la web |

Para que una función quede solo en la app de escritorio se cambia su lista a `['escritorio']` en `funciones.ts`: la pestaña o el botón desaparecen de la web y, si alguien llega por URL, se muestra el aviso "Disponible en la app de escritorio". Hoy son exclusivas de escritorio el Inicio, la mini ventana, los primeros pasos, Dispositivos, las del EQ del sistema (aplicarlo, EQ automático por salida, bandeja del sistema y atajo para comparar), los enlaces `mixxmatch://`, los avisos de Windows, la barra de tareas, "Copiar diagnóstico" y las actualizaciones. Son solo de la web el Panel DAC (en la app es Dispositivos) y "Abrir en la app".

## Configuración (`src/configuracion/`)

La pantalla de ajustes, en la web (`/configuracion`, desde el menú del usuario) y en la app de escritorio (ítem de la barra lateral). Solo muestra lo que existe en cada plataforma. Cada cambio se guarda y se aplica al instante.

| Archivo | Qué es |
|---|---|
| `definicion.ts` | Todos los ajustes por sección: nombre, ayuda, palabras para el buscador, tipo, valor inicial y plataformas. Valida lo que se guarda en la web. Un test lo compara con `escritorio/preferencias.js` |
| `almacen.ts` | Guarda y avisa los ajustes: en la web, en el almacenamiento local (`mixxmatch_preferencias`); en la app, por el puente nativo, con una copia local para abrir ya con el tema correcto. Migra el tema de versiones anteriores, restablece e importa respaldos |
| `usePreferencias.ts` | `usePreferencia('seccion.clave')` (valor y función para cambiarlo) y `leerPreferencia` (valor inicial de una pantalla) |
| `useApariencia.ts` | Aplica tamaño, densidad y animaciones a toda la app, y da a los gráficos su rejilla y su grosor |
| `atajos.ts` | La misma regla de atajos globales que la app, para avisar mientras se elige, y lectura del atajo desde el teclado |
| `Configuracion.tsx` | La pantalla: secciones, buscador, "Restablecer esta sección", cuenta, respaldo, actualizaciones (solo si la copia de la app las busca) y "Acerca de" |
| `actualizaciones.ts` | Qué dice Configuración › Actualizaciones en cada paso y qué botón ofrece (buscar, descargar o reiniciar y actualizar) |
| `controles.tsx` | La fila de un ajuste y el control de cada tipo: interruptor, lista, selector de tema, deslizador, captura de atajo y servidor |
| `PaginaConfiguracion.tsx` | La página de la web que la contiene |

## Paleta de comandos (`src/comandos/`)

`Ctrl+K` en web y escritorio. El código de la paleta se descarga recién la primera vez que se abre.

| Archivo | Qué es |
|---|---|
| `comandos.ts` | Qué comandos hay según la plataforma y el estado (secciones, ajustes, temas, equipos, EQ del sistema, mini ventana, Recomendador) y cómo se filtran con lo que se escribe |
| `atajosLocales.ts` | Qué tecla hace qué dentro de la app: `Ctrl+K` y `Ctrl+,` en las dos plataformas; `Ctrl+B` y `Ctrl+1…9` solo en la app (en la web son del navegador) |
| `usePaleta.tsx` | Escucha el teclado en todas las pantallas y abre la paleta |
| `PaletaComandos.tsx` | La paleta (con `cmdk`), que ejecuta la acción elegida |

Dónde se usa cada ajuste: el tema en `ThemeProvider`; tamaño, densidad y animaciones en `RootLayout`; la sección de inicio en `dashboard/secciones.ts`; rejilla, grosor y suavizado en los gráficos; el volumen objetivo en Sinergia; la ganancia máxima en AutoEQ; el formato en la exportación de EQ.

## Disposición de escritorio (`src/escritorio/`)

Solo se carga en la app de escritorio. Reutiliza `useDashboard`, `SeccionActiva` y `ModalesDashboard`; lo único propio es cómo se acomoda. Ver [App de escritorio](app-de-escritorio.md#la-ventana-y-la-navegación).

| Archivo | Qué es |
|---|---|
| `MarcoEscritorio.tsx` | Envuelve todas las rutas: barra de título arriba y la pantalla abajo. Pone el título de la ventana y avisa los colores del tema |
| `BarraTitulo.tsx` | Barra de título propia: arrastra la ventana y muestra la pantalla actual, la conexión con el servidor y el selector de tema |
| `ShellEscritorio.tsx` | Disposición de `/dashboard`: barra lateral, sección activa y Mi cadena, según el ancho de la ventana |
| `BarraLateral.tsx` | Secciones agrupadas, Recomendador y cuenta; se pliega a íconos |
| `PanelCadena.tsx` | Cadena activa e inventario, fijo o flotante |
| `InicioEscritorio.tsx` | Inicio en vivo: salida con su volumen y el aviso de modo exclusivo, perfil, preamp, Equalizer APO, últimos perfiles, pasos pendientes y acceso a la mini ventana y a Dispositivos |
| `DispositivosTab.tsx` y `dispositivos.ts` | Dispositivos: las salidas de Windows con su formato, volumen, silencio, Equalizer APO y perfil; cambiar la predeterminada y el formato; Equalizer APO y la guía de bit-perfect. `dispositivos.ts` decide el orden y por qué no se puede cambiar algo |
| `ControlesAudio.tsx` | Control de volumen y silencio, aviso de modo exclusivo y el "¿se escucha bien?" de un formato sin confirmar, que va arriba de cualquier sección |
| `useAudio.ts` | Formatos que acepta cada salida (guardados mientras la app está abierta) y si una salida está en modo exclusivo (pregunta cada 5 s con la ventana visible) |
| `MiniVentana.tsx` | La mini ventana (`/mini`): perfil que suena, anterior y siguiente, comparar y volver a la app |
| `PrimerArranque.tsx` y `primerArranque.ts` | Los primeros pasos (`/bienvenida`) y qué auricular y perfil proponer |
| `navegacion.ts` | Ítems de la barra lateral a partir del registro de secciones, y títulos de cada pantalla |
| `inicio.ts` | Qué muestra el Inicio según el estado: chequeos de Equalizer APO, pasos pendientes, últimos perfiles y texto del preamp |
| `useGuardado.ts` | Lo que se recuerda de la disposición y si la ventana tiene ancho para cada cosa |

## Servicios (`src/services/`)

| Servicio | Endpoints | Qué hace |
|---|---|---|
| `api.ts` | — | `API_URL`, sesión en `localStorage` (`token`, `usuario`) y `apiFetch` (token, errores, 401 → `/auth`, copia para leer sin conexión y mensaje claro si no se puede guardar) |
| `cache.ts` | — | Copia local (IndexedDB) de cada lectura que sale bien. Sin conexión, `apiFetch` devuelve la última copia y `useDatosGuardados` dice de cuándo es; las copias de la cuenta se borran al cerrar la sesión |
| `conexion.ts` | `/health` | Si el servidor responde (`useConexion`): un monitor compartido pregunta cada 30 segundos mientras alguna pantalla lo mira, y cuando vuelve o se corta la red |
| `authService.ts` | `/usuarios/login`, `register`, `logout`, `forgot-password`, `reset-password` | Acceso, sesión y recuperación de contraseña |
| `catalogService.ts` | `/headphones`, `/sources` y sus fichas | Convierte cada equipo en `CatalogItem`. Incluye búsqueda sin tildes, etiquetas y `potenciaEnCarga` |
| `equiposPropiosService.ts` | `/usuarios/:id/equipos` | Equipos propios |
| `inventarioService.ts` | `/usuarios/:id/inventario` | Inventario |
| `setupsService.ts` | `/usuarios/:id/setups` | Setups |
| `peqService.ts` | `/usuarios/:id/custom-configs`, `/headphones/:id/dsp-profiles` | Perfiles propios y oficiales |
| `targetCurvesService.ts` | `/target-curves`, `/headphones/:id/fr-measurements` | Curvas objetivo y mediciones |
| `cuentaService.ts` | `/usuarios/profile`, `update-preferences`, `change-password`, `delete-account` | Mi Cuenta |
| `adminService.ts` | `/admin/*` y cualquier endpoint | Panel de administración y explorador |

## Temas visuales

`ThemeProvider.tsx` define los temas como conjuntos de variables CSS (`--c-bg`, `--c-card-bg`, `--c-primary`, `--c-text`, `--c-border`…). Los componentes las usan con Tailwind, por ejemplo `bg-[var(--c-card-bg)]`.

| id | Nombre | Oscuro |
|---|---|---|
| `light` | Claro | No |
| `dark` | Oscuro | Sí |
| `lily` | Celeste | No |
| `haewon` | Blanco | No |
| `sullyoon` | Azul | Sí |
| `bae` | Amarillo | No |
| `jiwoo` | Magenta | Sí |
| `kyujin` | Rosa | No |

- El tema elegido se guarda en el navegador (`mixxmatch_tema`). La primera vez se usa el claro u oscuro del sistema.
- Los degradados se escriben con `bg-linear-to-*` (Tailwind 4).

## Estado guardado en el navegador

| Clave | Contenido |
|---|---|
| `token`, `usuario` | Sesión |
| `mixxmatch_tema` | Tema elegido |

Todo lo demás (inventario, setups, perfiles, preferencias) vive en la base.
