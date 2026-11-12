// =========================================================================
// MIXXMATCH - REGISTRO DE FUNCIONES POR PLATAFORMA
// Cada función de la app declara en qué plataformas está disponible.
// Para "capar" una función en la web y dejarla solo en escritorio, basta con
// cambiar su lista de plataformas a ['escritorio']: la pestaña o el botón
// desaparecen de la web y se muestra el aviso de SoloEn.
// Hoy, por decisión del 9/11/2026, todas siguen disponibles en las dos.
// =========================================================================
import { plataformaActual, type Plataforma } from './plataforma';

export interface DefinicionFuncion {
  nombre: string;
  plataformas: Plataforma[];
  // Notas para cuando se haga la app de escritorio
  candidataEscritorio?: string;
}

export const FUNCIONES = {
  catalogo: { nombre: 'Catálogo', plataformas: ['web', 'escritorio'] },
  sinergia: { nombre: 'Sinergia', plataformas: ['web', 'escritorio'] },
  curvas: { nombre: 'Curvas A/B', plataformas: ['web', 'escritorio'] },
  perfiles: { nombre: 'Perfiles DSP', plataformas: ['web', 'escritorio'] },
  fuentesHiRes: { nombre: 'Fuentes Hi-Res', plataformas: ['web', 'escritorio'] },
  recomendador: { nombre: 'Recomendador', plataformas: ['web', 'escritorio'] },
  exportarEq: { nombre: 'Exportar e importar EQ', plataformas: ['web', 'escritorio'] },
  autoEq: {
    nombre: 'AutoEQ',
    plataformas: ['web', 'escritorio'],
    candidataEscritorio: 'Corre entero en el navegador. Si se reserva para escritorio, la app podría además aplicar el resultado al sistema.'
  },
  escuchaEq: {
    nombre: 'Escuchar el EQ',
    plataformas: ['web', 'escritorio'],
    candidataEscritorio: 'Hoy procesa un archivo local con Web Audio. En escritorio podría ecualizar todo el audio del sistema.'
  },
  probarAntes: {
    nombre: 'Probá antes de comprar',
    plataformas: ['web', 'escritorio'],
    candidataEscritorio: 'Usa AutoEQ y la escucha: buen gancho para la app de escritorio si se decide reservarla.'
  },
  equiposPropios: { nombre: 'Equipos propios', plataformas: ['web', 'escritorio'] },
  panelDac: {
    nombre: 'Panel DAC',
    plataformas: ['web', 'escritorio'],
    candidataEscritorio: 'Hoy es una simulación. Con el puente nativo (obtenerEstadoDac) puede mostrar el DAC real.'
  },
  aplicarEqSistema: {
    nombre: 'Aplicar el EQ al sistema',
    plataformas: ['escritorio'],
    candidataEscritorio: 'Necesita el puente nativo (aplicarEqSistema). Todavía no tiene interfaz.'
  }
} satisfies Record<string, DefinicionFuncion>;

export type IdFuncion = keyof typeof FUNCIONES;

export function funcionDisponible(id: IdFuncion, plataforma: Plataforma = plataformaActual()): boolean {
  return (FUNCIONES[id].plataformas as Plataforma[]).includes(plataforma);
}
