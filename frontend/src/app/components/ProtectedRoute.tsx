// frontend/src/app/components/ProtectedRoute.tsx
import React from 'react';
import { Navigate } from 'react-router';
import { authService } from '../../services/authService';

interface ProtectedRouteProps {
  children: React.ReactElement;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const token = authService.getToken();

  if (!token) {
    return <Navigate to="/auth" replace />;
  }

  return children;
}