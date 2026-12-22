// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN DE VITE
// Plugins de React y Tailwind, alias "@" → src/ y dependencias que se preparan al arrancar el
// servidor de desarrollo.
// El modo "escritorio" (npm run build:escritorio) usa esta misma configuración y además deja
// config-escritorio.json junto al build, con la URL de la API para la app de escritorio.
// =========================================================================

import { defineConfig, loadEnv } from 'vite'
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


// En el build de escritorio, escribe config-escritorio.json con la URL de la API (VITE_API_URL):
// la app la lee para permitir en su política de seguridad solo las conexiones a esa API
// (escritorio/csp.js). Sin VITE_API_URL el archivo queda vacío y la app usa la URL por defecto.
function configEscritorio(mode: string) {
  return {
    name: 'mixxmatch-config-escritorio',
    apply: 'build' as const,
    generateBundle(this: { emitFile: (archivo: { type: 'asset'; fileName: string; source: string }) => void }) {
      if (mode !== 'escritorio') return
      const apiUrl = loadEnv(mode, __dirname, 'VITE_').VITE_API_URL
      this.emitFile({ type: 'asset', fileName: 'config-escritorio.json', source: JSON.stringify(apiUrl ? { apiUrl } : {}) })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    configEscritorio(mode),
  ],
  resolve: {
    alias: {
      // "@/…" apunta a src/
      '@': path.resolve(__dirname, './src'),
    },
  },

  // Las librerías base van en archivos aparte: cambian poco entre versiones y el navegador las
  // conserva en su caché aunque cambie el código de la app
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          motion: ['motion'],
        },
      },
    },
  },

  // Lo que escribe Playwright mientras corren los tests (trazas en HTML) no recarga la página
  server: {
    watch: {
      ignored: ['**/e2e/.resultados/**'],
    },
  },

  // En desarrollo, cmdk (paleta de comandos) se prepara al arrancar: como se carga recién al abrir
  // la paleta, Vite lo descubriría tarde y recargaría la página
  optimizeDeps: {
    include: ['cmdk'],
  },
}))
