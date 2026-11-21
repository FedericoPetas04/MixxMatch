// =========================================================================
// MIXXMATCH FRONTEND - BOTÓN "ABRIR EN LA APP" (WEB)
// Abre la app de escritorio con un enlace mixxmatch:// (la ficha de un auricular o un perfil de la
// cuenta). Un sitio no puede saber si la app está instalada: después del clic se explica qué pasa
// y, si no se abrió, dónde descargarla. Solo aparece en la web (registro de funciones: abrirEnLaApp).
// =========================================================================

import React, { useState } from 'react';
import { Link } from 'react-router';
import { MonitorSmartphone } from 'lucide-react';
import { abrirEnLaApp } from '../../plataforma/enlaces';
import { funcionDisponible } from '../../plataforma/funciones';

// Botón chico con la ayuda que aparece después del clic
export function AbrirEnLaApp({ enlace, className = '' }: { enlace: string; className?: string }) {
  const [intentado, setIntentado] = useState(false);
  if (!funcionDisponible('abrirEnLaApp')) return null;
  return (
    <div className={`space-y-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => { setIntentado(true); abrirEnLaApp(enlace); }}
        className="px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--c-border)] bg-[var(--c-bg)] text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors inline-flex items-center gap-1.5"
        data-testid="abrir-en-la-app"
      >
        <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" /> Abrir en la app
      </button>
      {intentado && (
        <p className="text-[11px] font-medium text-[var(--c-text-muted)]" role="status" data-testid="abrir-en-la-app-ayuda">
          Si tenés MixxMatch para Windows, se abre sola (el navegador puede pedirte permiso). ¿No pasó nada?{' '}
          <Link to="/#descargar" className="font-extrabold text-[var(--c-primary)] hover:underline">Conseguí la app</Link>.
        </p>
      )}
    </div>
  );
}
