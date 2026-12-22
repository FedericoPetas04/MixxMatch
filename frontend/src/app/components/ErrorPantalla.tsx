// =========================================================================
// MIXXMATCH FRONTEND - AVISO ANTE ERRORES DE PANTALLA
// Evita la pantalla en blanco cuando un componente falla o una sección no se puede descargar:
//  - LimiteDeError envuelve una parte de la pantalla; si falla, muestra el aviso en su lugar y el
//    resto (navegación, cadena, modales) sigue andando.
//  - ErrorDeRuta es el aviso de último recurso del router (también para rutas que no existen).
// En la app de escritorio el error queda en el registro local (nunca sale de la PC).
// =========================================================================

import React from 'react';
import { Link, useRouteError } from 'react-router';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { ThemeProvider } from './ThemeProvider';
import { esEscritorio, puenteEscritorio } from '../../plataforma/plataforma';
import { describirError, esRutaInexistente, resumirError } from './errores';

// Deja el error en la consola y, en la app de escritorio, en el registro local
function informarError(origen: 'pantalla' | 'ruta', error: unknown) {
  console.error(`MixxMatch (${origen}):`, error);
  puenteEscritorio()?.diagnostico.informarError({ origen, ...resumirError(error) }).catch(() => {});
}

// En la app de escritorio, los errores que nadie atajó (de un evento o de una promesa) también
// quedan en el registro local. En la web no hace nada.
export function registrarErroresDeVentana() {
  const puente = puenteEscritorio();
  if (!puente) return;
  window.addEventListener('error', evento => {
    puente.diagnostico.informarError({ origen: 'ventana', ...resumirError(evento.error ?? evento.message) }).catch(() => {});
  });
  window.addEventListener('unhandledrejection', evento => {
    puente.diagnostico.informarError({ origen: 'promesa', ...resumirError(evento.reason) }).catch(() => {});
  });
}

const CLASE_BOTON = 'px-5 py-2.5 rounded-xl text-xs font-extrabold transition-opacity hover:opacity-90 inline-flex items-center justify-center gap-2';

// Tarjeta con el aviso y las acciones para seguir
function AvisoDeError({ error, onReintentar, conInicio }: { error: unknown; onReintentar: () => void; conInicio?: boolean }) {
  const aviso = describirError(error);
  return (
    <div role="alert" data-testid="error-pantalla" className="p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm text-center space-y-4 max-w-lg mx-auto">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center">
        <AlertTriangle className="w-6 h-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-extrabold text-[var(--c-text)]">{aviso.titulo}</h2>
      <p className="text-sm font-medium text-[var(--c-text-muted)]">{aviso.detalle}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button type="button" onClick={onReintentar} className={`${CLASE_BOTON} bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md`}>
          <RotateCcw className="w-4 h-4" aria-hidden="true" /> Probar de nuevo
        </button>
        {conInicio && (
          <Link to="/" className={`${CLASE_BOTON} border border-[var(--c-border)] bg-[var(--c-card-bg)] text-[var(--c-text)]`}>
            Ir al inicio
          </Link>
        )}
      </div>
    </div>
  );
}

interface LimiteProps {
  children: React.ReactNode;
  // Cuando cambia (por ejemplo, la sección activa), se vuelve a intentar mostrar el contenido
  reiniciarCon?: unknown;
}

// Muestra el aviso en lugar de su contenido cuando un componente de adentro falla
export class LimiteDeError extends React.Component<LimiteProps, { error: unknown; hayError: boolean }> {
  state = { error: null as unknown, hayError: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, hayError: true };
  }

  componentDidCatch(error: unknown) {
    informarError('pantalla', error);
  }

  componentDidUpdate(anteriores: LimiteProps) {
    if (this.state.hayError && anteriores.reiniciarCon !== this.props.reiniciarCon) this.reintentar();
  }

  reintentar = () => this.setState({ error: null, hayError: false });

  render() {
    if (this.state.hayError) return <AvisoDeError error={this.state.error} onReintentar={this.reintentar} />;
    return this.props.children;
  }
}

// Aviso del router cuando una ruta falla o no existe (ocupa toda la pantalla, con el tema aplicado)
export function ErrorDeRuta() {
  const error = useRouteError();
  // Una ruta que no existe no es una falla: se avisa en pantalla pero no se informa
  React.useEffect(() => { if (!esRutaInexistente(error)) informarError('ruta', error); }, [error]);

  return (
    <ThemeProvider>
      {/* En la app de escritorio la ventana no tiene marco: esta franja sirve para arrastrarla */}
      {esEscritorio() && <div aria-hidden="true" className="zona-arrastre fixed top-0 inset-x-0 h-10" />}
      <div className="min-h-screen flex items-center justify-center p-6">
        <AvisoDeError error={error} onReintentar={() => window.location.reload()} conInicio />
      </div>
    </ThemeProvider>
  );
}
