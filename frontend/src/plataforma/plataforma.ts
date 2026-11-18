// =========================================================================
// MIXXMATCH FRONTEND - PLATAFORMA (WEB O ESCRITORIO)
// Detecta si el frontend corre en el navegador o dentro de la app de escritorio (escritorio/, Electron)
// y define el contrato del puente nativo window.mixxmatchEscritorio que implementa escritorio/preload.js.
// La app de escritorio carga este mismo frontend construido con: npm run build:escritorio
// =========================================================================

// Dónde corre el frontend
export type Plataforma = 'web' | 'escritorio';

// Estado de Equalizer APO que informa la app de escritorio
export interface EstadoEqSistema {
  disponible: boolean;
  // Carpeta config de Equalizer APO
  ruta?: string;
  // Por qué no está disponible (por ejemplo, Equalizer APO no instalado)
  motivo?: string;
  // Si config.txt ya incluye MixxMatch.txt y si hay un EQ de MixxMatch sonando
  incluido?: boolean;
  activo?: boolean;
}

// Un perfil de EQ guardado en la app de escritorio (queda guardado al aplicarlo al sistema)
export interface PerfilGuardado {
  id: string;
  nombre: string;
  // Fecha ISO de la última vez que se aplicó
  actualizado: string;
}

// Tipo de salida de audio que informa Windows
export type TipoSalida = 'auriculares' | 'auricularConMicrofono' | 'parlantes' | 'linea' | 'digital' | 'hdmi' | 'red' | 'telefono';

// Una salida de audio (auricular, DAC, parlantes...). En Windows el ID es fijo; con la detección
// de respaldo (Chromium) el ID es el nombre y no se saben el tipo ni si tiene Equalizer APO.
export interface SalidaAudio {
  id: string;
  nombre: string;
  tipo: TipoSalida | null;
  // Si Equalizer APO está instalado en esta salida (null = no se sabe)
  apo: boolean | null;
}

// Perfil que suena con una salida de audio (EQ automático); el nombre sirve para mostrarla desconectada
export interface AsignacionSalida {
  salidaId: string;
  nombre: string;
  perfilId: string;
}

// Estado del EQ del sistema en la app de escritorio. El proceso principal lo manda cada vez que cambia.
export interface EstadoAppEscritorio {
  apo: EstadoEqSistema;
  perfiles: PerfilGuardado[];
  // Perfil que suena (null = sin EQ) y si está encendido (apagado = solo el preamp, para comparar)
  perfilActivo: string | null;
  encendido: boolean;
  // Preamp del perfil que suena, en dB (null = sin EQ o el perfil no tiene preamp)
  preampDb: number | null;
  // EQ automático: al cambiar de salida suena el perfil que se usó la última vez con ella
  eqAutomatico: boolean;
  asignaciones: AsignacionSalida[];
  // Salida predeterminada del sistema (null = no se pudo saber) y salidas conectadas
  salidaActual: SalidaAudio | null;
  salidas: SalidaAudio[];
  // Cómo se detectan: con el audio de Windows (ayudante nativo), con Chromium (respaldo) o simuladas (tests)
  deteccion: 'windows' | 'chromium' | 'prueba';
  // Atajo global para encender y apagar el EQ (null = sin atajo) y si quedó registrado
  atajo: string | null;
  atajoRegistrado: boolean;
  // Atajos globales que no se pudieron registrar porque otro programa ya los usa (clave de atajos.*)
  atajosFallidos: string[];
  // Arrancar con Windows (solo en la app empaquetada para Windows)
  arranqueDisponible: boolean;
  arrancarConSistema: boolean;
  // Si hay ícono en la bandeja (cerrar la ventana la oculta)
  bandeja: boolean;
  // Si la mini ventana está abierta
  miniAbierta: boolean;
  // Si todavía hay que ofrecer el primer arranque (no se completó ni se omitió, y no hay perfiles)
  primerArranquePendiente: boolean;
  // Último error al escribir en Equalizer APO
  ultimoError: string | null;
}

// Sistema operativo donde corre la app de escritorio
export type SistemaOperativo = 'windows' | 'mac' | 'linux';

// Lo que la app de escritorio puede hacer en este sistema. La interfaz lo consulta en lugar de dar
// por hecho que siempre es Windows con Equalizer APO.
export interface CapacidadesEscritorio {
  sistema: SistemaOperativo;
  // Motor que aplica el EQ a todo el sistema (null = este sistema no tiene)
  motorEq: 'equalizer-apo' | null;
  // De qué lado de la barra de título dibuja el sistema los botones de minimizar, maximizar y cerrar
  botonesVentana: 'derecha' | 'izquierda';
}

// Colores (#rrggbb) con los que la app de escritorio pinta el fondo de la ventana y los botones de
// la barra de título
export interface ColoresVentana {
  fondo: string;
  texto: string;
}

// Preferencias de la app de escritorio, por sección y clave. Se guardan en la PC y el proceso
// principal valida cada cambio contra su esquema (escritorio/preferencias.js). La lista de ajustes,
// con sus textos, está en configuracion/definicion.ts.
export type ValorPreferencia = boolean | number | string | null;
export type PreferenciasEscritorio = Record<string, Record<string, ValorPreferencia>>;

