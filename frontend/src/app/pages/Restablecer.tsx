// =========================================================================
// MIXXMATCH FRONTEND - CREAR UNA CONTRASEÑA NUEVA (LINK DEL EMAIL DE RECUPERACIÓN)
// El link llega como /restablecer#token=...: el token va en el fragmento para que
// el navegador no lo mande a ningún servidor. Se lee una vez y se borra de la barra.
// =========================================================================

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Activity, ArrowLeft, ArrowRight, Lock, Loader2, ShieldAlert } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { authService } from '../../services/authService';

const leerToken = (): string | null => new URLSearchParams(window.location.hash.slice(1)).get('token');

const claseInput = "w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors";

// Formulario de contraseña nueva (o aviso si el link no trae código)
export function Restablecer() {
  const [token] = useState(leerToken);
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  // Ya leído, el token se saca de la barra de direcciones (y del historial)
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (password !== confirmacion) {
      toast.error('Las dos contraseñas no coinciden');
      return;
    }
    setIsLoading(true);
    try {
      toast.success(await authService.restablecerPassword(token, password));
      setTimeout(() => navigate('/auth'), 1200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña');
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden bg-[var(--c-bg)]">
      <Toaster position="bottom-right" richColors />
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[140px] bg-[var(--c-secondary-light)] opacity-60 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full blur-[140px] bg-[var(--c-primary-light)] opacity-60 pointer-events-none" />

      <Link
        to="/auth"
        className="absolute top-6 left-6 flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs bg-[var(--c-card-bg)] border border-[var(--c-border)] text-[var(--c-text-muted)] hover:text-[var(--c-text)] shadow-sm transition-all hover:scale-105 z-10"
      >
        <ArrowLeft className="w-4 h-4" /> Volver a iniciar sesión
      </Link>

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-full max-w-md p-8 md:p-10 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative z-10 space-y-8"
      >
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-linear-to-br from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] mb-2">
            <Activity className="w-8 h-8 text-[var(--c-on-primary)]" />
          </div>
          <h1 className="text-3xl font-black tracking-tight">Contraseña nueva</h1>
          <p className="text-xs font-semibold text-[var(--c-text-muted)] max-w-xs mx-auto leading-relaxed">
            Elegí una contraseña de al menos 8 caracteres. Al guardarla se cierran todas tus sesiones abiertas.
          </p>
        </div>

        {!token ? (
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 shrink-0 text-[var(--c-primary)]" />
              <p className="text-sm font-semibold leading-relaxed">
                Este link no tiene un código válido. Abrí el link completo del email o pedí uno nuevo desde "¿Olvidaste tu contraseña?".
              </p>
            </div>
            <Link
              to="/auth"
              className="w-full py-4 rounded-2xl font-extrabold text-sm text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
            >
              Ir a iniciar sesión <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="password-nueva" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">
                Contraseña nueva
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
                <input
                  id="password-nueva"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={claseInput}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password-confirmacion" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">
                Repetila
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
                <input
                  id="password-confirmacion"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmacion}
                  onChange={(e) => setConfirmacion(e.target.value)}
                  className={claseInput}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 rounded-2xl font-extrabold text-sm text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] hover:scale-[1.02] active:scale-100 transition-all flex items-center justify-center gap-2 mt-6 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Guardando...</> : <>Guardar contraseña <ArrowRight className="w-4 h-4" /></>}
            </button>
          </form>
        )}
      </motion.div>
    </main>
  );
}
