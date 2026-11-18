// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN DE VITE
// Plugins de React y Tailwind, alias "@" → src/, resolución de los assets "figma:asset/…" y
// dependencias que se preparan al arrancar el servidor de desarrollo.
// El modo "escritorio" (npm run build:escritorio) usa esta misma configuración y además deja
// config-escritorio.json junto al build, con la URL de la API para la app de escritorio.
// =========================================================================

import { defineConfig, loadEnv } from 'vite'
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


// Resuelve los imports "figma:asset/archivo" a src/assets/archivo
function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: any) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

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
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    configEscritorio(mode),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  // En desarrollo, cmdk (paleta de comandos) se prepara al arrancar: como se carga recién al abrir
  // la paleta, Vite lo descubriría tarde y recargaría la página
  optimizeDeps: {
    include: ['cmdk'],
  },
}))
