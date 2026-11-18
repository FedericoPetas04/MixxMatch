// =========================================================================
// MIXXMATCH FRONTEND - MI CUENTA
// Modal con tres secciones: perfil, preferencias (dónde escucha y lo que recuerda el recomendador)
// y seguridad (cambiar la contraseña y borrar la cuenta).
// =========================================================================

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { X, Mail, Lock, LogOut, Loader2, Trash2, SlidersHorizontal, ShieldCheck, User, MapPin } from 'lucide-react';
import { type Usuario } from '../../../services/authService';
import { cuentaService, ETIQUETA_AMBIENTE, type Ambiente, type PerfilUsuario } from '../../../services/cuentaService';
import { ETIQUETA_FIRMA, ETIQUETA_FORMA, type FormaAuricular } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';

type Seccion = 'perfil' | 'preferencias' | 'seguridad';

const CLASE_INPUT = 'w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-medium outline-none focus:border-[var(--c-primary)] transition-colors';
const CLASE_LABEL = 'text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block';

interface AccountModalProps {
  usuario: Usuario;
  onClose: () => void;
  onLogout: () => void;
  onCuentaEliminada: () => void;
}

// Modal "Mi Cuenta" con sus pestañas
export function AccountModal({ usuario, onClose, onLogout, onCuentaEliminada }: AccountModalProps) {
  const [seccion, setSeccion] = useState<Seccion>('perfil');
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);

  useEffect(() => {
    cuentaService.obtenerPerfil(usuario.id).then(setPerfil).catch(() => toast.error('No se pudo cargar tu perfil'));
  }, [usuario.id]);

  // Cerrar con Escape
  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [onClose]);

  const secciones: { id: Seccion; label: string; icon: typeof User }[] = [
    { id: 'perfil', label: 'Perfil', icon: User },
    { id: 'preferencias', label: 'Preferencias', icon: SlidersHorizontal },
    { id: 'seguridad', label: 'Seguridad', icon: ShieldCheck }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-cuenta"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6"
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-linear-to-br from-[var(--c-secondary)] to-[var(--c-primary)] flex items-center justify-center text-white text-xl font-black shadow-md">
            {usuario.username.charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 id="titulo-cuenta" className="text-xl font-black text-[var(--c-text)]">{usuario.username}</h2>
            <p className="text-xs font-semibold text-[var(--c-text-muted)]">
              {usuario.role === 'admin' ? 'Administrador de MixxMatch' : 'Miembro de MixxMatch'}
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Secciones de la cuenta" className="flex gap-2 p-1 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          {secciones.map(s => (
            <button
              key={s.id}
              role="tab"
              aria-selected={seccion === s.id}
              onClick={() => setSeccion(s.id)}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold transition-all",
                seccion === s.id ? "bg-[var(--c-primary)] text-white shadow-md" : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
              )}
            >
              <s.icon className="w-3.5 h-3.5" /> {s.label}
            </button>
          ))}
        </div>

        {seccion === 'perfil' && <SeccionPerfil usuario={usuario} perfil={perfil} onLogout={onLogout} />}
        {seccion === 'preferencias' && <SeccionPreferencias usuario={usuario} perfil={perfil} onCambio={setPerfil} />}
        {seccion === 'seguridad' && <SeccionSeguridad usuario={usuario} onCuentaEliminada={onCuentaEliminada} />}
      </motion.div>
    </div>
  );
}

// Fila de dato con ícono (email, rol, fecha de alta…)
function Dato({ icono: Icono, titulo, children }: { icono: typeof Mail; titulo: string; children: React.ReactNode }) {
  return (
    <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-1">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--c-text-muted)] flex items-center gap-1.5">
        <Icono className="w-3.5 h-3.5" /> {titulo}
      </span>
      <div className="text-sm font-bold text-[var(--c-text)]">{children}</div>
    </div>
  );
}

