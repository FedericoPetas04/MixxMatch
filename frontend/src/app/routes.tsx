import React, { lazy, Suspense } from "react";
import { createBrowserRouter, Outlet } from "react-router";
import { MotionConfig } from "motion/react";
import { Landing } from "./pages/Landing";
import { Auth } from "./pages/Auth";
import { ThemeProvider } from "./components/ThemeProvider";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AdminRoute } from "./components/AdminRoute";

// El dashboard y el panel de administración se cargan aparte: la landing abre más rápido
const Dashboard = lazy(() => import("./pages/Dashboard").then(m => ({ default: m.Dashboard })));
const Admin = lazy(() => import("./pages/Admin").then(m => ({ default: m.Admin })));

const Cargando = ({ texto }: { texto: string }) => (
  <p className="p-8 text-sm font-semibold text-[var(--c-text-muted)]">{texto}</p>
);

function RootLayout() {
  return (
    <ThemeProvider>
      {/* Respeta "reducir movimiento" del sistema operativo en todas las animaciones */}
      <MotionConfig reducedMotion="user">
        <Outlet />
      </MotionConfig>
    </ThemeProvider>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <Landing /> },
      { 
        path: "dashboard", element: (
          <ProtectedRoute>
            <Suspense fallback={<Cargando texto="Cargando dashboard..." />}>
              <Dashboard />
            </Suspense>
          </ProtectedRoute>
        )},
      { path: "auth", element: <Auth /> },
      {
        path: "admin", element: (
          <AdminRoute>
            <Suspense fallback={<Cargando texto="Cargando administración..." />}>
              <Admin />
            </Suspense>
          </AdminRoute>
        )},
    ]
  }
]);
