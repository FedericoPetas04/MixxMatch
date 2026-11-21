// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: DEFINICIÓN DE LOS AJUSTES
// Todos los ajustes de la app, por sección: nombre, ayuda, palabras para el buscador, tipo, valor
// inicial y en qué plataformas existe cada uno. De acá salen la pantalla de Configuración y la
// validación de lo que se guarda en la web (en la app de escritorio valida además el proceso
// principal, con el mismo esquema en escritorio/preferencias.js; un test compara los dos).
// Sin React, para poder testearlo.
// =========================================================================

import { type Plataforma } from '../plataforma/plataforma';
import { revisarAtajo } from './atajos';

// Valor de un ajuste
export type Valor = boolean | number | string | null;
// Todos los ajustes: sección → clave → valor
export type Preferencias = Record<string, Record<string, Valor>>;

interface Base {
  nombre: string;
  ayuda?: string;
  // Otras palabras con las que el buscador lo encuentra
  palabras?: string;
  plataformas: Plataforma[];
}
export interface OpcionAjuste {
  valor: string | number;
  etiqueta: string;
  // Nombre en una plataforma, si ahí se llama distinto
  etiquetas?: Partial<Record<Plataforma, string>>;
  // Si falta, la opción está en las mismas plataformas que el ajuste
  plataformas?: Plataforma[];
}
export type Definicion = Base & (
  | { tipo: 'booleano'; inicial: boolean }
  | { tipo: 'opcion'; opciones: OpcionAjuste[]; inicial: string | number }
  | { tipo: 'numero'; min: number; max: number; paso: number; unidad: string; inicial: number }
  | { tipo: 'texto'; max: number; inicial: null }
  | { tipo: 'atajo'; inicial: string | null }
  | { tipo: 'url'; inicial: null }
);

export interface SeccionAjustes {
  id: string;
  nombre: string;
  descripcion: string;
  ajustes: Record<string, Definicion>;
}

const AMBAS: Plataforma[] = ['web', 'escritorio'];
const ESCRITORIO: Plataforma[] = ['escritorio'];

// Nombre de cada tema (los ids son los de ThemeProvider)
export const TEMAS: OpcionAjuste[] = [
  { valor: 'sistema', etiqueta: 'Seguir al sistema' },
  { valor: 'light', etiqueta: 'Claro' },
  { valor: 'dark', etiqueta: 'Oscuro' },
  { valor: 'lily', etiqueta: 'Celeste' },
  { valor: 'haewon', etiqueta: 'Blanco' },
  { valor: 'sullyoon', etiqueta: 'Azul' },
  { valor: 'bae', etiqueta: 'Amarillo' },
  { valor: 'jiwoo', etiqueta: 'Magenta' },
  { valor: 'kyujin', etiqueta: 'Rosa' }
];

