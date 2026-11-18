// =========================================================================
// MIXXMATCH FRONTEND - RUTA SOLO PARA ADMINISTRADORES
// Redirige a /dashboard si el usuario guardado no es admin. La seguridad real está en el backend.
// =========================================================================

import React from 'react';
import { Navigate } from 'react-router';
import { authService } from '../../services/authService';

// Solo para administradores. El rol guardado en el navegador decide qué se muestra;
// la seguridad real está en el backend, que vuelve a verificar el rol en cada request.
export function AdminRoute({ children }: { children: React.ReactElement }) {
  const token = authService.getToken();
  const usuario = authService.getUsuarioActual();

  if (!token || !usuario) return <Navigate to="/auth" replace />;
  if (usuario.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}