// Datos de la cuenta y cierre de sesión
function SeccionPerfil({ usuario, perfil, onLogout }: { usuario: Usuario; perfil: PerfilUsuario | null; onLogout: () => void }) {
  const desde = perfil?.created_at
    ? new Date(perfil.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '…';
  return (
    <div className="space-y-3">
      <Dato icono={Mail} titulo="Correo electrónico">{usuario.email}</Dato>
      <Dato icono={User} titulo="Miembro desde">{desde}</Dato>
      <button
        onClick={onLogout}
        className="w-full py-3.5 rounded-xl font-extrabold text-xs text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" /> Cerrar Sesión
      </button>
      <p className="text-[10px] text-center font-semibold text-[var(--c-text-muted)]">Cerrar sesión la cierra en todos tus dispositivos.</p>
    </div>
  );
}

// Dónde escucha y preferencias musicales
function SeccionPreferencias({ usuario, perfil, onCambio }: { usuario: Usuario; perfil: PerfilUsuario | null; onCambio: (p: PerfilUsuario) => void }) {
  const [guardando, setGuardando] = useState(false);
  if (!perfil) return <p className="text-sm font-semibold text-[var(--c-text-muted)]">Cargando…</p>;

  const prefs = perfil.musical_preferences || {};

  const guardarAmbiente = async (ambiente: Ambiente) => {
    setGuardando(true);
    try {
      await cuentaService.guardarPreferencias(usuario.id, { environment: ambiente });
      onCambio({ ...perfil, environment: ambiente });
      toast.success('Preferencia guardada');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const olvidarAsistente = async () => {
    setGuardando(true);
    try {
      await cuentaService.guardarPreferencias(usuario.id, { musical_preferences: null });
      onCambio({ ...perfil, musical_preferences: null });
      toast.success('El asistente va a volver a preguntarte desde cero');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className={cn(CLASE_LABEL, 'flex items-center gap-1.5')}><MapPin className="w-3.5 h-3.5" /> Dónde escuchás más</span>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(ETIQUETA_AMBIENTE) as Ambiente[]).map(a => (
            <button
              key={a}
              disabled={guardando}
              onClick={() => guardarAmbiente(a)}
              aria-pressed={perfil.environment === a}
              className={cn(
                "px-3 py-2.5 rounded-xl text-xs font-bold border transition-all text-left disabled:opacity-60",
                perfil.environment === a
                  ? "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-[var(--c-primary)]"
                  : "bg-[var(--c-bg)] border-[var(--c-border)] hover:border-[var(--c-primary)]"
              )}
            >
              {ETIQUETA_AMBIENTE[a]}
            </button>
          ))}
        </div>
        <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">El recomendador lo usa para elegir el tipo de fuente (dongle, portátil o de escritorio).</p>
      </div>

      <div className="space-y-2">
        <span className={CLASE_LABEL}>Lo que recuerda el recomendador</span>
        {prefs.genero || prefs.firma || prefs.forma ? (
          <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-bold space-y-1">
            {prefs.genero && <p>Género: <span className="text-[var(--c-primary)]">{prefs.genero}</span></p>}
            {prefs.firma && <p>Firma: <span className="text-[var(--c-primary)]">{ETIQUETA_FIRMA[prefs.firma] || prefs.firma}</span></p>}
            {prefs.forma && <p>Forma: <span className="text-[var(--c-primary)]">{prefs.forma === 'cualquiera' ? 'Indiferente' : ETIQUETA_FORMA[prefs.forma as FormaAuricular] || prefs.forma}</span></p>}
            <button onClick={olvidarAsistente} disabled={guardando} className="mt-2 text-[11px] font-extrabold text-rose-600 hover:underline disabled:opacity-60">
              Olvidar estas respuestas
            </button>
          </div>
        ) : (
          <p className="text-xs font-medium text-[var(--c-text-muted)]">Todavía no usaste el recomendador. Tus respuestas se guardan al aplicar una recomendación.</p>
        )}
      </div>
    </div>
  );
}

// Cambiar la contraseña y borrar la cuenta
function SeccionSeguridad({ usuario, onCuentaEliminada }: { usuario: Usuario; onCuentaEliminada: () => void }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [cambiando, setCambiando] = useState(false);
  const [confirmacion, setConfirmacion] = useState('');
  const [eliminando, setEliminando] = useState(false);

  const cambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nueva !== repetida) { toast.error('Las contraseñas nuevas no coinciden'); return; }
    if (nueva === actual) { toast.error('La contraseña nueva tiene que ser distinta de la actual'); return; }
    setCambiando(true);
    try {
      await cuentaService.cambiarPassword(actual, nueva);
      setActual(''); setNueva(''); setRepetida('');
      toast.success('Contraseña cambiada. Se cerraron tus otras sesiones.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCambiando(false);
    }
  };

  const eliminarCuenta = async () => {
    setEliminando(true);
    try {
      await cuentaService.eliminarCuenta(usuario.id);
      toast.success('Tu cuenta fue eliminada');
      onCuentaEliminada();
    } catch (err) {
      toast.error((err as Error).message);
      setEliminando(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={cambiarPassword} className="space-y-3">
        <h3 className="text-sm font-extrabold flex items-center gap-2"><Lock className="w-4 h-4 text-[var(--c-primary)]" /> Cambiar contraseña</h3>
        {[
          { id: 'pw-actual', label: 'Contraseña actual', valor: actual, set: setActual, auto: 'current-password' },
          { id: 'pw-nueva', label: 'Contraseña nueva', valor: nueva, set: setNueva, auto: 'new-password' },
          { id: 'pw-repetida', label: 'Repetir la nueva', valor: repetida, set: setRepetida, auto: 'new-password' }
        ].map(c => (
          <div key={c.id} className="space-y-1.5">
            <label htmlFor={c.id} className={CLASE_LABEL}>{c.label}</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
              <input
                id={c.id}
                type="password"
                required
                minLength={c.id === 'pw-actual' ? undefined : 8}
                maxLength={72}
                autoComplete={c.auto}
                value={c.valor}
                onChange={(e) => c.set(e.target.value)}
                className={CLASE_INPUT}
              />
            </div>
          </div>
        ))}
        <button
          type="submit"
          disabled={cambiando}
          className="w-full py-3.5 rounded-2xl font-extrabold text-sm text-white bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] shadow-[var(--c-shadow)] hover:scale-[1.02] active:scale-100 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none"
        >
          {cambiando ? <><Loader2 className="w-4 h-4 animate-spin" /> Guardando…</> : 'Cambiar contraseña'}
        </button>
      </form>

      <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/50 space-y-3">
        <h3 className="text-sm font-extrabold text-rose-700 flex items-center gap-2"><Trash2 className="w-4 h-4" /> Eliminar cuenta</h3>
        <p className="text-xs font-medium text-rose-800">
          Se borran tu cuenta, tus setups, tus perfiles de EQ y tu inventario. No se puede deshacer.
          Para confirmar, escribí tu nombre de usuario: <span className="font-black">{usuario.username}</span>
        </p>
        <input
          aria-label="Nombre de usuario para confirmar"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          className="w-full px-4 py-3 rounded-2xl bg-[var(--c-card-bg)] border border-rose-200 text-sm font-medium outline-none focus:border-rose-500"
        />
        <button
          onClick={eliminarCuenta}
          disabled={confirmacion !== usuario.username || eliminando}
          className="w-full py-3 rounded-xl font-extrabold text-xs text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none"
        >
          {eliminando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Eliminar mi cuenta
        </button>
      </div>
    </div>
  );
}
