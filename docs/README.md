# Documentación de MixxMatch

MixxMatch es un asesor de audio para auriculares. Con datos de fabricantes y mediciones independientes responde preguntas concretas:

- ¿Mi fuente (DAC, amplificador, dongle, DAP) alcanza para mover bien mi auricular?
- ¿Cómo suena este auricular comparado con otro o con una curva objetivo como Harman?
- ¿Qué ecualización le conviene y cómo la llevo a mi reproductor o a todo el sistema?
- ¿Qué combinación de auricular y fuente me conviene según lo que escucho y dónde?

Funciona como **aplicación web** (React + Express + PostgreSQL) y como **aplicación de escritorio** (Electron), que usa el mismo frontend y suma el EQ en todo el sistema, con EQ automático por salida de audio, ícono en la bandeja y atajo para comparar.

## Índice

| Documento | Qué cuenta |
|---|---|
| [Instalación y configuración](instalacion-y-configuracion.md) | Requisitos, puesta en marcha, variables de entorno, email de recuperación de contraseña y scripts |
| [Puesta en producción](produccion.md) | Base de datos protegida (acceso, roles, secretos y copias de seguridad), backend en producción y email |
| [Arquitectura](arquitectura.md) | Piezas del sistema, flujo de un pedido, autenticación, sesiones y seguridad |
| [Estructura del código](estructura-del-codigo.md) | Qué es cada carpeta y cada archivo del repositorio |
| [Componentes del frontend](componentes-del-frontend.md) | Rutas, pantallas, cada componente, servicios y temas |
| [API](api.md) | Todos los endpoints, permisos y códigos de respuesta |
| [Base de datos](base-de-datos.md) | Tablas, tipos, restricciones, migraciones y usuario de la app |
| [Cálculos](calculos.md) | Sinergia, sensibilidad y potencia, curvas, PEQ, AutoEQ y exportación |
| [Datos del catálogo](datos-del-catalogo.md) | Fuentes y licencias, importador, normalización, firma sonora y cobertura |
| [App de escritorio](app-de-escritorio.md) | Electron, puente nativo, EQ en todo el sistema con Equalizer APO, EQ automático por salida, Dispositivos, bandeja y atajos, enlaces `mixxmatch://`, archivos `.mixxeq`, avisos, barra de tareas, diagnóstico, instalador y actualizaciones |
| [Tests](tests.md) | Tests unitarios, de punta a punta (Playwright) e integración continua |
| [Pruebas a mano](pruebas-a-mano.md) | Recorrido para probar a mano todas las funciones de la web, la administración y la app de escritorio antes de publicar |
| [Glosario](glosario.md) | Términos de audio y del proyecto |

## Funciones principales

| Pantalla | Qué hace |
|---|---|
| **Catálogo** | Auriculares y fuentes con búsqueda, filtros, orden, ficha completa, comparador e inventario. Cada usuario puede cargar sus **equipos propios** (privados) |
| **Sinergia** | Si la fuente (y un amplificador opcional) alimenta bien al auricular: potencia para el volumen elegido, margen, relación de impedancias, ruido de fondo y fuentes que andarían mejor |
| **Ajustar sonido** | **Ecualizar** (perfiles propios y oficiales, AutoEQ, resultado previsto, escucha con tu música, exportación y archivos `.mixxeq` o `.txt` que se arrastran a la ventana), **Comparar curvas** y **Probá antes de comprar** (tu auricular ecualizado para sonar como otro) |
| **Fuentes Hi-Res** | Guía de servicios de streaming en alta resolución |
| **Panel DAC** | En la web, lo que el navegador ve de la salida de audio (frecuencia de mezcla, latencia, canales), el DAC del setup y una guía de bit-perfect. En la app de escritorio es **Dispositivos**: salida predeterminada, formato, volumen y silencio de cada salida de Windows, y aviso cuando un programa la usa en modo exclusivo |
| **Recomendador** | Asistente de tres pasos que recomienda auricular + fuente |
| **Mi equipo** | Inventario, varios setups con nombre y ambiente, y DAC + amplificador separados |
| **Cuenta** | Perfil, preferencias, cambio y recuperación de contraseña por email, cierre de sesión en todos los dispositivos |
| **Administración** | Catálogo, perfiles oficiales, curvas objetivo, equipos propios repetidos y explorador de la API |
| **App de escritorio** | Lo mismo, más **aplicar el EQ a todo el audio de Windows** con Equalizer APO, **EQ automático** al cambiar de auricular o DAC, **Dispositivos**, **ícono en la bandeja** y **atajos**, enlaces **`mixxmatch://`** (desde la web, "Abrir en la app"), archivos de EQ con doble clic, **avisos**, **lista de saltos**, **Copiar diagnóstico**, e instalador con **actualizaciones** verificadas |
