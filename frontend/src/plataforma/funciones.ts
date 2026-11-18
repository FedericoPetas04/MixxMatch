// =========================================================================
// MIXXMATCH FRONTEND - REGISTRO DE FUNCIONES POR PLATAFORMA
// Cada función de la app declara en qué plataformas está disponible (web, escritorio o ambas).
// Para que una función quede solo en la app de escritorio, se cambia su lista a ['escritorio']:
// la pestaña o el botón desaparecen de la web y <SoloEn> muestra el aviso correspondiente.
// Hoy todas están en las dos plataformas, salvo las del EQ del sistema (aplicarlo, EQ automático
// por salida, bandeja y atajo para comparar) y el Inicio de la app, que necesitan acceso nativo.
// =========================================================================

import { plataformaActual, type Plataforma } from './plataforma';

// Una función de la app y las plataformas donde está disponible
export interface DefinicionFuncion {
  nombre: string;
  plataformas: Plataforma[];
  // Qué hace, en una frase (documentación)
  descripcion?: string;
}

// Todas las funciones de la app y dónde está disponible cada una
export const FUNCIONES = {
  catalogo: { nombre: 'Catálogo', plataformas: ['web', 'escritorio'] },
  sinergia: { nombre: 'Sinergia', plataformas: ['web', 'escritorio'] },
  curvas: { nombre: 'Comparar curvas', plataformas: ['web', 'escritorio'] },
  perfiles: { nombre: 'Ecualizar', plataformas: ['web', 'escritorio'] },
  fuentesHiRes: { nombre: 'Fuentes Hi-Res', plataformas: ['web', 'escritorio'] },
  recomendador: { nombre: 'Recomendador', plataformas: ['web', 'escritorio'] },
  exportarEq: { nombre: 'Exportar e importar EQ', plataformas: ['web', 'escritorio'] },
  autoEq: {
    nombre: 'AutoEQ',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Calcula un EQ que lleva la medición del auricular hacia un target o hacia otro auricular. Corre en el navegador.'
  },
  escuchaEq: {
    nombre: 'Escuchar el EQ',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Reproduce un archivo de música local con el EQ aplicado (Web Audio), para comparar con y sin EQ.'
  },
  probarAntes: {
    nombre: 'Probá antes de comprar',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Ecualiza el auricular del usuario para que se parezca a otro, con AutoEQ y escucha.'
  },
  equiposPropios: { nombre: 'Equipos propios', plataformas: ['web', 'escritorio'] },
  configuracion: {
    nombre: 'Configuración',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Ajustes de la app, guardados en el navegador o en la PC. Cada ajuste declara en qué plataformas existe (configuracion/definicion.ts).'
  },
  panelDac: {
    nombre: 'Panel DAC',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Panel de configuración de salida. Es una simulación: no cambia el sistema.'
  },
  inicioEscritorio: {
    nombre: 'Inicio',
    plataformas: ['escritorio'],
    descripcion: 'Panel en vivo de la app de escritorio: salida de audio actual, perfil que suena, Equalizer APO y pasos pendientes.'
  },
  miniVentana: {
    nombre: 'Mini ventana',
    plataformas: ['escritorio'],
    descripcion: 'Ventana chica y siempre visible con el perfil que suena, para cambiarlo o comparar sin abrir la app.'
  },
  primerArranque: {
    nombre: 'Primer arranque',
    plataformas: ['escritorio'],
    descripcion: 'Tres pasos la primera vez: Equalizer APO, tu auricular y un perfil sonando.'
  },
  paletaComandos: {
    nombre: 'Paleta de comandos',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Ctrl+K: ir a una sección, buscar un equipo, cambiar el tema o un ajuste y, en la app, manejar el EQ del sistema.'
  },
  sinConexion: {
    nombre: 'Lectura sin conexión',
    plataformas: ['web', 'escritorio'],
    descripcion: 'El catálogo, las curvas y los perfiles ya vistos se pueden leer sin conexión, desde una copia local.'
  },
  aplicarEqSistema: {
    nombre: 'Aplicar el EQ al sistema',
    plataformas: ['escritorio'],
    descripcion: 'Escribe el EQ en Equalizer APO (Windows) desde la app de escritorio. Botón en la exportación de EQ.'
  },
  eqAutomatico: {
    nombre: 'EQ automático por salida',
    plataformas: ['escritorio'],
    descripcion: 'Al cambiar de salida de audio (auricular o DAC), hace sonar el perfil que se usó la última vez con ella.'
  },
  bandeja: {
    nombre: 'Bandeja del sistema',
    plataformas: ['escritorio'],
    descripcion: 'Ícono junto al reloj para encender, apagar o cambiar el EQ sin abrir la ventana; la app puede arrancar con Windows.'
  },
  atajoComparar: {
    nombre: 'Atajo para comparar',
    plataformas: ['escritorio'],
    descripcion: 'Atajo de teclado global que enciende y apaga el EQ, conservando el preamp para comparar al mismo volumen.'
  }
} satisfies Record<string, DefinicionFuncion>;

// Identificador de cualquier función del registro
export type IdFuncion = keyof typeof FUNCIONES;

// true si la función está disponible en la plataforma (por defecto, la actual)
export function funcionDisponible(id: IdFuncion, plataforma: Plataforma = plataformaActual()): boolean {
  return (FUNCIONES[id].plataformas as Plataforma[]).includes(plataforma);
}
