// =========================================================================
// MIXXMATCH FRONTEND - REGISTRO DE FUNCIONES POR PLATAFORMA
// Cada función de la app declara en qué plataformas está disponible (web, escritorio o ambas).
// Para que una función quede solo en la app de escritorio, se cambia su lista a ['escritorio']:
// la pestaña o el botón desaparecen de la web y <SoloEn> muestra el aviso correspondiente.
// Hoy todas están en las dos plataformas, salvo las que necesitan acceso nativo (EQ del sistema,
// EQ automático por salida, bandeja, atajo para comparar, Inicio, mini ventana, primer arranque,
// Dispositivos, enlaces mixxmatch://, avisos, barra de tareas y diagnóstico). La pestaña "desktop"
// es el Panel DAC en la web (lo que ve el navegador) y Dispositivos en la app (el control real de
// las salidas). "Abrir en la app" es solo de la web: en la app no tiene sentido.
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
    plataformas: ['web'],
    descripcion: 'Lo que el navegador puede ver de la salida de audio (frecuencia de mezcla, latencia, canales y salidas), el DAC del setup y una guía de bit-perfect. En la app de escritorio lo reemplaza Dispositivos.'
  },
  dispositivos: {
    nombre: 'Dispositivos',
    plataformas: ['escritorio'],
    descripcion: 'Las salidas de audio de Windows: salida predeterminada, formato (con vuelta atrás si no se confirma), volumen, silencio, Equalizer APO en cada una y aviso cuando un programa las usa en modo exclusivo.'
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
  archivosEq: {
    nombre: 'Abrir archivos de EQ',
    plataformas: ['web', 'escritorio'],
    descripcion: 'Arrastrar a la ventana un perfil .mixxeq o un texto de Equalizer APO, AutoEQ o squig.link (.txt) lo muestra en una vista previa, para aplicarlo o guardarlo en la cuenta. En la app también se abre con doble clic.'
  },
  abrirEnLaApp: {
    nombre: 'Abrir en la app',
    plataformas: ['web'],
    descripcion: 'Botón de la web que abre la app de escritorio en la ficha de un auricular o en un perfil de la cuenta (enlace mixxmatch://).'
  },
  enlacesApp: {
    nombre: 'Enlaces mixxmatch://',
    plataformas: ['escritorio'],
    descripcion: 'La app se abre con enlaces mixxmatch://abrir/… a una sección, a la ficha de un auricular o a un perfil de la cuenta. Nunca aplican nada solos.'
  },
  notificaciones: {
    nombre: 'Avisos de Windows',
    plataformas: ['escritorio'],
    descripcion: 'Avisos cuando el EQ automático cambia el perfil, cuando cambia la salida de audio o si Equalizer APO falla, según Configuración › Notificaciones.'
  },
  barraTareas: {
    nombre: 'Barra de tareas',
    plataformas: ['escritorio'],
    descripcion: 'Lista de saltos (perfiles recientes, sin EQ, encender o apagar) y botones en la miniatura de la ventana.'
  },
  actualizaciones: {
    nombre: 'Actualizaciones',
    plataformas: ['escritorio'],
    descripcion: 'La app instalada busca, descarga e instala versiones nuevas (canal estable o beta), y verifica la firma de cada una antes de descargarla.'
  },
  diagnostico: {
    nombre: 'Copiar diagnóstico',
    plataformas: ['escritorio'],
    descripcion: 'Arma un texto con la versión, el sistema, Equalizer APO, las salidas y los últimos errores, y lo deja en el portapapeles. Nada sale de la PC.'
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
