// =========================================================================
// MIXXMATCH FRONTEND - COMPONENTE RAÍZ
// Entrega el router con todas las páginas (ver routes.tsx).
// =========================================================================

import React from 'react';
import { RouterProvider } from 'react-router';
import { router } from './routes';

// Raíz de la app: solo el proveedor del router
export default function App() {
  return <RouterProvider router={router} />;
}
