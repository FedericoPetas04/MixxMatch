// =========================================================================
// MIXXMATCH FRONTEND - ACCESO (/auth)
// Iniciar sesión, crear cuenta y "¿Olvidaste tu contraseña?" (pide el link de recuperación por email).
// Al entrar o registrarse guarda la sesión y lleva al dashboard.
// =========================================================================

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { 
  Activity, ArrowLeft, Lock, Mail, MailCheck, User, Shield, KeyRound, ArrowRight, Loader2
} from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { authService } from '../../services/authService';
import { cn } from '../components/ui/utils';

// Tarjeta de acceso con sus tres modos: login, registro y recuperar
export function Auth() {
  // 'recuperar' es el formulario de "¿Olvidaste tu contraseña?" (no tiene pestaña propia)
  const [mode, setMode] = useState<'login' | 'register' | 'recuperar'>('login');
  const [linkEnviado, setLinkEnviado] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (mode === 'recuperar') {
        setLinkEnviado(await authService.solicitarRecuperacion(email));
        return;
      }
      if (mode === 'login') {
        const res = await authService.login(email, password);
        toast.success(res.mensaje || '¡Bienvenido de nuevo!');
      } else {
        const res = await authService.register(username, email, password);
        toast.success(res.mensaje || 'Cuenta creada exitosamente');
      }

      // Redirigir al dashboard tras autenticación exitosa
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.message || 'Ocurrió un error al procesar la solicitud');
    } finally {
      setIsLoading(false);
    }
  };

  const cambiarModo = (nuevo: typeof mode) => {
    setMode(nuevo);
    setLinkEnviado(null);
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden bg-[var(--c-bg)]">
      <Toaster position="bottom-right" richColors />

      {/* ----------------------------------------------------------------- */}
      {/* 1. EFECTOS DE LUZ Y FONDO AMBIENTAL                              */}
      {/* ----------------------------------------------------------------- */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[140px] bg-[var(--c-secondary-light)] opacity-60 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full blur-[140px] bg-[var(--c-primary-light)] opacity-60 pointer-events-none" />

      {/* ----------------------------------------------------------------- */}
      {/* 2. BOTÓN DE NAVEGACIÓN HACIA LA LANDING                            */}
      {/* ----------------------------------------------------------------- */}
      <Link 
        to="/" 
        className="absolute top-6 left-6 flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs bg-[var(--c-card-bg)] border border-[var(--c-border)] text-[var(--c-text-muted)] hover:text-[var(--c-text)] shadow-sm transition-all hover:scale-105 z-10"
      >
        <ArrowLeft className="w-4 h-4" /> Volver al inicio
      </Link>

      {/* ----------------------------------------------------------------- */}
      {/* 3. TARJETA CONTENEDORA PRINCIPAL                                 */}
      {/* ----------------------------------------------------------------- */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-full max-w-md p-8 md:p-10 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative z-10 space-y-8"
      >
        {/* Encabezado del Formulario */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-linear-to-br from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] mb-2">
            <Activity className="w-8 h-8 text-[var(--c-on-primary)]" />
          </div>
          <h1 className="text-3xl font-black tracking-tight">
            {mode === 'login' ? '¡Hola de nuevo!' : mode === 'register' ? 'Unite a MixxMatch' : 'Recuperá tu acceso'}
          </h1>
          <p className="text-xs font-semibold text-[var(--c-text-muted)] max-w-xs mx-auto leading-relaxed">
            {mode === 'login'
              ? 'Accedé a tu centro de control de audio, setups e inventario Hi-Fi.'
              : mode === 'register'
                ? 'Especializá tu cadena de sonido con cálculos de sinergia e ingeniería acústica.'
                : 'Ingresá el email de tu cuenta y te mandamos un link para crear una contraseña nueva.'}
          </p>
        </div>

        {/* Selector de Modo */}
        <div className="p-1 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] grid grid-cols-2 gap-1 font-bold text-xs">
          <button
            type="button"
            onClick={() => cambiarModo('login')}
            className={cn(
              "py-3 rounded-xl transition-all",
              mode === 'login'
                ? "bg-[var(--c-card-bg)] text-[var(--c-primary)] shadow-sm border border-[var(--c-border)]"
                : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
            )}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => cambiarModo('register')}
            className={cn(
              "py-3 rounded-xl transition-all",
              mode === 'register'
                ? "bg-[var(--c-card-bg)] text-[var(--c-primary)] shadow-sm border border-[var(--c-border)]"
                : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
            )}
          >
            Crear cuenta
          </button>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* 4. FORMULARIO CONECTADO AL BACKEND                                */}
        {/* ----------------------------------------------------------------- */}
        {mode === 'recuperar' && linkEnviado ? (
          <div className="space-y-6 text-center" role="status">
            <div className="p-5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] flex items-start gap-3 text-left">
              <MailCheck className="w-5 h-5 shrink-0 text-[var(--c-primary)]" />
              <p className="text-sm font-semibold text-[var(--c-text)] leading-relaxed">{linkEnviado}</p>
            </div>
            <p className="text-xs font-medium text-[var(--c-text-muted)]">El link vence en 30 minutos y sirve una sola vez.</p>
            <button
              type="button"
              onClick={() => cambiarModo('login')}
              className="w-full py-4 rounded-2xl font-extrabold text-sm text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] hover:scale-[1.02] active:scale-100 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Volver a iniciar sesión
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label htmlFor="acceso-usuario" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">
                Nombre de usuario
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
                <input
                  id="acceso-usuario"
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  pattern="[A-Za-z0-9_.\-]+"
                  title="Entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo"
                  autoComplete="username"
                  placeholder="fede_audio"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="acceso-email" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">
              Correo Electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
              <input
                id="acceso-email"
                type="email"
                required
                autoComplete="email"
                placeholder="usuario@ejemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors"
              />
            </div>
          </div>

          {mode !== 'recuperar' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="acceso-password" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">
                Contraseña
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => cambiarModo('recuperar')}
                  className="text-xs font-bold text-[var(--c-primary)] hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
              <input
                id="acceso-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={72}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors"
              />
            </div>
          </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-4 rounded-2xl font-extrabold text-sm text-[var(--c-on-primary)] bg-linear-to-r from-[var(--c-secondary-solid)] to-[var(--c-primary-solid)] shadow-[var(--c-shadow)] hover:scale-[1.02] active:scale-100 transition-all flex items-center justify-center gap-2 mt-6 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Conectando...
              </>
            ) : (
              <>
                {mode === 'login' ? 'Entrar' : mode === 'register' ? 'Crear mi cuenta' : 'Enviarme el link'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {mode === 'recuperar' && (
            <button
              type="button"
              onClick={() => cambiarModo('login')}
              className="w-full text-xs font-bold text-[var(--c-text-muted)] hover:text-[var(--c-text)] transition-colors"
            >
              Volver a iniciar sesión
            </button>
          )}
        </form>
        )}

        {/* Badge de Seguridad */}
        <p className="text-center text-xs font-medium text-[var(--c-text-muted)] flex items-center justify-center gap-1.5 pt-2">
          <Shield className="w-3.5 h-3.5 text-emerald-500" />
          Tu contraseña se guarda cifrada
        </p>
      </motion.div>
    </main>
  );
}