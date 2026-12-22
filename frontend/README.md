# MixxMatch: frontend

React 18, Vite 6, TypeScript y Tailwind 4. El mismo código arma la web y la ventana de la app de escritorio.

```bash
npm install
npm run dev              # http://localhost:5173 (necesita la API de ../backend)
npm test                 # cálculos, formatos y componentes (Vitest)
npm run typecheck
npm run build            # web en dist/
```

Tests de punta a punta con Playwright. Usan la base de `backend/.env` con usuarios de prueba que se borran al terminar:

```bash
npx playwright install chromium   # la primera vez
npm run e2e:web
npm run e2e:escritorio            # necesita npm install en ../escritorio
```

| Carpeta | Qué hay |
|---|---|
| `src/app/pages/` | Landing, acceso, dashboard con sus secciones y administración |
| `src/app/components/` | Lo que se comparte: diálogos, pestañas, temas y manejo del teclado |
| `src/services/` | Llamadas a la API |
| `src/configuracion/` | Ajustes de la web y de la app |
| `src/escritorio/`, `src/plataforma/` | Disposición propia de la app de escritorio y qué función va en cada plataforma |
| `e2e/` | Tests de punta a punta |

La dirección de la API se cambia con `VITE_API_URL` en `frontend/.env`.

Más detalle: [componentes](../docs/componentes-del-frontend.md), [estructura del código](../docs/estructura-del-codigo.md) y [cálculos](../docs/calculos.md). Las fotos y los íconos de terceros están en [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