export const SECCIONES: SeccionAjustes[] = [
  {
    id: 'general',
    nombre: 'General',
    descripcion: 'Cómo arranca y cómo se cierra MixxMatch.',
    ajustes: {
      seccionInicial: {
        tipo: 'opcion', inicial: 'predeterminada', plataformas: AMBAS,
        nombre: 'Sección de inicio',
        ayuda: 'La sección que se abre al entrar.',
        palabras: 'arranque abrir primera pantalla pestaña',
        opciones: [
          { valor: 'predeterminada', etiqueta: 'La de siempre' },
          { valor: 'inicio', etiqueta: 'Inicio', plataformas: ESCRITORIO },
          { valor: 'catalog', etiqueta: 'Catálogo' },
          { valor: 'synergy', etiqueta: 'Sinergia' },
          { valor: 'ecualizar', etiqueta: 'Ecualizar' },
          { valor: 'comparar', etiqueta: 'Comparar curvas' },
          { valor: 'probar', etiqueta: 'Probá antes de comprar' },
          { valor: 'sistema', etiqueta: 'EQ del sistema', plataformas: ESCRITORIO },
          { valor: 'sources', etiqueta: 'Fuentes Hi-Res' },
          { valor: 'desktop', etiqueta: 'Panel DAC', etiquetas: { escritorio: 'Dispositivos' } }
        ]
      },
      alCerrar: {
        tipo: 'opcion', inicial: 'bandeja', plataformas: ESCRITORIO,
        nombre: 'Al cerrar la ventana',
        ayuda: 'En la bandeja, el EQ automático y los atajos siguen funcionando.',
        palabras: 'salir minimizar segundo plano reloj',
        opciones: [
          { valor: 'bandeja', etiqueta: 'Seguir en la bandeja' },
          { valor: 'salir', etiqueta: 'Salir de MixxMatch' }
        ]
      },
      iniciarOculta: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Arrancar oculta en la bandeja',
        ayuda: 'Cuando MixxMatch arranca con Windows, no muestra la ventana.',
        palabras: 'minimizada inicio windows segundo plano'
      },
      confirmarSalir: {
        tipo: 'booleano', inicial: false, plataformas: ESCRITORIO,
        nombre: 'Preguntar antes de salir',
        ayuda: 'Pide confirmación al salir de la app.',
        palabras: 'confirmar cerrar'
      }
    }
  },
  {
    id: 'apariencia',
    nombre: 'Apariencia',
    descripcion: 'Tema, tamaño y movimiento de la interfaz.',
    ajustes: {
      tema: {
        tipo: 'opcion', inicial: 'sistema', plataformas: AMBAS,
        nombre: 'Tema',
        ayuda: '«Seguir al sistema» usa el claro o el oscuro según tu sistema.',
        palabras: 'color oscuro claro modo noche paleta',
        opciones: TEMAS
      },
      escala: {
        tipo: 'numero', min: 80, max: 150, paso: 10, unidad: '%', inicial: 100, plataformas: AMBAS,
        nombre: 'Tamaño de la interfaz',
        ayuda: 'Agranda o achica los textos y los controles.',
        palabras: 'escala zoom letra fuente grande chico'
      },
      densidad: {
        tipo: 'opcion', inicial: 'comoda', plataformas: AMBAS,
        nombre: 'Densidad',
        ayuda: 'Compacta deja menos espacio entre los elementos.',
        palabras: 'espacio compacto margen',
        opciones: [
          { valor: 'comoda', etiqueta: 'Cómoda' },
          { valor: 'compacta', etiqueta: 'Compacta' }
        ]
      },
      movimiento: {
        tipo: 'opcion', inicial: 'sistema', plataformas: AMBAS,
        nombre: 'Animaciones',
        ayuda: 'Reducidas quita los movimientos de la interfaz.',
        palabras: 'movimiento reducir transiciones accesibilidad',
        opciones: [
          { valor: 'sistema', etiqueta: 'Como diga el sistema' },
          { valor: 'reducir', etiqueta: 'Reducidas' },
          { valor: 'completo', etiqueta: 'Completas' }
        ]
      },
      barraPlegada: {
        tipo: 'booleano', inicial: false, plataformas: ESCRITORIO,
        nombre: 'Barra lateral en solo íconos',
        ayuda: 'Deja más lugar para el contenido.',
        palabras: 'plegar navegación menú'
      }
    }
  },
  {
    id: 'graficos',
    nombre: 'Gráficos',
    descripcion: 'Cómo se dibujan las curvas de respuesta.',
    ajustes: {
      rejilla: {
        tipo: 'booleano', inicial: true, plataformas: AMBAS,
        nombre: 'Rejilla',
        ayuda: 'Las líneas de fondo de los gráficos.',
        palabras: 'grilla líneas cuadrícula'
      },
      grosor: {
        tipo: 'opcion', inicial: 'normal', plataformas: AMBAS,
        nombre: 'Grosor de las curvas',
        palabras: 'línea trazo ancho',
        opciones: [
          { valor: 'fino', etiqueta: 'Fino' },
          { valor: 'normal', etiqueta: 'Normal' },
          { valor: 'grueso', etiqueta: 'Grueso' }
        ]
      },
      suavizado: {
        tipo: 'opcion', inicial: 0, plataformas: AMBAS,
        nombre: 'Suavizado inicial',
        ayuda: 'Con qué suavizado abre Comparar curvas. Se puede cambiar en la pantalla.',
        palabras: 'octava curvas comparar',
        opciones: [
          { valor: 0, etiqueta: 'Sin suavizar' },
          { valor: 12, etiqueta: '1/12 oct' },
          { valor: 6, etiqueta: '1/6 oct' },
          { valor: 3, etiqueta: '1/3 oct' }
        ]
      }
    }
  },
  {
    id: 'audio',
    nombre: 'Audio y EQ',
    descripcion: 'Con qué valores arrancan las herramientas y cómo se comporta el EQ del sistema.',
    ajustes: {
      splObjetivo: {
        tipo: 'opcion', inicial: 110, plataformas: AMBAS,
        nombre: 'Volumen objetivo de Sinergia',
        ayuda: 'El nivel con el que Sinergia calcula si tu fuente alcanza. 110 dB es la referencia.',
        palabras: 'spl potencia decibeles',
        opciones: [85, 100, 110, 115].map(v => ({ valor: v, etiqueta: `${v} dB SPL` }))
      },
      gananciaMaxAutoEq: {
        tipo: 'opcion', inicial: 12, plataformas: AMBAS,
        nombre: 'Ganancia máxima de AutoEQ',
        ayuda: 'El tope por banda con el que arranca AutoEQ. Se puede cambiar en cada cálculo.',
        palabras: 'límite banda filtro db',
        opciones: [6, 9, 12, 15].map(v => ({ valor: v, etiqueta: `±${v} dB` }))
      },
      formatoExportacion: {
        tipo: 'opcion', inicial: 'apo', plataformas: AMBAS,
        nombre: 'Formato de exportación',
        ayuda: 'El formato que aparece elegido al exportar un EQ.',
        palabras: 'exportar equalizer apo easyeffects poweramp wavelet',
        opciones: [
          { valor: 'apo', etiqueta: 'Equalizer APO / Peace' },
          { valor: 'easyeffects', etiqueta: 'EasyEffects (Linux)' },
          { valor: 'poweramp', etiqueta: 'Poweramp (Android)' },
          { valor: 'wavelet', etiqueta: 'Wavelet / GraphicEQ' }
        ]
      },
      eqAutomatico: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'EQ automático por salida',
        ayuda: 'Al cambiar de auricular o DAC suena el perfil que usaste la última vez con esa salida.',
        palabras: 'dispositivo cambiar auricular dac perfil'
      },
      salidaSinPerfil: {
        tipo: 'opcion', inicial: 'nada', plataformas: ESCRITORIO,
        nombre: 'En una salida sin perfil',
        ayuda: 'Qué suena al pasar a una salida a la que todavía no le elegiste perfil.',
        palabras: 'regla desconectar auricular parlantes',
        opciones: [
          { valor: 'nada', etiqueta: 'Sin EQ' },
          { valor: 'mantener', etiqueta: 'Lo que venía sonando' },
          { valor: 'porDefecto', etiqueta: 'El perfil por defecto' }
        ]
      },
      perfilPorDefecto: {
        tipo: 'texto', max: 64, inicial: null, plataformas: ESCRITORIO,
        nombre: 'Perfil por defecto',
        ayuda: 'El perfil guardado en la app que suena en las salidas sin perfil.',
        palabras: 'predeterminado'
      }
    }
  },
  {
    id: 'atajos',
    nombre: 'Atajos',
    descripcion: 'Atajos de teclado de MixxMatch.',
    ajustes: {
      alternarEq: {
        tipo: 'atajo', inicial: 'Ctrl+Alt+F9', plataformas: ESCRITORIO,
        nombre: 'Encender y apagar el EQ',
        ayuda: 'Apagado deja solo el preamp, para comparar al mismo volumen.',
        palabras: 'teclado comparar global'
      },
      perfilSiguiente: {
        tipo: 'atajo', inicial: null, plataformas: ESCRITORIO,
        nombre: 'Perfil siguiente',
        palabras: 'teclado cambiar global'
      },
      perfilAnterior: {
        tipo: 'atajo', inicial: null, plataformas: ESCRITORIO,
        nombre: 'Perfil anterior',
        palabras: 'teclado cambiar global'
      },
      mostrarVentana: {
        tipo: 'atajo', inicial: null, plataformas: ESCRITORIO,
        nombre: 'Mostrar MixxMatch',
        ayuda: 'Trae la ventana al frente.',
        palabras: 'teclado abrir global'
      },
      miniVentana: {
        tipo: 'atajo', inicial: null, plataformas: ESCRITORIO,
        nombre: 'Abrir o cerrar la mini ventana',
        ayuda: 'La ventana chica, siempre visible, con el perfil que suena.',
        palabras: 'teclado flotante compacta global'
      }
    }
  },
  {
    id: 'notificaciones',
    nombre: 'Notificaciones',
    descripcion: 'Qué te avisa MixxMatch cuando la ventana no está al frente.',
    ajustes: {
      cambioSalida: {
        tipo: 'booleano', inicial: false, plataformas: ESCRITORIO,
        nombre: 'Al cambiar de salida',
        ayuda: 'Cuando el sonido pasa a otro auricular, DAC o parlante.',
        palabras: 'aviso notificación dispositivo auricular conectar'
      },
      perfilAutomatico: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Cuando el EQ automático cambia el perfil',
        ayuda: 'Al cambiar de salida, qué perfil quedó sonando.',
        palabras: 'aviso notificación eq automático perfil'
      },
      errores: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Si no se puede aplicar el EQ',
        ayuda: 'Por ejemplo, si Equalizer APO no deja escribir su configuración.',
        palabras: 'aviso notificación error equalizer apo falla'
      },
      sonido: {
        tipo: 'booleano', inicial: false, plataformas: ESCRITORIO,
        nombre: 'Avisos con sonido',
        ayuda: 'Apagado, los avisos aparecen sin sonar encima de tu música.',
        palabras: 'silencio silenciosa notificación'
      }
    }
  },
  {
    id: 'actualizaciones',
    nombre: 'Actualizaciones',
    descripcion: 'Versiones nuevas de la app, verificadas antes de instalarlas.',
    ajustes: {
      automaticas: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Actualizar sola',
        ayuda: 'Busca versiones nuevas cada tanto y las descarga. Se instalan al reiniciar desde acá o al salir de la app.',
        palabras: 'versión nueva automática descargar instalar update'
      },
      canal: {
        tipo: 'opcion', inicial: 'estable', plataformas: ESCRITORIO,
        nombre: 'Canal',
        ayuda: 'Beta recibe antes las versiones nuevas, que pueden tener errores.',
        palabras: 'beta estable prueba versiones canal',
        opciones: [
          { valor: 'estable', etiqueta: 'Estable' },
          { valor: 'beta', etiqueta: 'Beta' }
        ]
      }
    }
  },
  {
    id: 'privacidad',
    nombre: 'Privacidad',
    descripcion: 'Qué guarda MixxMatch y dónde.',
    ajustes: {
      registroLocal: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Registro local de errores',
        ayuda: 'Anota los errores de la app en un archivo de tu PC, para poder diagnosticarlos. Nunca sale de tu PC.',
        palabras: 'log diagnóstico errores'
      }
    }
  },
  {
    id: 'avanzado',
    nombre: 'Avanzado',
    descripcion: 'Servidor, aceleración por hardware y diagnóstico.',
    ajustes: {
      apiUrl: {
        tipo: 'url', inicial: null, plataformas: ESCRITORIO,
        nombre: 'Servidor de MixxMatch',
        ayuda: 'La dirección del servidor al que se conecta la app. La app solo se conecta a esa dirección. Se aplica al reiniciar.',
        palabras: 'api backend url dirección host'
      },
      aceleracion: {
        tipo: 'booleano', inicial: true, plataformas: ESCRITORIO,
        nombre: 'Aceleración por hardware',
        ayuda: 'Usa la placa de video para dibujar la ventana. Apagala si ves la ventana en negro, con parpadeos o con rayas. Se aplica al reiniciar.',
        palabras: 'gpu placa video gráficos pantalla negra parpadeo rendimiento'
      }
    }
  }
];

