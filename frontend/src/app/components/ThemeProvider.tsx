// =========================================================================
// MIXXMATCH FRONTEND - TEMAS VISUALES
// Lista de temas (claro, oscuro y paletas de color) con sus variables CSS (--c-*), el proveedor que
// aplica a toda la app el elegido en los ajustes (apariencia.tema) y el hook useTheme para cambiarlo.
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
      '--c-secondary': '#4f46e5', '--c-secondary-light': '#e0e7ff', '--c-secondary-dark': '#3730a3',
      '--c-accent': '#d97706', '--c-accent-light': '#fef3c7', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#e2e8f0', '--c-shadow': 'rgba(0,0,0,0.04)'
    } as any
  },
  {
    id: 'dark', name: 'Oscuro', isDark: true, hex: '#111118',
    vars: {
      '--c-bg': '#111118', '--c-text': '#f3f4f6', '--c-text-muted': '#9ca3af', '--c-border': 'rgba(255,255,255,0.05)',
      '--c-card-bg': 'rgba(26,26,36,0.6)', '--c-card-bg-hover': '#1A1A24', '--c-card-border': 'rgba(255,255,255,0.05)',
      '--c-primary': '#f43f5e', '--c-primary-light': 'rgba(244,63,94,0.2)', '--c-primary-dark': '#e11d48',
      '--c-secondary': '#6366f1', '--c-secondary-light': 'rgba(99,102,241,0.2)', '--c-secondary-dark': '#4f46e5',
      '--c-accent': '#fbbf24', '--c-accent-light': 'rgba(251,191,36,0.2)', '--c-header-bg': 'rgba(17,17,24,0.7)',
      '--c-badge-bg': '#1A1A24', '--c-badge-border': 'rgba(255,255,255,0.1)', '--c-shadow': 'rgba(0,0,0,0.3)'
    } as any
  },
  {
    id: 'lily', name: 'Celeste', isDark: false, hex: '#f0f9ff',
    vars: {
      '--c-bg': '#f0f9ff', '--c-text': '#0c4a6e', '--c-text-muted': '#0284c7', '--c-border': '#bae6fd',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#f0f9ff', '--c-card-border': '#e0f2fe',
      '--c-primary': '#0ea5e9', '--c-primary-light': '#e0f2fe', '--c-primary-dark': '#0369a1',
      '--c-secondary': '#3b82f6', '--c-secondary-light': '#dbeafe', '--c-secondary-dark': '#1d4ed8',
      '--c-accent': '#06b6d4', '--c-accent-light': '#cffafe', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#bae6fd', '--c-shadow': 'rgba(14,165,233,0.15)'
    } as any
  },
  {
    id: 'haewon', name: 'Blanco', isDark: false, hex: '#ffffff',
    vars: {
      '--c-bg': '#ffffff', '--c-text': '#18181b', '--c-text-muted': '#64748b', '--c-border': '#e2e8f0',
      '--c-card-bg': '#f8fafc', '--c-card-bg-hover': '#f1f5f9', '--c-card-border': '#e2e8f0',
      '--c-primary': '#64748b', '--c-primary-light': '#f1f5f9', '--c-primary-dark': '#334155',
      '--c-secondary': '#94a3b8', '--c-secondary-light': '#f8fafc', '--c-secondary-dark': '#475569',
      '--c-accent': '#cbd5e1', '--c-accent-light': '#f8fafc', '--c-header-bg': 'rgba(255, 255, 255, 0.8)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#e2e8f0', '--c-shadow': 'rgba(0,0,0,0.05)'
    } as any
  },
  {
    id: 'sullyoon', name: 'Azul', isDark: true, hex: '#020617',
    vars: {
      '--c-bg': '#020617', '--c-text': '#f8fafc', '--c-text-muted': '#94a3b8', '--c-border': '#1e293b',
      '--c-card-bg': 'rgba(15,23,42,0.8)', '--c-card-bg-hover': '#0f172a', '--c-card-border': '#1e293b',
      '--c-primary': '#3b82f6', '--c-primary-light': 'rgba(59,130,246,0.2)', '--c-primary-dark': '#2563eb',
      '--c-secondary': '#6366f1', '--c-secondary-light': 'rgba(99,102,241,0.2)', '--c-secondary-dark': '#4f46e5',
      '--c-accent': '#0ea5e9', '--c-accent-light': 'rgba(14,165,233,0.2)', '--c-header-bg': 'rgba(2,6,23,0.8)',
      '--c-badge-bg': '#0f172a', '--c-badge-border': '#1e293b', '--c-shadow': 'rgba(0,0,0,0.4)'
    } as any
  },
  {
    id: 'bae', name: 'Amarillo', isDark: false, hex: '#fefce8',
    vars: {
      '--c-bg': '#fefce8', '--c-text': '#713f12', '--c-text-muted': '#a16207', '--c-border': '#fef08a',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#fefce8', '--c-card-border': '#fef08a',
      '--c-primary': '#eab308', '--c-primary-light': '#fef08a', '--c-primary-dark': '#ca8a04',
      '--c-secondary': '#f59e0b', '--c-secondary-light': '#fef3c7', '--c-secondary-dark': '#d97706',
      '--c-accent': '#fbbf24', '--c-accent-light': '#fef3c7', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
      '--c-badge-bg': '#ffffff', '--c-badge-border': '#fef08a', '--c-shadow': 'rgba(234,179,8,0.15)'
    } as any
  },
  {
    id: 'jiwoo', name: 'Magenta', isDark: true, hex: '#4c0519',
    vars: {
      '--c-bg': '#4c0519', '--c-text': '#ffe4e6', '--c-text-muted': '#fda4af', '--c-border': '#9f1239',
      '--c-card-bg': 'rgba(136,19,55,0.4)', '--c-card-bg-hover': 'rgba(136,19,55,0.8)', '--c-card-border': '#e11d48',
      '--c-primary': '#f43f5e', '--c-primary-light': 'rgba(244,63,94,0.2)', '--c-primary-dark': '#e11d48',
      '--c-secondary': '#fb7185', '--c-secondary-light': 'rgba(251,113,133,0.2)', '--c-secondary-dark': '#f43f5e',
      '--c-accent': '#e11d48', '--c-accent-light': 'rgba(225,29,72,0.2)', '--c-header-bg': 'rgba(76,5,25,0.8)',
      '--c-badge-bg': '#881337', '--c-badge-border': '#9f1239', '--c-shadow': 'rgba(225,29,72,0.2)'
    } as any
  },
  {
    id: 'kyujin', name: 'Rosa', isDark: false, hex: '#fdf2f8',
    vars: {
      '--c-bg': '#fdf2f8', '--c-text': '#831843', '--c-text-muted': '#be185d', '--c-border': '#fbcfe8',
      '--c-card-bg': '#ffffff', '--c-card-bg-hover': '#fdf2f8', '--c-card-border': '#fce7f3',
      '--c-primary': '#db2777', '--c-primary-light': '#fce7f3', '--c-primary-dark': '#be185d',
      '--c-secondary': '#ec4899', '--c-secondary-light': '#fbcfe8', '--c-secondary-dark': '#db2777',
      '--c-accent': '#f472b6', '--c-accent-light': '#fce7f3', '--c-header-bg': 'rgba(255, 255, 255, 0.6)',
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

  useEffect(() => {
    if (activeTheme.isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [activeTheme.isDark]);

  return (
    <ThemeContext.Provider value={{ themeId: activeTheme.id, setThemeId, activeTheme }}>
      <div 
        style={activeTheme.vars} 
        className="min-h-screen w-full transition-colors duration-700 font-sans relative selection:bg-[var(--c-primary-light)] selection:text-[var(--c-primary-dark)] bg-[var(--c-bg)] text-[var(--c-text)]"
      >
        {children}
      </div>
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
