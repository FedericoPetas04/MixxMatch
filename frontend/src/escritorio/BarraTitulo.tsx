// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - BARRA DE TÍTULO DE LA VENTANA
// La ventana de la app no tiene marco: esta barra hace de barra de título. Sirve para arrastrar la
// ventana y muestra el logo, la pantalla actual, si el servidor responde (y, sin conexión, de cuándo
// son los datos guardados que se ven), el buscador que abre la paleta de comandos (Ctrl+K) y el
// selector de tema.
// Los botones de minimizar, maximizar y cerrar los dibuja el sistema encima, con los colores del
// tema; la barra les deja el lugar libre (variables titlebar-area-* de la ventana).
// =========================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Activity, ArrowLeft, Check, Palette, Search } from 'lucide-react';
import { EVENTO_ABRIR_PALETA } from '../comandos/usePaleta';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../app/components/ui/utils';
import { THEMES, useTheme } from '../app/components/ThemeProvider';
import { puenteEscritorio } from '../plataforma/plataforma';
import { useConexion, type EstadoConexion } from '../services/conexion';
import { textoFechaCopia, useDatosGuardados } from '../services/cache';

// Lugar que ocupan los botones de la ventana cuando el sistema no lo informa
const ANCHO_BOTONES = '140px';

const CLASE_BOTON = 'sin-arrastre h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-colors text-[var(--c-text-muted)] hover:text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';

// Texto y explicación de cada estado de la conexión
const CONEXION: Record<EstadoConexion, { texto: string; detalle: string; punto: string }> = {
  comprobando: { texto: 'Comprobando…', detalle: 'Comprobando la conexión con el servidor de MixxMatch.', punto: 'bg-[var(--c-text-muted)]' },
  conectado: { texto: 'Conectado', detalle: 'El servidor de MixxMatch responde. Tocá para volver a comprobar.', punto: 'bg-emerald-500' },
  'sin-conexion': {
    texto: 'Sin conexión',
    detalle: 'No se pudo conectar con el servidor de MixxMatch. El EQ del sistema y los perfiles guardados en la app siguen funcionando. Tocá para volver a comprobar.',
    punto: 'bg-amber-500'
  }
};

// Si el servidor responde; al tocarlo vuelve a comprobar
function EstadoDeConexion() {
  const { conexion, comprobar } = useConexion();
  const guardados = useDatosGuardados();
  const { texto, detalle, punto } = CONEXION[conexion];
  // Sin conexión y con datos guardados en pantalla, dice de cuándo son
  const conCopia = conexion !== 'conectado' && guardados !== null;
  return (
    <button
      type="button"
      onClick={() => { comprobar(); }}
      title={conCopia ? `${detalle} Los datos que se ven son los guardados el ${textoFechaCopia(guardados)}.` : detalle}
      data-testid="estado-conexion"
      data-conexion={conexion}
      className={CLASE_BOTON}
    >
      <span aria-hidden="true" className={cn('w-2 h-2 rounded-full', punto)} />
      <span>{texto}</span>
      {conCopia && <span data-testid="datos-guardados" className="font-semibold">· datos del {textoFechaCopia(guardados)}</span>}
    </button>
  );
}

// Botón con la lista de temas de la app
function SelectorDeTema() {
  const { themeId, setThemeId } = useTheme();
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);

  // Se cierra al hacer clic afuera o con Escape
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    };
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTeclear);
    };
  }, [abierto]);

  return (
    <div className="relative sin-arrastre" ref={contenedor}>
      <button
        type="button"
        onClick={() => setAbierto(v => !v)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label="Tema de la app"
        title="Tema de la app"
        className={cn(CLASE_BOTON, 'px-2')}
      >
        <Palette className="w-4 h-4" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div
            role="menu"
            aria-label="Temas"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 p-2 w-52 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] shadow-xl z-[60] flex flex-col gap-1"
          >
            {THEMES.map(t => (
              <button
                key={t.id}
                type="button"
                role="menuitemradio"
                aria-checked={themeId === t.id}
                onClick={() => { setThemeId(t.id); setAbierto(false); }}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-colors text-left',
                  themeId === t.id
                    ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]'
                    : 'text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)]'
                )}
              >
                <span aria-hidden="true" className="w-4 h-4 rounded-full border border-black/10 shadow-inner" style={{ backgroundColor: t.hex }} />
                <span className="flex-1">{t.name}</span>
                {themeId === t.id && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface Props {
  // Nombre de la pantalla actual ('' si no tiene)
  pantalla: string;
  // Fuera del dashboard se muestra el botón para volver a la app
  conVolver: boolean;
}

// Barra de título: arrastra la ventana y muestra dónde estás
export function BarraTitulo({ pantalla, conVolver }: Props) {
  const botonesALaIzquierda = puenteEscritorio()?.capacidades.botonesVentana === 'izquierda';
  // El sistema informa el área libre de la barra; lo que queda a cada lado es de sus botones
  const lugarDeBotones: React.CSSProperties = botonesALaIzquierda
    ? { paddingLeft: 'env(titlebar-area-x, 80px)' }
    : { paddingRight: `calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, calc(100vw - ${ANCHO_BOTONES})))` };

  return (
    <header
      data-testid="barra-titulo"
      style={lugarDeBotones}
      className="@container/barra zona-arrastre h-10 shrink-0 flex items-center border-b border-[var(--c-border)] bg-[var(--c-bg)] relative z-30"
    >
      <div className="flex-1 min-w-0 flex items-center gap-3 px-3">
        <div className="flex items-center gap-2 shrink-0">
          <Activity className="w-4 h-4 text-[var(--c-primary)]" aria-hidden="true" />
          <span className="font-extrabold text-sm tracking-tight text-[var(--c-primary)]">MixxMatch</span>
        </div>
        {pantalla && (
          <>
            <span aria-hidden="true" className="w-px h-4 bg-[var(--c-border)]" />
            <p data-testid="pantalla-actual" className="text-xs font-bold text-[var(--c-text-muted)] truncate">{pantalla}</p>
          </>
        )}
        <div className="flex-1" />
        {conVolver && (
          <Link to="/dashboard" className={cn(CLASE_BOTON, 'border border-[var(--c-border)] bg-[var(--c-card-bg)]')}>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Volver a la app
          </Link>
        )}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_PALETA))}
          aria-label="Buscar (Ctrl+K)"
          title="Buscar una sección, un ajuste, un equipo o una acción"
          data-testid="abrir-paleta"
          className={cn(CLASE_BOTON, 'border border-[var(--c-border)] bg-[var(--c-card-bg)] pr-1.5')}
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden @min-[56rem]/barra:inline">Buscar</span>
          <kbd className="text-[10px] font-bold border border-[var(--c-border)] rounded-md px-1 py-px">Ctrl+K</kbd>
        </button>
        <EstadoDeConexion />
        <SelectorDeTema />
      </div>
    </header>
  );
}