// Una sección que no tiene ajustes guardados pero sí contenido propio en la pantalla
export interface SeccionPropia {
  id: string;
  nombre: string;
  descripcion: string;
  // Si falta, está en las dos plataformas
  plataformas?: Plataforma[];
}

export const SECCIONES_SIN_AJUSTES: SeccionPropia[] = [
  { id: 'dispositivos', nombre: 'Dispositivos', descripcion: 'La salida de audio de Windows y Equalizer APO.', plataformas: ESCRITORIO },
  { id: 'cuenta', nombre: 'Cuenta y respaldo', descripcion: 'Tu sesión y la copia de tus ajustes.' },
  { id: 'acerca', nombre: 'Acerca de', descripcion: 'Versión y fuentes de los datos.' }
];

const LARGO_URL = 200;

// Dirección de un servidor tal como se guarda ("https://host:puerto"), o null si no sirve
export function normalizarUrl(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length > LARGO_URL) return null;
  try {
    const url = new URL(valor.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) return null;
    return url.origin;
  } catch {
    return null;
  }
}

// ¿El ajuste (o una de sus opciones) existe en la plataforma?
export const enPlataforma = (item: { plataformas?: Plataforma[] }, plataforma: Plataforma) =>
  !item.plataformas || item.plataformas.includes(plataforma);

