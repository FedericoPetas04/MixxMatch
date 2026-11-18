// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN EN LA WEB (/configuracion)
// La pantalla de Configuración como página propia de la web, con el logo y la vuelta al dashboard.
// Se llega desde el menú del usuario. En la app de escritorio la misma pantalla va dentro de la
// disposición de escritorio (escritorio/ShellEscritorio.tsx).
// =========================================================================

import React, { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Activity, ArrowLeft } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { authService } from '../services/authService';
import { Configuracion } from './Configuracion';

const AccountModal = lazy(() => import('../app/pages/dashboard/AccountModal').then(m => ({ default: m.AccountModal })));

// Página de Configuración de la web
export function PaginaConfiguracion() {
  const [usuario] = useState(() => authService.getUsuarioActual());
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const navigate = useNavigate();

  const cerrarSesion = async () => {
    await authService.logout();
    toast.success('Sesión finalizada');
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-[var(--c-bg)]">
      <Toaster position="bottom-right" richColors />
      <header className="px-4 md:px-8 py-3 md:py-4 border-b border-[var(--c-border)] bg-[var(--c-header-bg)] backdrop-blur-md sticky top-0 z-20 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
          <Activity className="w-6 h-6 text-[var(--c-primary)]" aria-hidden="true" />
          <span className="font-extrabold text-xl tracking-tight text-[var(--c-primary)]">MixxMatch</span>
        </Link>
        <Link to={usuario ? '/dashboard' : '/'} className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] shadow-sm transition-all">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {usuario ? 'Volver al dashboard' : 'Volver al inicio'}
        </Link>
      </header>

      <main className="p-4 md:p-8">
        <div className="max-w-5xl mx-auto">
          <Configuracion usuario={usuario} onAbrirCuenta={() => setCuentaAbierta(true)} />
        </div>
      </main>

      <AnimatePresence>
        {cuentaAbierta && usuario && (
          <Suspense fallback={null}>
            <AccountModal usuario={usuario} onClose={() => setCuentaAbierta(false)} onLogout={cerrarSesion} onCuentaEliminada={() => navigate('/')} />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}
