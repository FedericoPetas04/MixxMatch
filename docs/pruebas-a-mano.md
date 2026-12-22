# Pruebas a mano

Recorrido para probar a mano todo lo que hace MixxMatch antes de publicar una versión. Complementa los [tests automáticos](tests.md): acá se mira lo que un test no ve bien, como si algo se entiende, si se ve prolijo en cada tema, si el sonido cambia de verdad y cómo se comporta Windows.

Cada paso dice qué hacer y, después de la flecha (→), qué tiene que pasar. Las casillas se pueden marcar en el editor o en GitHub. Si algo no da lo esperado, anotá el paso, el tema y la pantalla.

**Tiempo aproximado:** web unas 2 horas; app de escritorio, 1 hora y media más.

---

## 0. Preparación

- [ ] **Base al día:** migraciones aplicadas hasta `008_dac_integrado.sql` ([Base de datos](base-de-datos.md#migraciones)) y catálogo importado: `cd backend && npm run datos:importar` → el reporte dice `agregados_a_mano: 2` (Redragon H510 Zeus-X y Anker Soundcore Space One).
- [ ] **Backend:** `cd backend && npm run dev` → en la consola, `Servidor escuchando en el puerto 3000` y la línea `[EMAIL]` con el estado del correo.
- [ ] **Web:** `cd frontend && npm run dev` → `http://localhost:5173` abre la landing.
- [ ] **Correo:** `cd backend && npm run email:probar -- tu@email.com` → `Listo: se envió un email de prueba`, y el email llega (mirá también spam). Si no está configurado, la recuperación de contraseña se prueba con el link que aparece en la consola del backend.
- [ ] **Cuentas:**
  - una cuenta de prueba nueva, con un email al que tengas acceso (la creás en la sección 1);
  - una cuenta con rol de administrador: `cd backend && npm run crear-admin -- <email>`;
  - una cuenta descartable para probar "Eliminar cuenta".
- [ ] **Navegador:** uno con las herramientas de desarrollo (F12), para el modo celular (375 × 812) y para cortar la conexión. Conviene una ventana privada, así los ajustes empiezan de cero.
- [ ] **Para la app de escritorio:**
  - una PC con Windows 10 u 11;
  - [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) instalado en las salidas que vas a usar (si no está, igual se prueban los primeros pasos sin él):
    - en su Configurator, marcá solo salidas de reproducción: el EQ de MixxMatch suena en todo lo que tenga Equalizer APO, así que en un micrófono te cambiaría la voz;
    - si el Configurator no puede reiniciar el audio (lo frena otro servicio, como el de las luces de ASUS Aura Sync), reiniciá la PC;
    - para probar lo del ejemplo de fábrica, no toques su `config.txt` antes de los primeros pasos;
  - dos salidas de audio, por ejemplo los parlantes y un auricular USB como el Redragon H510 Zeus-X.

---

## 1. Web sin sesión

### Landing (`/`)
- [ ] Carga sin errores → arriba se ve la pastilla "MixxMatch 1.0", el título con degradado y la foto.
- [ ] Menú del encabezado: Inicio, El programa, Web y escritorio y Sobre mí → cada uno baja hasta su sección. La pestaña del navegador dice "MixxMatch", con el ícono de la app.
- [ ] Botón de la paleta (cambiar el tema):
  - con el mouse → aparecen los 8 temas; elegir uno pinta toda la página;
  - con teclado (Tab hasta el botón, Enter) → el foco arranca en el tema puesto, las flechas lo recorren, Escape cierra y el foco vuelve al botón.
- [ ] "Explorar la app web" sin sesión → lleva a `/auth`.
- [ ] "App de escritorio" → baja a la comparación y la tarjeta de la app dice "Muy pronto para Windows 10 y 11". Si `VITE_DESCARGA_URL` está configurada, el botón lleva a esa página.
- [ ] La comparación web/escritorio muestra tachado lo que cada versión no tiene, sin funciones inventadas.
- [ ] "Sobre mí" → la ballena en pixel art dentro del círculo, nítida, en 2 o 3 temas.
- [ ] A 375 px de ancho → nada se sale de la pantalla ni hace aparecer una barra horizontal.
- [ ] A 375 px, el encabezado muestra "Entrar" y el botón de menú → el menú abre las secciones, los temas y "Abrir la app web"; Escape lo cierra y el foco vuelve al botón; elegir una sección lo cierra y baja hasta ella.

### Crear cuenta e iniciar sesión (`/auth`)
- [ ] Tocar "Correo electrónico" o "Contraseña" (las etiquetas) → el cursor va al campo.
- [ ] Debajo del botón dice "Tu contraseña se guarda cifrada".
- [ ] Crear cuenta con:
  - un usuario de 2 letras → no deja;
  - un usuario con espacios → no deja;
  - una contraseña de 7 caracteres → no deja;
  - datos válidos → entra al dashboard.
- [ ] Cerrar sesión (menú del usuario › Cerrar sesión) → vuelve a `/auth`.
- [ ] Entrar con la contraseña equivocada → mensaje de error, sigue en `/auth`.
- [ ] Entrar bien → dashboard.

### Recuperar la contraseña
- [ ] "¿Olvidaste tu contraseña?" con tu email → mensaje "Si el email está registrado, te enviamos un link…".
- [ ] Llega el email "MixxMatch: creá una contraseña nueva", con remitente "MixxMatch", el botón y el aviso de que vence en 30 minutos.
- [ ] Con un email que no está registrado → el mismo mensaje y no llega nada.
- [ ] El link abre `/restablecer`:
  - dos contraseñas distintas → error;
  - iguales → la guarda y deja entrar con la nueva.
- [ ] Volver a abrir el mismo link → dice que venció o ya se usó.
- [ ] Si tenías la cuenta abierta en otro navegador → esa sesión se cerró.

---

## 2. Web con sesión

### Catálogo
- [ ] Muestra auriculares y fuentes con su ficha compacta → el contador "Mostrando N de M equipos" cambia con los filtros.
- [ ] Buscador: escribir una marca → filtra al instante; algo que no existe → estado vacío con la salida para seguir.
- [ ] Todos / Auriculares / Fuentes → cambia la lista y los filtros disponibles.
- [ ] Filtros: forma, firma sonora, con medición y con perfiles; marca; tipo y formato de fuente → combinan bien y se pueden limpiar.
- [ ] "Ver ficha" de un auricular con medición → especificaciones, texto del fabricante, procedencia de los datos, "Documento del fabricante" (abre una pestaña nueva) y "Abrir en la app".
- [ ] "Comparar" en dos equipos → comparador lado a lado.
- [ ] "Agregar al inventario" → avisa «…» agregado al inventario, pasa a "En mi inventario", aparece en la barra lateral y entra en la cadena ("En la cadena").
- [ ] "Cargar equipo propio":
  - crear un auricular con impedancia y sensibilidad → aparece con la pastilla "Propio";
  - editarlo;
  - borrarlo → pide confirmación; Cancelar no lo borra.
- [ ] Al pie, "Fuentes de datos" → The Phone Path, OPRA, AutoEq y "Hoja de datos del fabricante", con su licencia.

### Redragon H510 Zeus-X (auricular con DAC integrado, sin fuente)
- [ ] Buscar "Zeus-X" → la tarjeta "Redragon H510 Zeus-X" tiene la pastilla "DAC" y la sensibilidad en ámbar (el fabricante no aclara si es por mW o por V).
- [ ] Su ficha:
  - "DAC y amplificador: Integrados (suena sin fuente aparte)";
  - 64 Ω y 110 dB/mW;
  - "Datos: Hoja de datos del fabricante (agregado a mano)";
  - "Documento del fabricante" abre la página de Redragon.
- [ ] "Agregar al inventario" → la barra lateral muestra "PC / Teléfono → Digital (USB o inalámbrico) → Redragon H510 Zeus-X", con "↳ DAC y amplificador integrados". No aparecen fuente ni amplificador, y el diagnóstico dice "Tiene su propio DAC y amplificador…, sin fuente aparte".
- [ ] Sinergia con el Zeus-X:
  - en lugar de los selectores de fuente y amplificador, explica que no hace falta elegir una fuente;
  - no hay medidor;
  - el diagnóstico dice "DAC y amplificador integrados: no necesita fuente";
  - no sugiere fuentes.
- [ ] Mis setups → crear "USB" → se guarda y la lista lo muestra solo con el auricular. Recargar la página → sigue activo, con la misma cadena.
- [ ] Volver a un auricular común con su DAC → la cadena vuelve a mostrar la fuente y la sinergia se calcula.
- [ ] Ajustar sonido › Ecualizar con el Zeus-X:
  - aparece su perfil oficial de AutoEQ (medido por Filk);
  - clonarlo, cambiar una banda y guardar → queda en tus perfiles;
  - exportar a Equalizer APO → el texto tiene el preamp y las 10 bandas.
- [ ] Comparar curvas y Probá antes de comprar → el Zeus-X no aparece en sus listas, porque no tiene medición de respuesta en frecuencia (es lo esperado).
- [ ] Equipo propio con "Trae su propio DAC y amplificador" marcado → se comporta igual que el Zeus-X en la cadena y en Sinergia.

### Anker Soundcore Space One (inalámbrico, con DAC integrado y también por cable)
- [ ] Buscar "Space One" → tarjeta "Anker Soundcore Space One" con las pastillas "DAC" y "FR".
- [ ] Su ficha → 16 Ω y 95 dB/mW (texto del fabricante: "comercios; Soundcore no la publica") y DAC y amplificador integrados.
- [ ] "Agregar al inventario" → la cadena es PC → auricular, con "↳ DAC y amplificador integrados".
- [ ] Sinergia → explica que suena solo.
  - Marcar "Usarlo con una fuente aparte (por cable)" → aparecen los selectores de fuente y amplificador y el medidor, con un resultado calculado con 16 Ω y 95 dB (con el aviso de sensibilidad dudosa). La cadena de la barra lateral muestra la fuente y "↳ Por cable, con una fuente aparte".
  - Desmarcarla → vuelve a sonar solo.
- [ ] Mis setups con la casilla marcada → el setup se guarda con la fuente; con la casilla desmarcada, sin fuente. Al activar cada uno, la casilla queda como estaba.
- [ ] Comparar curvas → el Space One está en la lista, con las mediciones de oratory1990 y Rtings.
- [ ] Ecualizar → tres perfiles oficiales (AutoEQ de oratory1990, AutoEQ de Rtings y el de oratory1990 hacia Harman).
- [ ] Probá antes de comprar → se puede usar como auricular propio o como el que te interesa.
- [ ] En la app de escritorio, con el Space One conectado por Bluetooth: Windows lo muestra como una salida más. El EQ automático por salida le asigna su perfil al conectarlo, y en Dispositivos aparece con su formato y su volumen.

### Mi cadena, inventario y setups
- [ ] La cadena de la barra lateral cambia al elegir otro auricular o fuente; el diagnóstico de sinergia se actualiza.
- [ ] Con una cuenta nueva → arriba de la cadena dice "De ejemplo · Hasta que cargues tus equipos" (el título "Cadena de sonido activa" entra en una línea) y el inventario vacío ofrece "Catálogo" y "Recomendador".
- [ ] Clic en un equipo del inventario que no está en la cadena → pasa a la cadena y dice "En la cadena".
- [ ] Cambiar la fuente en Sinergia → la barra lateral avisa "La cadena cambió y no está guardada en el setup."; "Guardar" la guarda y el aviso se va.
- [ ] Con un perfil de EQ activo para el auricular de la cadena → el diagnóstico de la barra lateral dice "Cuenta el preamp de tu EQ activo" y coincide con el de Sinergia; al aplicar otro perfil en Ecualizar cambia solo.
- [ ] Un setup con el nombre automático ("Auricular + Fuente") → al cambiar la cadena el nombre la sigue; uno renombrado a mano no cambia.
- [ ] Quitar del inventario un equipo de la cadena → si no hay reemplazo, avisa; si hay, lo cambia y lo dice.
- [ ] Mis setups:
  - crear con nombre y ambiente;
  - renombrar;
  - "Guardar la cadena" en otro setup;
  - activar otro desde el selector "Setup activo";
  - borrar con confirmación.

  Recargar → todo sigue igual.
- [ ] A 375 px → el botón "Mi cadena" abre el panel con el foco en "Cerrar panel"; Tab no sale del panel; Escape lo cierra y el foco vuelve a "Mi cadena".

### Sinergia
- [ ] Auricular de alta impedancia (por ejemplo, uno de 300 Ω) con un dongle → "Insuficiente" o "Aceptable", con mW requeridos y disponibles.
- [ ] Cambiar a una fuente de escritorio → mejora; las sugerencias ("Fuentes que mejorarían esta cadena") se pueden tocar y cambian la fuente.
- [ ] Amplificador separado → la etapa pasa a ser el amplificador y lo dice.
- [ ] Volumen objetivo 85 / 100 / 110 / 115 dB → el porcentaje cambia; el medidor marca dónde está el 100 %.
- [ ] En una pantalla ancha, bajar por los controles de la izquierda → el resultado queda a la vista.
- [ ] Con un EQ activo para ese auricular → la casilla "Incluir mi EQ activo" cambia el resultado por el preamp.
- [ ] Avisos:
  - impedancia de salida alta con un IEM sensible;
  - ruido de fondo (hiss) con una fuente ruidosa;
  - electrostático: necesita energizador.

### Ajustar sonido
- [ ] **Ecualizar:**
  - elegir auricular → curva y perfiles oficiales;
  - clonar uno → perfil propio editable (arrastrar puntos en el gráfico, cambiar Q y ganancia, agregar y quitar bandas) → el preamp se recalcula para que no sature;
  - guardar, renombrar y borrar con confirmación.
- [ ] Con una cuenta sin perfiles → Ecualizar dice "Todavía no tenés perfiles" y ofrece "Nuevo perfil" y "Ver los oficiales".
- [ ] Los selectores de auricular y fuente (Ecualizar, Comparar curvas, Sinergia) muestran primero "Mi inventario" y después el resto del catálogo.
- [ ] Recargar la página (F5) en Comparar curvas o en Probá antes de comprar → arranca con el auricular de la cadena, no con el primero del catálogo.
- [ ] **AutoEQ:** generar un EQ hacia un target y hacia otro auricular → curva resultante y bandas. Probar distintas ganancias máximas.
- [ ] **Escuchar el EQ:** elegir un archivo de música de la PC → suena en el navegador; "con EQ / sin EQ" cambia el sonido sin cambiar el volumen de golpe.
- [ ] **Exportar:**
  - Equalizer APO y GraphicEQ → se copian y se descargan;
  - `.mixxeq` → se descarga;
  - "Abrir en la app" → explica qué hacer si no pasa nada.
- [ ] **Importar** un texto de AutoEQ o de squig.link → crea las bandas.
- [ ] **Comparar curvas:**
  - target y auricular A;
  - auricular B;
  - suavizado;
  - "Ajustar target" (graves, inclinación);
  - "Ver desvío respecto del target" → la pastilla "desvío X dB" cambia.
- [ ] **Probá antes de comprar:** con tu auricular y uno que te interese → EQ para que el tuyo se parezca al otro, con escucha y opción de pasarlo a Ecualizar.

### Archivos de EQ (arrastrar a la ventana)
- [ ] Arrastrar un `.mixxeq` descargado antes → vista previa con curva, bandas y preamp; "Guardar en mi cuenta" lo agrega a tus perfiles.
- [ ] Arrastrar un `.txt` de AutoEQ → vista previa; propone el auricular por el nombre del archivo.
- [ ] Arrastrar una imagen u otro archivo → explica por qué no se puede abrir.

### Fuentes Hi-Res, Panel DAC y Recomendador
- [ ] Fuentes Hi-Res → 6 servicios con su formato y resolución máxima, y si su app manda el audio sin cambios al DAC ("Modo exclusivo") o "Pasa por el mezclador".
- [ ] Panel DAC:
  - frecuencia, latencia y canales que ve el navegador;
  - "Volver a medir";
  - los DAC del inventario;
  - la guía de bit-perfect;
  - sin controles de volumen simulados.
- [ ] Recomendador (botón arriba a la derecha) → completar los pasos → propone auricular y fuente; aplicarlo los pone en la cadena y en el inventario y lleva a Sinergia.

### Mi cuenta (menú del usuario)
- [ ] Perfil → usuario, email y fecha de alta.
- [ ] Preferencias → preferencias musicales y ambiente; se guardan.
- [ ] Seguridad › cambiar la contraseña:
  - con la actual equivocada → error;
  - bien → la cambia y las otras sesiones se cierran.
- [ ] Seguridad › eliminar cuenta (con la cuenta descartable) → pide confirmación, borra todo y vuelve a la landing.

### Configuración web (menú del usuario › Configuración)
- [ ] Secciones: General, Apariencia, Gráficos, Audio y EQ, Atajos, Cuenta y respaldo, Privacidad, Acerca de. Nada exclusivo de escritorio (bandeja, atajos globales, servidor).
- [ ] Buscador "Buscar un ajuste" → encuentra por nombre y sin tildes.
- [ ] Cada ajuste se aplica al instante y se recuerda al recargar:
  - **Apariencia:** tema, tamaño de la interfaz, densidad y animaciones (reducidas → nada se mueve);
  - **Gráficos:** rejilla, grosor y suavizado;
  - **Audio y EQ:** volumen objetivo de Sinergia, ganancia máxima de AutoEQ y formato de exportación;
  - **General:** sección de inicio.
- [ ] Cuenta y respaldo:
  - exportar los ajustes → se descarga un archivo;
  - importarlo → los aplica;
  - importar un archivo cualquiera → lo rechaza.
- [ ] "Restablecer esta sección" y "Restablecer todo" → piden confirmación y vuelven a los valores iniciales.

### Paleta de comandos y atajos
- [ ] `Ctrl+K` → abre la paleta con el foco en el buscador; buscar "sinergia" + Enter → va a Sinergia.
- [ ] Buscar un equipo por nombre → abre el catálogo con ese equipo; buscar "tema oscuro" → cambia el tema.
- [ ] `Ctrl+,` → Configuración.
- [ ] `Ctrl+1…9` en la web → hace lo del navegador (cambiar de pestaña), no lo de la app.

### Sin conexión
- [ ] Con el catálogo ya visto, detener el backend (o "Offline" en las herramientas del navegador) y recargar → muestra la copia guardada con un aviso de la fecha.
- [ ] Intentar guardar algo → mensaje claro de que hace falta conexión.
- [ ] Volver a levantar el backend → todo vuelve a la normalidad sin recargar a mano.
- [ ] Cerrar sesión → se borran las copias de la cuenta guardadas en el navegador (inventario, setups y perfiles); las del catálogo quedan.

### Teclado, temas y celular
- [ ] Entrar al dashboard y apretar Tab → aparece "Saltar al contenido" arriba a la izquierda; con Enter, el Tab siguiente ya cae dentro de la sección.
- [ ] Pestañas del dashboard → Tab llega solo a la elegida; las flechas izquierda/derecha cambian de sección; Inicio y Fin van a la primera y la última.
- [ ] Lo mismo en el selector de Ajustar sonido, en Mi cuenta y en la administración.
- [ ] Menú del usuario → Enter lo abre con el foco en "Mi cuenta"; las flechas lo recorren; Escape lo cierra y el foco vuelve al botón.
- [ ] Abrir "Mi cuenta" desde el menú y cerrarla con Escape → el foco vuelve al botón del menú.
- [ ] Diálogos (Mis setups, Recomendador, ficha) → el fondo oscuro tapa toda la ventana; Tab no sale del diálogo; con una confirmación (borrar un setup) o la paleta encima, Escape cierra solo la de arriba; al cerrar, el foco vuelve al botón que lo abrió.
- [ ] A 1280 px de ancho → las pestañas del dashboard entran enteras. La pestaña del navegador dice la sección ("Catálogo · MixxMatch", "Sinergia · MixxMatch").
- [ ] Recorrer con Tab el catálogo y Ajustar sonido → siempre se ve dónde está el foco, también en los selectores.
- [ ] Recorrer los 8 temas en Catálogo, Ajustar sonido y Configuración → nada queda ilegible ni desarmado; en los temas oscuros, los avisos verdes, ámbar y rojos no quedan como recuadros claros.
- [ ] A 375 px → dashboard, Configuración y administración se usan sin barra horizontal; el botón del Recomendador muestra solo el ícono.
- [ ] Una ruta inexistente (`/no-existe`) → aviso con salida al inicio, no una pantalla en blanco.

---

## 3. Administración (`/admin`, con la cuenta admin)

- [ ] Con una cuenta común, ir a `/admin` → vuelve al dashboard. Con la admin → panel con los conteos.
- [ ] Auriculares:
  - buscar;
  - crear uno de prueba (con y sin "Trae su propio DAC y amplificador") → aparece en el catálogo;
  - editarlo (cargar solo dB/V → calcula dB/mW);
  - borrarlo.
- [ ] Fuentes: lo mismo con una fuente de prueba.
- [ ] Curvas objetivo y Perfiles oficiales → se ven; un cambio de prueba se guarda y se revierte.
- [ ] Equipos propios → lista los que cargaron varios usuarios.
- [ ] Explorador de API → `GET /health` responde; un endpoint de admin con la sesión responde; un 401 no cierra la sesión del panel.

---

## 4. App de escritorio (Windows)

### Instalación
- [ ] Armar el instalador: `cd escritorio && npm run dist:win` → en `escritorio/dist/`, `MixxMatch-Setup-<versión>.exe` y el zip.
- [ ] Instalar → sin pedir administrador; quedan accesos directos en el escritorio y en Inicio, y MixxMatch en "Agregar o quitar programas". SmartScreen puede avisar la primera vez (el ejecutable no tiene firma de Windows).

### Primeros pasos e Inicio
- [ ] Primer arranque, sin cuenta (con el backend andando, para elegir el auricular del catálogo):
  - detecta Equalizer APO (o explica cómo instalarlo, con el botón para volver a escanear);
  - con Equalizer APO recién instalado, el último chequeo avisa que su ejemplo (baja 6 dB y realza los graves) se desactiva al aplicar el primer EQ;
  - elegir tu auricular;
  - propone un perfil y lo aplica.

  No vuelve a aparecer al reabrir.
- [ ] Después de ese primer perfil, si Equalizer APO estaba recién instalado:
  - en `config.txt` (en `C:\Program Files\EqualizerAPO\config`), las tres líneas del ejemplo quedan comentadas con `# Desactivado por MixxMatch…` y al final está `Include: MixxMatch.txt`;
  - al lado queda `config.antes-de-MixxMatch.txt`, igual al `config.txt` de antes;
  - en Inicio, el chequeo dice "quedó desactivado: suena solo tu perfil";
  - el volumen general puede subir, porque el ejemplo bajaba 6 dB.

  Para repetir esta prueba, copiá `config.antes-de-MixxMatch.txt` sobre `config.txt` y volvé a ver los primeros pasos desde Configuración › General.
- [ ] Inicio → salida de audio actual, perfil que suena, estado de Equalizer APO, pasos pendientes y últimos perfiles; un clic en un perfil lo hace sonar.
- [ ] Ventana:
  - barra de título propia, con los botones de Windows en los colores del tema;
  - se arrastra desde la barra;
  - al reabrir recuerda tamaño, lugar y tema;
  - la barra lateral se pliega (`Ctrl+B`) y lo recuerda.

### EQ del sistema (necesita Equalizer APO)
- [ ] Ajustar sonido › EQ del sistema → aplicar un perfil → **se oye el cambio** en cualquier programa (música, YouTube).
- [ ] Encender y apagar (comparar) → se oye con y sin EQ, al mismo volumen (conserva el preamp).
- [ ] "Sin EQ" → vuelve al sonido original.
- [ ] Si MixxMatch desactivó el ejemplo de fábrica, EQ del sistema lo dice y nombra la copia `config.antes-de-MixxMatch.txt`.
- [ ] Instrucciones propias de Equalizer APO: agregá `Preamp: -3 dB` como primera línea de `config.txt`, guardá y volvé a entrar a EQ del sistema:
  - aparece un aviso con esa línea, que explica que se suma a tu perfil y cómo desactivarla;
  - en Inicio, el último chequeo pasa a advertencia (triángulo amarillo) y dice que se suma a tu perfil;
  - al aplicar otro perfil, MixxMatch no la toca y `config.txt` sigue teniendo una sola línea `Include: MixxMatch.txt`.

  Al terminar, borrá esa línea.
- [ ] En `MixxMatch.txt`, la hora de "Aplicado el" va de 0 a 23 (por ejemplo, 18:51, no 06:51).

### EQ automático por salida
- [ ] Con el EQ automático activado, aplicar un perfil con los parlantes y otro (por ejemplo, el del Zeus-X) con el auricular USB.
- [ ] Cambiar la salida predeterminada de Windows (o enchufar el auricular USB) → suena el perfil de esa salida y llega el aviso "el EQ automático cambió el perfil".
- [ ] Una salida sin perfil → por defecto suena sin EQ. En Configuración › Audio y EQ se puede elegir "seguir lo que venía" o un perfil por defecto.
- [ ] La lista de asociaciones se puede cambiar a mano, también para una salida desconectada.

### Dispositivos
- [ ] Lista las salidas con su formato (bits y kHz), volumen, silencio y si tienen Equalizer APO.
- [ ] Volumen y silencio desde la app → cambian en Windows; y al revés, desde el ícono de volumen de Windows → la app se actualiza.
- [ ] Salida predeterminada desde la app → Windows la usa.
- [ ] Cambiar el formato:
  - pide confirmación con cuenta regresiva;
  - sin confirmar, vuelve solo al anterior;
  - confirmado, queda.
- [ ] Un programa en modo exclusivo (por ejemplo, un reproductor con WASAPI exclusivo) → la app lo avisa.
- [ ] Suspender la PC y volver → se releen las salidas y el EQ sigue sonando.

### Bandeja, atajos y mini ventana
- [ ] Cerrar la ventana → se oculta en la bandeja (la primera vez avisa) y el EQ sigue.
- [ ] Ícono de la bandeja:
  - rosa con EQ, gris sin EQ;
  - el menú cambia el perfil, enciende y apaga, abre la mini ventana y sale.
- [ ] Atajo global `Ctrl+Alt+F9` desde otro programa → enciende y apaga el EQ.
- [ ] Configuración › Atajos:
  - asignar "Perfil siguiente" → anda desde cualquier programa;
  - un atajo que no se permite (`Ctrl+C`, `Ctrl+Alt+letra`) → lo rechaza explicando por qué.
- [ ] Mini ventana → siempre visible; muestra el perfil, lo cambia y compara.
- [ ] "Arrancar con Windows" → al reiniciar la sesión arranca oculta en la bandeja, con el último EQ.

### Enlaces, archivos, avisos y barra de tareas
- [ ] Desde la web, "Abrir en la app" en la ficha de un auricular → abre la app en esa ficha. Un enlace roto (`mixxmatch://abrir/otra-cosa`) no hace nada.
- [ ] Doble clic en un `.mixxeq` → abre la app con la vista previa; recién "Aplicar al sistema" lo hace sonar.
- [ ] Clic derecho en un `.txt` de AutoEQ › Abrir con › MixxMatch → vista previa. MixxMatch no queda como programa predeterminado de los `.txt`.
- [ ] Lista de saltos (clic derecho en el ícono de la barra de tareas) → perfiles recientes, "Encender o apagar el EQ" y "Sin EQ", también con la app cerrada.
- [ ] Botones de la miniatura de la ventana → perfil anterior, encender o apagar, perfil siguiente.
- [ ] Configuración › Notificaciones → los avisos siguen lo elegido; con la ventana al frente no aparecen.
- [ ] Configuración › Avanzado › "Copiar diagnóstico" → el texto pegado tiene versión, sistema, Equalizer APO (con "ejemplo de fábrica" y "otras instrucciones"), salidas y últimos errores, sin tu usuario ni rutas personales.

### Configuración de escritorio
- [ ] Están además las secciones Dispositivos, Notificaciones, Actualizaciones (solo con la app instalada) y Avanzado, y en General las opciones de la ventana y la bandeja.
- [ ] Avanzado:
  - "Servidor de MixxMatch" con una URL inválida → la rechaza;
  - "Aceleración por hardware" → se aplica al reiniciar.

### Sin cuenta y sin servidor
- [ ] Sin cuenta, elegir el auricular en los primeros pasos y la fuente en Sinergia → Mi cadena los muestra; al cerrar y volver a abrir la app, siguen.
- [ ] Con el backend detenido → Inicio, EQ del sistema y los perfiles guardados en la app siguen andando; el catálogo usa la copia guardada y lo avisa.
- [ ] Sin iniciar sesión → la app se usa igual; lo que vive en la cuenta pide entrar.

### Actualizaciones y desinstalación
- [ ] Configuración › Acerca de → la versión y si busca actualizaciones. La prueba completa de actualizaciones (servidor local, versión firmada y versión con la firma tocada) está en [App de escritorio › Instalador y actualizaciones](app-de-escritorio.md#instalador-y-actualizaciones).
- [ ] Desinstalar desde "Agregar o quitar programas" → se van la app, los accesos directos, el protocolo `mixxmatch://` y las asociaciones de archivos. `%APPDATA%\MixxMatch` (tus datos) queda.

---

## 5. Al terminar

- [ ] Borrar las cuentas de prueba (Mi cuenta › Seguridad › Eliminar cuenta) y los equipos o setups de prueba que queden.
- [ ] En Equalizer APO, si no vas a seguir usando MixxMatch, borrar la línea `Include: MixxMatch.txt` de `config.txt` (o volver a la configuración de antes con `config.antes-de-MixxMatch.txt`).
- [ ] Anotar lo que falló, con el paso, el tema y la pantalla, para revisarlo antes de publicar.