// Opciones de un ajuste disponibles en la plataforma, con el nombre que tienen ahí
export function opcionesDe(definicion: Definicion, plataforma: Plataforma): OpcionAjuste[] {
  if (definicion.tipo !== 'opcion') return [];
  return definicion.opciones
    .filter(o => enPlataforma(o, plataforma))
    .map(o => ({ ...o, etiqueta: o.etiquetas?.[plataforma] ?? o.etiqueta }));
}

// El valor tal como se guarda si cumple la definición; si no, undefined
export function limpiar(definicion: Definicion, valor: unknown): Valor | undefined {
  if (valor === null) return definicion.tipo === 'texto' || definicion.tipo === 'atajo' || definicion.tipo === 'url' ? null : undefined;
  switch (definicion.tipo) {
    case 'booleano': return typeof valor === 'boolean' ? valor : undefined;
    case 'opcion': return definicion.opciones.some(o => o.valor === valor) ? (valor as string | number) : undefined;
    case 'numero': {
      if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < definicion.min || valor > definicion.max) return undefined;
      const pasos = (valor - definicion.min) / definicion.paso;
      return Math.abs(pasos - Math.round(pasos)) < 1e-9 ? valor : undefined;
    }
    case 'texto':
      return typeof valor === 'string' && valor.length > 0 && valor.length <= definicion.max && !/[\r\n]/.test(valor) ? valor : undefined;
    case 'atajo': return typeof valor === 'string' ? revisarAtajo(valor).atajo : undefined;
    case 'url': return normalizarUrl(valor) ?? undefined;
  }
}

