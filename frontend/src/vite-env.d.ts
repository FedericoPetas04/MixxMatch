/// <reference types="vite/client" />
// =========================================================================
// MIXXMATCH FRONTEND - TIPOS DE LAS VARIABLES DE ENTORNO DE VITE
// VITE_API_URL: URL base de la API (por defecto http://localhost:3000).
// =========================================================================

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}
