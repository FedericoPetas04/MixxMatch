// =========================================================================
// MIXXMATCH FRONTEND - TEMAS VISUALES
// Lista de temas (claro, oscuro y paletas de color) con sus variables CSS (--c-*), el proveedor que
// aplica a toda la app el elegido en los ajustes (apariencia.tema) y el hook useTheme para cambiarlo.
// El proveedor también tiene la capa donde se dibujan los diálogos (Dialogo.tsx), con los colores
// del tema y fuera del contenido de la página.
//
// Para qué es cada color (ThemeProvider.test.ts mide cada par: 4,5:1 para texto y 3:1 para íconos
// y títulos grandes):
// - --c-primary: el color del tema como texto, ícono, borde o anillo de foco, sobre el fondo y la tarjeta.
// - --c-primary-solid y --c-on-primary: relleno de botones, pestaña activa, insignias y degradados
//   con texto, y la letra que va encima. En los temas oscuros el relleno es más profundo que
//   --c-primary, porque ningún tono sirve a la vez de relleno con letra blanca y de texto sobre la
//   tarjeta oscura; en Celeste y Amarillo el relleno conserva el color vivo y la letra es oscura.
// - --c-primary-light y --c-primary-dark: fondo y letra de las pastillas. En los temas oscuros,
//   --c-primary-dark es el tono claro.
// - --c-secondary-solid: inicio de los degradados que terminan en --c-primary-solid (botones,
//   avatar, logo) y relleno de los botones secundarios, siempre con la letra --c-on-primary.
// - --c-secondary: el secundario como texto, ícono, borde, curva B de Comparar y títulos con
//   degradado. Tiene que distinguirse de --c-primary, que dibuja la curva A.
// - --c-secondary-light y --c-secondary-dark: fondo y letra de las pastillas secundarias (en los
//   temas oscuros, --c-secondary-dark es el tono claro).
// - --c-accent: íconos, un control del ecualizador y el final del título grande de la landing.
// - --c-text-muted: texto suave, sobre el fondo y la tarjeta, siempre sin transparencia.
// =========================================================================

import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePreferencia } from '../../configuracion/usePreferencias';

// Identificadores de los temas disponibles
export type ThemeId = 'light' | 'dark' | 'lily' | 'haewon' | 'sullyoon' | 'bae' | 'jiwoo' | 'kyujin';