// Definición de la ruta "seccion.clave", o null si no existe
export function definicionDe(ruta: string): Definicion | null {
  const [seccion, clave, sobra] = ruta.split('.');
  if (sobra !== undefined) return null;
  const ajustes = SECCIONES.find(s => s.id === seccion)?.ajustes;
  return ajustes && Object.hasOwn(ajustes, clave) ? ajustes[clave] : null;
}

// Ajustes válidos de una plataforma a partir de cualquier valor: lo que falta o no sirve vuelve
// al inicial y lo que no es de la plataforma no se incluye
export function normalizar(crudo: unknown, plataforma: Plataforma): Preferencias {
  const c = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>;
  const limpias: Preferencias = {};
  for (const seccion of SECCIONES) {
    const leidas = (Object.hasOwn(c, seccion.id) && c[seccion.id] && typeof c[seccion.id] === 'object' ? c[seccion.id] : {}) as Record<string, unknown>;
    for (const [clave, definicion] of Object.entries(seccion.ajustes)) {
      if (!enPlataforma(definicion, plataforma)) continue;
      const propio = Object.hasOwn(leidas, clave) ? limpiar(definicion, leidas[clave]) : undefined;
      (limpias[seccion.id] ??= {})[clave] = propio === undefined ? definicion.inicial : propio;
    }
  }
  return limpias;
}

// Ajustes de una plataforma con todos los valores iniciales
export const iniciales = (plataforma: Plataforma): Preferencias => normalizar(null, plataforma);

// Texto sin tildes ni mayúsculas, para comparar en el buscador
export const sinTildes = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Un ajuste encontrado por el buscador
export interface AjusteEncontrado {
  seccion: SeccionAjustes;
  clave: string;
  ruta: string;
  definicion: Definicion;
}

// Ajustes de la plataforma, opcionalmente filtrados por el texto buscado (todas las palabras tienen
// que aparecer en el nombre, la ayuda, las palabras clave, las opciones o el nombre de la sección)
export function buscarAjustes(texto: string, plataforma: Plataforma): AjusteEncontrado[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  const encontrados: AjusteEncontrado[] = [];
  for (const seccion of SECCIONES) {
    for (const [clave, definicion] of Object.entries(seccion.ajustes)) {
      if (!enPlataforma(definicion, plataforma)) continue;
      const pajar = sinTildes([
        definicion.nombre, definicion.ayuda ?? '', definicion.palabras ?? '', seccion.nombre,
        ...opcionesDe(definicion, plataforma).map(o => o.etiqueta)
      ].join(' '));
      if (palabras.every(p => pajar.includes(p))) encontrados.push({ seccion, clave, ruta: `${seccion.id}.${clave}`, definicion });
    }
  }
  return encontrados;
}