// Datos de la app para "Acerca de" y Avanzado
export interface InfoSistema {
  version: string;
  electron: string;
  chromium: string;
  carpetaDatos: string;
  carpetaRegistros: string;
  // Servidor al que se conecta la app (null = el predeterminado)
  apiUrl: string | null;
}

// Error de la ventana que se deja en el registro local de la app (nunca sale de la PC)
export interface InformeError {
  origen: 'pantalla' | 'ruta' | 'ventana' | 'promesa';
  mensaje: string;
  pila?: string;
}

// Opciones de la app de escritorio que se pueden cambiar
export interface OpcionesApp {
  eqAutomatico?: boolean;
  atajo?: string | null;
  arrancarConSistema?: boolean;
}

// Funciones nativas que la app de escritorio ofrece al frontend.
// La implementa escritorio/preload.js (Electron), que la inyecta en window.mixxmatchEscritorio;
// el frontend la usa a través de puenteEscritorio().
export interface PuenteEscritorio {
  version: string;
  capacidades: CapacidadesEscritorio;
  // Servidor elegido en las preferencias con el que arrancó la app (null = el del build)
  apiUrl: string | null;
  // Dispositivos de salida de audio del sistema
  listarDispositivosSalida(): Promise<{ id: string; nombre: string; predeterminado: boolean }[]>;
  // EQ a todo el sistema con Equalizer APO (Windows): texto paramétrico o GraphicEQ de MixxMatch.
  // Aplicar también guarda el perfil en la app (con su nombre) y, con el EQ automático, lo asocia a la salida actual.
  estadoEqSistema(): Promise<EstadoEqSistema>;
  aplicarEqSistema(textoApo: string, nombre?: string): Promise<void>;
  quitarEqSistema(): Promise<void>;
  // Nombre y texto de un perfil guardado en la app (para subirlo a la cuenta)
  textoPerfilGuardado(id: string): Promise<{ nombre: string; textoApo: string }>;
  // Estado del EQ del sistema y aviso cada vez que cambia (devuelve la función para dejar de escuchar)
  estadoApp(): Promise<EstadoAppEscritorio>;
  alCambiarEstadoApp(callback: (estado: EstadoAppEscritorio) => void): () => void;
  // Perfiles guardados: hacer sonar uno (null = sin EQ), encender o apagar, borrar y asociar a una salida
  usarPerfilGuardado(id: string | null): Promise<void>;
  encenderEq(encendido: boolean): Promise<void>;
  borrarPerfilGuardado(id: string): Promise<void>;
  asignarPerfilASalida(salidaId: string, id: string | null): Promise<void>;
  configurarApp(opciones: OpcionesApp): Promise<void>;
  // Lo que se puede leer del DAC sin un driver propio (null = no se sabe)
  obtenerEstadoDac(): Promise<{ frecuenciaHz: number; bits: number | null; exclusivo: boolean | null; buffer: number | null }>;
  // Preferencias: leer todas, cambiar una, volver una sección (o todas) a los valores iniciales y
  // aviso cada vez que cambian (devuelve la función para dejar de escuchar)
  preferencias: {
    leer(): Promise<PreferenciasEscritorio>;
    cambiar(ruta: string, valor: ValorPreferencia): Promise<void>;
    restablecer(seccion?: string): Promise<void>;
    alCambiar(callback: (preferencias: PreferenciasEscritorio) => void): () => void;
    // Guardar o traer todas las preferencias en un archivo que se elige con el diálogo del sistema
    // (false = el usuario canceló)
    exportar(): Promise<boolean>;
    importar(): Promise<boolean>;
  };
  // Sistema: datos de la app, abrir su carpeta de datos o de registros y reiniciarla
  sistema: {
    info(): Promise<InfoSistema>;
    abrirCarpeta(cual: 'datos' | 'registros'): Promise<void>;
    reiniciar(): Promise<void>;
    // Marca el primer arranque como hecho (o lo vuelve a ofrecer con false)
    primerArranque(hecho: boolean): Promise<void>;
    // Abre el programa de Equalizer APO donde se eligen las salidas de audio
    abrirConfigurador(): Promise<void>;
  };
  // Ventana: avisa los colores del tema activo (la app los recuerda para abrir igual la próxima vez)
  ventana: {
    tema(colores: ColoresVentana): Promise<void>;
    // Mini ventana (chica y siempre visible) y traer al frente la ventana principal
    abrirMini(): Promise<void>;
    cerrarMini(): Promise<void>;
    mostrarPrincipal(): Promise<void>;
  };
  // Diagnóstico: deja un error de la ventana en el registro local
  diagnostico: {
    informarError(informe: InformeError): Promise<void>;
  };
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

// Atajo: true si corre como app de escritorio
export const esEscritorio = () => plataformaActual() === 'escritorio';

// Devuelve el puente nativo de la app de escritorio, o null en la web
export function puenteEscritorio(): PuenteEscritorio | null {
  return typeof window !== 'undefined' ? window.mixxmatchEscritorio ?? null : null;
}
