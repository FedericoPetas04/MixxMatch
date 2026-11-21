// =========================================================================
// MIXXMATCH FRONTEND - PANEL DAC (WEB): LO QUE VE EL NAVEGADOR
// Lee lo que un navegador puede saber de la salida de audio, sin permisos especiales: la
// frecuencia de mezcla (la de la salida predeterminada del sistema), la latencia de salida, los
// canales y, si el navegador los da, los nombres de las salidas. El acceso al navegador se pasa
// como parámetro para poder testearlo sin uno.
// =========================================================================

// Lo que el navegador informa de la salida de audio (null = no lo informa)
export interface AudioDelNavegador {
  frecuenciaHz: number | null;
  latenciaMs: number | null;
  canales: number | null;
  // Nombres de las salidas; null si el navegador no los muestra sin un permiso
  salidas: string[] | null;
}

// Lo mínimo que se usa de un AudioContext y de la lista de dispositivos
interface ContextoDeAudio {
  sampleRate: number;
  baseLatency?: number;
  outputLatency?: number;
  destination: { maxChannelCount: number };
  close(): Promise<void>;
}
interface Dispositivo {
  kind: string;
  deviceId: string;
  label: string;
}
export interface EntornoDeAudio {
  crearContexto: () => ContextoDeAudio | null;
  listar: () => Promise<Dispositivo[]>;
}

// Entradas que Chromium agrega a la lista y no son salidas reales
const VIRTUALES = new Set(['default', 'communications']);

// Nombres de las salidas reales, sin repetir (null si el navegador no da ninguno)
export function nombresDeSalidas(dispositivos: Dispositivo[]): string[] | null {
  const nombres = dispositivos
    .filter(d => d.kind === 'audiooutput' && !VIRTUALES.has(d.deviceId))
    .map(d => d.label.trim())
    .filter(Boolean);
  return nombres.length > 0 ? [...new Set(nombres)] : null;
}

// Latencia de salida en milisegundos con un decimal (null si el navegador no la informa)
export function latenciaDe(base?: number, salida?: number): number | null {
  const total = (Number.isFinite(base) ? base! : 0) + (Number.isFinite(salida) ? salida! : 0);
  return total > 0 ? Math.round(total * 10000) / 10 : null;
}

// Texto de la latencia: "10,7 ms"
export const textoLatencia = (ms: number) => `${ms.toLocaleString('es-AR', { maximumFractionDigits: 1 })} ms`;

// Acceso real al audio del navegador
export function entornoDelNavegador(): EntornoDeAudio {
  return {
    crearContexto: () => {
      const Constructor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Constructor ? new Constructor() : null;
    },
    listar: () => (navigator.mediaDevices?.enumerateDevices ? navigator.mediaDevices.enumerateDevices() : Promise.resolve([]))
  };
}

// Lee lo que el navegador informa de la salida de audio
export async function leerAudioDelNavegador(entorno: EntornoDeAudio = entornoDelNavegador()): Promise<AudioDelNavegador> {
  let frecuenciaHz: number | null = null;
  let latenciaMs: number | null = null;
  let canales: number | null = null;
  const contexto = entorno.crearContexto();
  if (contexto) {
    try {
      frecuenciaHz = Number.isFinite(contexto.sampleRate) && contexto.sampleRate > 0 ? contexto.sampleRate : null;
      latenciaMs = latenciaDe(contexto.baseLatency, contexto.outputLatency);
      canales = contexto.destination.maxChannelCount > 0 ? contexto.destination.maxChannelCount : null;
    } finally {
      await contexto.close().catch(() => {});
    }
  }
  const salidas = await entorno.listar().then(nombresDeSalidas, () => null);
  return { frecuenciaHz, latenciaMs, canales, salidas };
}