export const THEMES: { id: ThemeId; name: string; isDark: boolean; hex: string; vars: React.CSSProperties }[] = [
  {
    id: 'light', name: 'Claro', isDark: false, hex: '#FAFAFA',
    vars: {
      '--c-bg': '#FAFAFA', '--c-text': '#1f2937', '--c-text-muted': '#475569', '--c-border': '#e2e8f0',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#f8fafc', '--c-card-border': '#f1f5f9',
      '--c-primary': '#e11d48', '--c-primary-light': '#ffe4e6', '--c-primary-dark': '#be123c',
      '--c-primary-solid': '#e11d48', '--c-on-primary': '#ffffff',
      '--c-secondary': '#4f46e5', '--c-secondary-light': '#e0e7ff', '--c-secondary-dark': '#3730a3',
      '--c-secondary-solid': '#4f46e5',
      '--c-accent': '#b45309', '--c-accent-light': '#fef3c7', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#e2e8f0', '--c-shadow': 'rgba(0,0,0,0.04)'
    } as any
  },
  {
    id: 'dark', name: 'Oscuro', isDark: true, hex: '#111118',
    vars: {
      '--c-bg': '#111118', '--c-text': '#f3f4f6', '--c-text-muted': '#9ca3af', '--c-border': 'rgba(255,255,255,0.05)',
      '--c-card-bg': 'rgba(26,26,36,0.6)', '--c-card-bg-hover': '#1A1A24', '--c-card-border': 'rgba(255,255,255,0.05)',
      '--c-primary': '#f43f5e', '--c-primary-light': 'rgba(244,63,94,0.2)', '--c-primary-dark': '#fb7185',
      '--c-primary-solid': '#e11d48', '--c-on-primary': '#ffffff',
      '--c-secondary': '#818cf8', '--c-secondary-light': 'rgba(99,102,241,0.2)', '--c-secondary-dark': '#a5b4fc',
      '--c-secondary-solid': '#4f46e5',
      '--c-accent': '#fbbf24', '--c-accent-light': 'rgba(251,191,36,0.2)', '--c-header-bg': 'rgba(17,17,24,0.7)',
      '--c-badge-bg': '#1A1A24', '--c-badge-border': 'rgba(255,255,255,0.1)', '--c-shadow': 'rgba(0,0,0,0.3)'
    } as any
  },
  {
    id: 'lily', name: 'Celeste', isDark: false, hex: '#f0f9ff',
    vars: {
      '--c-bg': '#f0f9ff', '--c-text': '#0c4a6e', '--c-text-muted': '#0369a1', '--c-border': '#bae6fd',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#f0f9ff', '--c-card-border': '#e0f2fe',
      '--c-primary': '#0369a1', '--c-primary-light': '#e0f2fe', '--c-primary-dark': '#075985',
      '--c-primary-solid': '#0ea5e9', '--c-on-primary': '#082f49',
      '--c-secondary': '#2563eb', '--c-secondary-light': '#dbeafe', '--c-secondary-dark': '#1d4ed8',
      '--c-secondary-solid': '#60a5fa',
      '--c-accent': '#0891b2', '--c-accent-light': '#cffafe', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#bae6fd', '--c-shadow': 'rgba(14,165,233,0.15)'
    } as any
  },
  {
    id: 'haewon', name: 'Blanco', isDark: false, hex: '#ffffff',
    vars: {
      '--c-bg': '#ffffff', '--c-text': '#18181b', '--c-text-muted': '#64748b', '--c-border': '#e2e8f0',
      '--c-card-bg': '#f8fafc', '--c-card-bg-hover': '#f1f5f9', '--c-card-border': '#e2e8f0',
      '--c-primary': '#64748b', '--c-primary-light': '#f1f5f9', '--c-primary-dark': '#334155',
      '--c-primary-solid': '#64748b', '--c-on-primary': '#ffffff',
      '--c-secondary': '#475569', '--c-secondary-light': '#f8fafc', '--c-secondary-dark': '#475569',
      '--c-secondary-solid': '#475569',
      '--c-accent': '#8191a9', '--c-accent-light': '#f8fafc', '--c-header-bg': 'rgba(255, 255, 255, 0.8)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#e2e8f0', '--c-shadow': 'rgba(0,0,0,0.05)'
    } as any
  },
  {
    id: 'sullyoon', name: 'Azul', isDark: true, hex: '#020617',
    vars: {
      '--c-bg': '#020617', '--c-text': '#f8fafc', '--c-text-muted': '#94a3b8', '--c-border': '#1e293b',
      '--c-card-bg': 'rgba(15,23,42,0.8)', '--c-card-bg-hover': '#0f172a', '--c-card-border': '#1e293b',
      '--c-primary': '#3b82f6', '--c-primary-light': 'rgba(59,130,246,0.2)', '--c-primary-dark': '#60a5fa',
      '--c-primary-solid': '#2563eb', '--c-on-primary': '#ffffff',
      '--c-secondary': '#a5b4fc', '--c-secondary-light': 'rgba(99,102,241,0.2)', '--c-secondary-dark': '#c7d2fe',
      '--c-secondary-solid': '#4f46e5',
      '--c-accent': '#0ea5e9', '--c-accent-light': 'rgba(14,165,233,0.2)', '--c-header-bg': 'rgba(2,6,23,0.8)',
      '--c-badge-bg': '#0f172a', '--c-badge-border': '#1e293b', '--c-shadow': 'rgba(0,0,0,0.4)'
    } as any
  },
  {
    id: 'bae', name: 'Amarillo', isDark: false, hex: '#fefce8',
    vars: {
      '--c-bg': '#fefce8', '--c-text': '#713f12', '--c-text-muted': '#a16207', '--c-border': '#fef08a',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#fefce8', '--c-card-border': '#fef08a',
      '--c-primary': '#a16207', '--c-primary-light': '#fef08a', '--c-primary-dark': '#854d0e',
      '--c-primary-solid': '#eab308', '--c-on-primary': '#422006',
      '--c-secondary': '#92400e', '--c-secondary-light': '#fef3c7', '--c-secondary-dark': '#92400e',
      '--c-secondary-solid': '#f59e0b',
      '--c-accent': '#b45309', '--c-accent-light': '#fef3c7', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#fef08a', '--c-shadow': 'rgba(234,179,8,0.15)'
    } as any
  },
  {
    id: 'jiwoo', name: 'Magenta', isDark: true, hex: '#4c0519',
    vars: {
      '--c-bg': '#4c0519', '--c-text': '#ffe4e6', '--c-text-muted': '#fda4af', '--c-border': '#9f1239',
      '--c-card-bg': 'rgba(136,19,55,0.4)', '--c-card-bg-hover': 'rgba(136,19,55,0.8)', '--c-card-border': '#e11d48',
      '--c-primary': '#fb7185', '--c-primary-light': 'rgba(244,63,94,0.2)', '--c-primary-dark': '#fda4af',
      '--c-primary-solid': '#e11d48', '--c-on-primary': '#ffffff',
      '--c-secondary': '#fda4af', '--c-secondary-light': 'rgba(251,113,133,0.2)', '--c-secondary-dark': '#fecdd3',
      '--c-secondary-solid': '#be123c',
      '--c-accent': '#fda4af', '--c-accent-light': 'rgba(225,29,72,0.2)', '--c-header-bg': 'rgba(76,5,25,0.8)',
      '--c-badge-bg': '#881337', '--c-badge-border': '#9f1239', '--c-shadow': 'rgba(225,29,72,0.2)'
    } as any
  },
  {
    id: 'kyujin', name: 'Rosa', isDark: false, hex: '#fdf2f8',
    vars: {
      '--c-bg': '#fdf2f8', '--c-text': '#831843', '--c-text-muted': '#be185d', '--c-border': '#fbcfe8',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#fdf2f8', '--c-card-border': '#fce7f3',
      '--c-primary': '#d31c71', '--c-primary-light': '#fce7f3', '--c-primary-dark': '#be185d',
      '--c-primary-solid': '#d31c71', '--c-on-primary': '#ffffff',
      '--c-secondary': '#9d174d', '--c-secondary-light': '#fbcfe8', '--c-secondary-dark': '#9d174d',
      '--c-secondary-solid': '#db2777',
      '--c-accent': '#db2777', '--c-accent-light': '#fce7f3', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#fbcfe8', '--c-shadow': 'rgba(219,39,119,0.15)'
    } as any
  }
];

