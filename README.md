# MixxMatch

[![CI](https://github.com/FedericoPetas04/MixxMatch/actions/workflows/ci.yml/badge.svg)](https://github.com/FedericoPetas04/MixxMatch/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Asesor de audio para auriculares: armá tu cadena (fuente → amplificador → auricular), comprobá si la fuente alimenta bien al auricular, compará mediciones reales contra curvas objetivo, y generá una ecualización para escucharla, llevarla a tu reproductor o aplicarla a todo Windows.

Funciona como **aplicación web** y como **app de escritorio** (Electron) con el mismo frontend.

![Catálogo de auriculares y fuentes, con la cadena activa a la izquierda](docs/capturas/catalogo.png)

## Qué hace

- **Catálogo:** 580 auriculares y 280 fuentes con filtros, ficha y comparador. Cada persona puede cargar equipos propios, que solo ve ella.
- **Sinergia:** potencia para el volumen que buscás, margen, relación de impedancias y ruido de fondo, con un amplificador separado si lo usás.
- **Ajustar sonido:** AutoEQ hacia una curva objetivo, ecualizador paramétrico, escucha con tu música antes de guardar y comparación de curvas. "Probá antes de comprar" ecualiza tu auricular para que suene como otro.
- **Exportación** a Equalizer APO, EasyEffects, Poweramp y Wavelet.
- **Recomendador** de auricular y fuente según lo que escuchás y dónde.
- **Cuenta:** inventario, varios setups con nombre, perfiles de EQ y recuperación de contraseña por email.
- **App de escritorio para Windows:** EQ en todo el sistema con Equalizer APO, EQ automático al cambiar de auricular o DAC, control de las salidas de audio, ícono en la bandeja, atajos globales y archivos de EQ que se abren con doble clic.

| Sinergia | Ajustar sonido |
|---|---|
| ![Calculadora de sinergia con el medidor de reserva de potencia](docs/capturas/sinergia.png) | ![Ecualizador con el resultado previsto sobre la curva objetivo](docs/capturas/ecualizar.png) |
| **Comparar curvas, en tema oscuro** | **App de escritorio** |
| ![Dos auriculares comparados contra una curva objetivo](docs/capturas/comparar-oscuro.png) | ![Inicio de la app de escritorio con la barra lateral](docs/capturas/escritorio.png) |

## Con qué está hecho

| Parte | Tecnología |
|---|---|
| [Backend](backend/README.md) | Node.js, Express 5, node-postgres, JWT, bcrypt, nodemailer |
| [Base de datos](database/README.md) | PostgreSQL 16 |
| [Frontend](frontend/README.md) | React 18, Vite 6, TypeScript, Tailwind 4, Recharts |
| [Escritorio](escritorio/README.md) | Electron 45, con un ayudante de audio en C# para Windows |
| [Tests](docs/tests.md) | `node:test`, Vitest y Playwright (web y Electron) |

## Cómo levantarlo

Hace falta Node.js 20 o posterior, PostgreSQL 16, Git, bash y `openssl`. En Windows, la forma probada es WSL con Ubuntu.

```bash
git clone https://github.com/FedericoPetas04/MixxMatch.git
cd MixxMatch

# 1. Configuración: completar JWT_SECRET y DB_PASSWORD (la contraseña de postgres)
cp backend/.env.example backend/.env

# 2. Base de datos
createdb -h localhost -U postgres "Asesor Hi-Fi 2"
psql -h localhost -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql
bash database/crear_usuario_app.sh    # crea el usuario de la app y actualiza backend/.env

# 3. Backend: http://localhost:3000
cd backend
npm install
npm run datos:descargar && npm run datos:importar
npm run dev
```

En otra terminal, desde la carpeta del proyecto:

```bash
# 4. Frontend: http://localhost:5173
cd frontend
npm install
npm run dev
```

La app de escritorio es opcional y usa la misma API: `cd escritorio && npm install && npm start`.

El detalle de cada paso, las variables de entorno y el email de recuperación están en [Instalación y configuración](docs/instalacion-y-configuracion.md).

## Tests

```bash
cd backend && npm test          # validaciones, importador, email
cd frontend && npm test         # cálculos de audio, EQ, temas, teclado
cd escritorio && npm test       # EQ del sistema, ajustes, puente nativo
cd frontend && npm run e2e      # de punta a punta, en la web y en Electron
```

Los tres primeros no necesitan la base de datos y corren en cada push. Qué cubre cada uno, en [Tests](docs/tests.md).

## Documentación

- [Instalación y configuración](docs/instalacion-y-configuracion.md) y [puesta en producción](docs/produccion.md)
- [Arquitectura](docs/arquitectura.md), [estructura del código](docs/estructura-del-codigo.md) y [componentes del frontend](docs/componentes-del-frontend.md)
- [API](docs/api.md) y [base de datos](docs/base-de-datos.md)
- [Cálculos](docs/calculos.md) y [datos del catálogo](docs/datos-del-catalogo.md)
- [App de escritorio](docs/app-de-escritorio.md)
- [Tests](docs/tests.md) y [pruebas a mano](docs/pruebas-a-mano.md)
- [Glosario](docs/glosario.md)

Para avisar una vulnerabilidad, ver [SECURITY.md](SECURITY.md).

## Licencia y datos

El código está bajo la [licencia MIT](LICENSE).

Los datos del catálogo no están en el repositorio y tienen sus propias licencias: se bajan de [The Phone Path](https://github.com/temirowski/headphone-amp-database) (CC BY 4.0), [OPRA](https://github.com/opra-project/OPRA) (CC BY-SA 4.0) y [AutoEq](https://github.com/jaakkopasanen/AutoEq) (mediciones de cada reviewer), y la app muestra la atribución de cada fuente. Ver [Datos del catálogo](docs/datos-del-catalogo.md).

La foto de la portada es de Unsplash y los íconos, de Lucide: ver [ATTRIBUTIONS.md](frontend/ATTRIBUTIONS.md).

---

Hecho por [Federico Petas](https://github.com/FedericoPetas04).
