# MixxMatch 1.0

Asesor de audio para auriculares: armá tu cadena (fuente → amplificador → auricular), comprobá si la fuente alimenta bien al auricular, compará mediciones reales contra curvas objetivo, generá y escuchá ecualizaciones (AutoEQ) y llevalas a tu reproductor o a todo el sistema.

Funciona como **aplicación web** y como **aplicación de escritorio** (Electron) con el mismo frontend. La de escritorio suma el EQ en todo Windows, con EQ automático al cambiar de auricular o DAC, el control de las salidas de audio (Dispositivos), ícono en la bandeja, atajos, enlaces `mixxmatch://`, archivos de EQ que se abren con doble clic, y un instalador que se actualiza solo.

## Documentación

Toda la documentación está en [`docs/`](docs/README.md):

- [Instalación y configuración](docs/instalacion-y-configuracion.md)
- [Puesta en producción](docs/produccion.md)
- [Arquitectura](docs/arquitectura.md)
- [Estructura del código](docs/estructura-del-codigo.md)
- [Componentes del frontend](docs/componentes-del-frontend.md)
- [API](docs/api.md)
- [Base de datos](docs/base-de-datos.md)
- [Cálculos](docs/calculos.md)
- [Datos del catálogo](docs/datos-del-catalogo.md)
- [App de escritorio](docs/app-de-escritorio.md)
- [Tests](docs/tests.md)
- [Glosario](docs/glosario.md)

## Stack

| Parte | Tecnología |
|---|---|
| Backend | Node.js 20, Express 5, node-postgres, JWT, bcrypt, nodemailer |
| Base de datos | PostgreSQL 16 |
| Frontend | React 18, Vite 6, TypeScript, Tailwind 4, recharts |
| Escritorio | Electron 45 (carpeta `escritorio/`), con el mismo frontend |
| Tests | `node:test` (backend y escritorio), Vitest (frontend) y Playwright (de punta a punta) |

## Puesta en marcha rápida

```bash
# 1. Base de datos (PostgreSQL 16)
psql -h <host> -p <puerto> -U postgres -d "Asesor Hi-Fi 2" -f database/schema.sql
bash database/crear_usuario_app.sh

# 2. Backend
cd backend
cp .env.example .env        # completar JWT_SECRET, DB_*, FRONTEND_URL y, si se quiere, SMTP_*
npm install
npm run datos:descargar && npm run datos:importar
npm run dev                 # http://localhost:3000

# 3. Frontend
cd ../frontend
npm install
npm run dev                 # http://localhost:5173

# 4. App de escritorio (opcional)
cd ../escritorio
npm install
npm start
```

Detalle de cada paso, variables de entorno y scripts en [Instalación y configuración](docs/instalacion-y-configuracion.md).

## Datos y licencias

El catálogo sale de [The Phone Path](https://github.com/temirowski/headphone-amp-database) (CC BY 4.0), [OPRA](https://github.com/opra-project/OPRA) (CC BY-SA 4.0) y [AutoEq](https://github.com/jaakkopasanen/AutoEq) (mediciones de cada reviewer). La app muestra la atribución de cada fuente. Ver [Datos del catálogo](docs/datos-del-catalogo.md).

Los componentes base de la interfaz son de [shadcn/ui](https://ui.shadcn.com/) (MIT) y la foto de portada, de Unsplash; ver `frontend/ATTRIBUTIONS.md`.
