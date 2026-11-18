// =========================================================================
// MIXXMATCH FRONTEND - RUTAS
// / landing, /auth acceso, /restablecer contraseña nueva, /dashboard (con sesión), /configuracion
// (ajustes de la app) y /admin (solo admins).
// Dashboard y Admin se cargan aparte para que la landing abra más rápido. Todas las rutas comparten
// el proveedor de temas, el diálogo de confirmación, la paleta de comandos (Ctrl+K) y los ajustes de
// apariencia (tamaño, densidad y animaciones).
// Si una ruta falla o no existe, se muestra el aviso de ErrorPantalla.tsx.
// En la app de escritorio las mismas rutas van dentro del marco de la ventana (barra de título
// propia), / lleva directo a la app en lugar de la landing y /dashboard usa la disposición de
// escritorio, que funciona sin cuenta; /bienvenida son los primeros pasos y /mini, la mini ventana. Todo eso se carga aparte: no pesa
// en la web.
// =========================================================================

import React, { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { MotionConfig } from "motion/react";
import { Landing } from "./pages/Landing";
import { Auth } from "./pages/Auth";
import { Restablecer } from "./pages/Restablecer";
import { ThemeProvider } from "./components/ThemeProvider";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AdminRoute } from "./components/AdminRoute";
import { ErrorDeRuta } from "./components/ErrorPantalla";
import { AnfitrionConfirmar } from "./components/Confirmar";
import { AvisoDatosGuardados } from "./components/AvisoDatosGuardados";
import { EsqueletoSeccion } from "./components/Estados";
import { esEscritorio } from "../plataforma/plataforma";
import { useApariencia } from "../configuracion/useApariencia";
import { usePaleta } from "../comandos/usePaleta";

// El dashboard y el panel de administración se cargan aparte: la landing abre más rápido
const Dashboard = lazy(() => import("./pages/Dashboard").then(m => ({ default: m.Dashboard })));
const Admin = lazy(() => import("./pages/Admin").then(m => ({ default: m.Admin })));
const PaginaConfiguracion = lazy(() => import("../configuracion/PaginaConfiguracion").then(m => ({ default: m.PaginaConfiguracion })));

// Solo en la app de escritorio: el marco de la ventana y la disposición propia del dashboard
const ESCRITORIO = esEscritorio();
const MarcoEscritorio = lazy(() => import("../escritorio/MarcoEscritorio"));
const ShellEscritorio = lazy(() => import("../escritorio/ShellEscritorio").then(m => ({ default: m.ShellEscritorio })));
const MiniVentana = lazy(() => import("../escritorio/MiniVentana").then(m => ({ default: m.MiniVentana })));
const PrimerArranque = lazy(() => import("../escritorio/PrimerArranque").then(m => ({ default: m.PrimerArranque })));

// Texto que se muestra mientras se descarga una página diferida
const Cargando = ({ texto }: { texto: string }) => (
  <p className="p-8 text-sm font-semibold text-[var(--c-text-muted)]">{texto}</p>
);

// Envoltorio común de todas las rutas: tema visual, preferencia de animaciones y diálogo de
// confirmación. En la app de escritorio, además, el marco de la ventana.
function RootLayout() {
  const movimiento = useApariencia();
  const paleta = usePaleta();
  return (
    <ThemeProvider>
      {/* Animaciones según el ajuste: por defecto, lo que diga "reducir movimiento" del sistema */}
      <MotionConfig reducedMotion={movimiento}>
        {ESCRITORIO ? <Suspense fallback={null}><MarcoEscritorio /></Suspense> : <><Outlet /><AvisoDatosGuardados /></>}
        <AnfitrionConfirmar />
        {paleta}
      </MotionConfig>
    </ThemeProvider>
  );
}

// El dashboard: en la web pide sesión; en la app de escritorio es la disposición propia, sin exigirla
const dashboard = ESCRITORIO ? (
  <Suspense fallback={<div className="p-8"><EsqueletoSeccion /></div>}>
    <ShellEscritorio />
  </Suspense>
) : (
  <ProtectedRoute>
    <Suspense fallback={<Cargando texto="Cargando dashboard..." />}>
      <Dashboard />
    </Suspense>
  </ProtectedRoute>
);

// Mini ventana de la app de escritorio: una ventana aparte, sin el marco ni la navegación
function RaizMini() {
  const movimiento = useApariencia();
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion={movimiento}>
        <Suspense fallback={null}><MiniVentana /></Suspense>
      </MotionConfig>
    </ThemeProvider>
  );
}

export const router = createBrowserRouter([
  ...(ESCRITORIO ? [{ path: "/mini", element: <RaizMini />, errorElement: <ErrorDeRuta /> }] : []),
  {
    path: "/",
    element: <RootLayout />,
    // Si una ruta falla o no existe, se muestra un aviso en lugar de la pantalla en blanco
    errorElement: <ErrorDeRuta />,
    children: [
      { index: true, element: ESCRITORIO ? <Navigate to="/dashboard" replace /> : <Landing /> },
      { path: "dashboard", element: dashboard },
      {
        path: "configuracion", element: (
          <Suspense fallback={<div className="p-8"><EsqueletoSeccion /></div>}>
            {ESCRITORIO ? <ShellEscritorio pantalla="configuracion" /> : <PaginaConfiguracion />}
          </Suspense>
        )},
      ...(ESCRITORIO ? [{
        path: "bienvenida", element: (
          <Suspense fallback={<div className="p-8"><EsqueletoSeccion /></div>}>
            <PrimerArranque />
          </Suspense>
        )}] : []),
      { path: "auth", element: <Auth /> },
      { path: "restablecer", element: <Restablecer /> },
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
