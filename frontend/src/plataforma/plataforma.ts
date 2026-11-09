// =========================================================================
// MIXXMATCH - PLATAFORMA (WEB O ESCRITORIO)
// Preparado para la futura app de escritorio. Hoy todo corre como "web".
//
// La app de escritorio va a cargar este mismo frontend construido con:
//   npm run build:escritorio   (vite build --mode escritorio)
// y, además, va a exponer un puente nativo en window.mixxmatchEscritorio
// (por ejemplo desde el preload de Electron o un comando de Tauri).
// =========================================================================

export type Plataforma = 'web' | 'escritorio';

// Funciones nativas que la app de escritorio va a ofrecer al frontend.
// Es un contrato: todavía no hay implementación. Cuando exista, la app de escritorio
// lo inyecta en window.mixxmatchEscritorio y el frontend lo usa a través de puenteEscritorio().
export interface PuenteEscritorio {
  version: string;
  // Dispositivos de salida de audio del sistema
  listarDispositivosSalida(): Promise<{ id: string; nombre: string; predeterminado: boolean }[]>;
  // Aplicar un EQ paramétrico a nivel de sistema (por ejemplo vía Equalizer APO o un driver propio)
  aplicarEqSistema(textoApo: string): Promise<void>;
  // Configuración real del DAC: frecuencia de muestreo, modo exclusivo, buffer
  obtenerEstadoDac(): Promise<{ frecuenciaHz: number; bits: number; exclusivo: boolean; buffer: number }>;
}

declare global {
  interface Window {
    mixxmatchEscritorio?: PuenteEscritorio;
  }
}

// Se considera escritorio si el build se hizo en modo "escritorio" o si la app nativa inyectó el puente
export function plataformaActual(): Plataforma {
  if (import.meta.env.MODE === 'escritorio') return 'escritorio';
  if (typeof window !== 'undefined' && window.mixxmatchEscritorio) return 'escritorio';
  return 'web';
}

export const esEscritorio = () => plataformaActual() === 'escritorio';

// Devuelve el puente nativo si existe (null en la web o si la app de escritorio todavía no lo implementa)
export function puenteEscritorio(): PuenteEscritorio | null {
  return typeof window !== 'undefined' ? window.mixxmatchEscritorio ?? null : null;
}