type ThemeContextType = {
  // Tema que se está mostrando
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  activeTheme: typeof THEMES[0];
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Capa al final del contenedor del tema donde se dibujan los diálogos (null hasta que se monta)
const CapaDialogosContext = createContext<HTMLElement | null>(null);
export function useCapaDialogos(): HTMLElement | null {
  return useContext(CapaDialogosContext);
}

const SISTEMA_OSCURO = '(prefers-color-scheme: dark)';

// true mientras el sistema está en modo oscuro
function useSistemaOscuro(): boolean {
  const [oscuro, setOscuro] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(SISTEMA_OSCURO).matches));
  useEffect(() => {
    const consulta = window.matchMedia?.(SISTEMA_OSCURO);
    if (!consulta) return;
    const alCambiar = () => setOscuro(consulta.matches);
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);
  return oscuro;
}

// Aplica las variables del tema elegido en los ajustes (apariencia.tema). Con "Seguir al sistema"
// usa el claro o el oscuro según el sistema, y cambia solo cuando el sistema cambia.
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [elegido, setElegido] = usePreferencia<string>('apariencia.tema');
  const sistemaOscuro = useSistemaOscuro();
  const themeId = (elegido === 'sistema' ? (sistemaOscuro ? 'dark' : 'light') : elegido) as ThemeId;
  const activeTheme = THEMES.find(t => t.id === themeId) ?? THEMES[0];

  const setThemeId = (id: ThemeId) => { setElegido(id).catch(() => {}); };
  const [capaDialogos, setCapaDialogos] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTheme.isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [activeTheme.isDark]);

  return (
    <ThemeContext.Provider value={{ themeId: activeTheme.id, setThemeId, activeTheme }}>
      <CapaDialogosContext.Provider value={capaDialogos}>
        <div
          style={activeTheme.vars}
          className="min-h-screen w-full transition-colors duration-700 font-sans relative selection:bg-[var(--c-primary-light)] selection:text-[var(--c-primary-dark)] bg-[var(--c-bg)] text-[var(--c-text)]"
        >
          {children}
          <div ref={setCapaDialogos} data-capa="dialogos" />
        </div>
      </CapaDialogosContext.Provider>
    </ThemeContext.Provider>
  );
}

// Tema activo y función para cambiarlo, desde cualquier componente
export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
