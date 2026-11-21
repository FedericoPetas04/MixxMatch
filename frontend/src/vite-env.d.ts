/// <reference types="vite/client" />
// =========================================================================
// MIXXMATCH FRONTEND - TIPOS DE LAS VARIABLES DE ENTORNO DE VITE
// VITE_API_URL: URL base de la API (por defecto http://localhost:3000).
// VITE_DESCARGA_URL: página de descarga de la app de escritorio (https; sin ella, la landing dice
// que la app llega pronto).
// =========================================================================

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_DESCARGA_URL?: string;
}
