// =========================================================================
// MIXXMATCH FRONTEND - RUTA CON SESIÓN
// Redirige a /auth si no hay sesión iniciada.
// =========================================================================

import React from 'react';
import { Navigate } from 'react-router';
import { authService } from '../../services/authService';

interface ProtectedRouteProps {
  children: React.ReactElement;
}

// Muestra la página solo si hay un token guardado
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const token = authService.getToken();

  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  return children;
}