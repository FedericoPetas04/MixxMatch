// =========================================================================
// MIXXMATCH FRONTEND - SERVICIO DEL CATÁLOGO
// Tipos y etiquetas de auriculares y fuentes, lectura del catálogo (incluye los equipos propios del
// usuario) y conversión de cada equipo al formato común CatalogItem que usan las pantallas.
// =========================================================================

import { apiFetch } from './api';
import { equiposPropiosService } from './equiposPropiosService';

// Valores de los enums de la base (database/migrations/002_catalogo_datos_abiertos.sql)
export type FormaAuricular = 'over_ear' | 'on_ear' | 'in_ear' | 'earbud';
// Diseño acústico del auricular
export type DisenoAcustico = 'abierto' | 'semi_abierto' | 'cerrado';
// Tipo de transductor (driver)
export type TipoTransductor = 'dinamico' | 'planar_magnetico' | 'balanced_armature' | 'electrostatico' | 'hibrido' | 'otro';

export const ETIQUETA_FORMA: Record<FormaAuricular, string> = {
  over_ear: 'Over-ear',
  on_ear: 'On-ear',
  in_ear: 'IEM',
  earbud: 'Earbud'
};

export const ETIQUETA_DISENO: Record<DisenoAcustico, string> = {
  abierto: 'Abierto',
  semi_abierto: 'Semi-abierto',
  cerrado: 'Cerrado'
};

export const ETIQUETA_TRANSDUCTOR: Record<TipoTransductor, string> = {
  dinamico: 'Dinámico',
  planar_magnetico: 'Planar magnético',
  balanced_armature: 'Balanced armature',
  electrostatico: 'Electrostático',
  hibrido: 'Híbrido',
  otro: 'Otro'
};

export const ETIQUETA_TIPO_FUENTE: Record<string, string> = {
  DAC: 'DAC',
  amplificador: 'Amplificador',
  DAP: 'Reproductor (DAP)',
  interfaz_audio: 'Interfaz de audio',
  'DAC/Amp': 'DAC/Amp',
  receptor_bluetooth: 'Receptor Bluetooth'
};

// Cómo se obtuvo la sensibilidad (columna sensitivity_basis, viene de The Phone Path)
export const SENSIBILIDAD_DUDOSA = new Set([
  'unit-not-stated-by-maker', 'not-published-by-maker', 'maker-document-unreachable', 'maker-reference-inconsistent'
]);

// Auricular tal como lo devuelve /headphones
export interface HeadphoneDB {
  id: string;
  brand: string;
  model: string;
  impedance_ohms: number | string;
  sensitivity_db_mw: number | string | null;
  sensitivity_db_v?: number | string | null;
  sensitivity_basis?: string | null;
  sound_signature: string | null;
  sound_signature_origin?: string | null;
  form_factor: FormaAuricular | null;
  acoustic_design?: DisenoAcustico | null;
  driver_type?: TipoTransductor | null;
  needs_energizer?: boolean;
  // Trae su propio DAC y amplificador (USB o inalámbrico): suena sin fuente aparte (migración 008)
  dac_integrado?: boolean;
  tiene_medicion?: boolean;
  perfiles_oficiales?: number;
  sensitivity_published?: string | null;
  // Desvío de la medición respecto de la mediana de su forma (dB): base de la firma heurística y del asistente
  desvio_firma?: DesvioFirma | null;
}

// Desvío de la medición respecto del target, por zona (de donde sale la firma)
export interface DesvioFirma {
  graves: number;
  presencia: number;
  agudos: number;
}

// Normaliza texto para búsquedas: sin tildes y en minúsculas ("Cálido" = "calido")
export const normalizarTexto = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Etiquetas de las firmas sonoras (valores del enum firmas_sonoras_tipos)
export const ETIQUETA_FIRMA: Record<string, string> = {
  neutro: 'Neutro',
  calido: 'Cálido',
  brillante: 'Brillante',
  V: 'En V',
  analitico: 'Analítico',
  oscuro: 'Oscuro'
};

// Potencia de salida en mW por impedancia de carga. Claves: "32", "300", "bal_32"
export type PotenciaSalida = Record<string, number>;

// Fuente (DAC, amplificador, DAP…) tal como la devuelve /sources
export interface SourceDB {
  id: string;
  brand: string;
  model: string;
  type: string;
  power_output_mw: PotenciaSalida | null;
  power_output_basis?: Record<string, string> | null;
  power_rated_output?: 'se' | 'bal' | null;
  output_impedance_ohms?: number | string | null;
  max_output_vrms?: number | string | null;
  output_noise_uv?: number | string | null;
  snr_db?: number | string | null;
  sinad_db?: number | string | null;
  dynamic_range_db?: number | string | null;
  pcm_max_khz?: number | string | null;
  pcm_max_bits?: number | null;
  dsd_max?: number | null;
  data_confidence?: string | null;
  sound_profile?: string;
  exclusive_mode?: boolean;
  form_factor?: 'desktop' | 'portable' | 'dongle';
}

// Respuesta de GET /headphones/:id y GET /sources/:id: la fila completa más la procedencia
export interface DetalleEquipo {
  id: string;
  brand: string;
  model: string;
  source_url?: string | null;
  fuente_datos?: { id: string | null; nombre: string | null; licencia: string | null; atribucion: string | null } | null;
  mediciones?: { id: string; reviewer: string; rig: string | null; source_name: string; is_preferred: boolean }[];
  [campo: string]: unknown;
}

// Procedencia de un dato del catálogo, con licencia y atribución
export interface FuenteDatos {
  id: string;
  nombre: string;
  url: string;
  licencia: string;
  atribucion: string;
  version_snapshot: string | null;
}

// Formato común de auriculares y fuentes que usan todas las pantallas
export interface CatalogItem {
  id: string;
  name: string;
  brand: string;
  model: string;
  type: 'headphone' | 'source';
  impedance?: number;
  sensitivity?: number | null;
  sensitivityBasis?: string | null;
  sensitivityPublished?: string | null;
  signatureDeviation?: DesvioFirma | null;
  signature?: string;
  signatureOrigin?: string | null;
  headphoneForm?: FormaAuricular | null;
  acousticDesign?: DisenoAcustico | null;
  driverType?: TipoTransductor | null;
  needsEnergizer?: boolean;
  // Auricular con DAC y amplificador propios: la cadena no necesita fuente
  dacIntegrado?: boolean;
  hasMeasurement?: boolean;
  officialProfiles?: number;
  power?: string;
  powerOutput?: PotenciaSalida | null;
  outputImpedance?: number | null;
  typeLabel?: string;
  formFactor?: SourceDB['form_factor'];
  // Equipo propio del usuario (no está en el catálogo público)
  propio?: boolean;
  rawHeadphone?: HeadphoneDB;
  rawSource?: SourceDB;
}

const numeroONull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

interface MedicionPotencia {
  ohms: number;
  mw: number;
  balanceada: boolean;
}

// Normaliza las claves de power_output_mw a { ohms, mw }
export function medicionesPotencia(power: PotenciaSalida | null | undefined): MedicionPotencia[] {
  if (!power || typeof power !== 'object') return [];
  return Object.entries(power)
    .map(([clave, mw]) => {
      const ohms = Number(clave.match(/\d+(\.\d+)?/)?.[0]);
      return { ohms, mw: Number(mw), balanceada: clave.toLowerCase().startsWith('bal') };
    })
    .filter(m => m.ohms > 0 && m.mw > 0)
    .sort((a, b) => a.ohms - b.ohms || Number(a.balanceada) - Number(b.balanceada));
}

/**
 * Estima la potencia (mW) que entrega la fuente sobre una carga dada a partir de las mediciones single-ended:
 *  - entre dos impedancias conocidas interpola en escala log-log (la potencia sigue una ley de potencias con Z),
 *  - por encima de la mayor impedancia la salida queda limitada por voltaje (P ∝ 1/Z),
 *  - por debajo de la menor se toma el valor medido como estimación conservadora.
 * Devuelve null si la fuente no tiene datos.
 */
export function potenciaEnCarga(power: PotenciaSalida | null | undefined, impedancia: number): number | null {
  const mediciones = medicionesPotencia(power);
  if (mediciones.length === 0 || !(impedancia > 0)) return null;

  const se = mediciones.filter(m => !m.balanceada);
  const puntos = se.length > 0 ? se : mediciones;
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];

  if (impedancia <= primero.ohms) return primero.mw;
  if (impedancia >= ultimo.ohms) return ultimo.mw * (ultimo.ohms / impedancia);

  const i = puntos.findIndex(p => p.ohms >= impedancia);
  const a = puntos[i - 1];
  const b = puntos[i];
  const t = Math.log(impedancia / a.ohms) / Math.log(b.ohms / a.ohms);
  return Math.exp(Math.log(a.mw) + t * (Math.log(b.mw) - Math.log(a.mw)));
}

// Resumen corto para tarjetas: 32 Ω y 300 Ω (las cargas típicas de IEM y de over-ear de alta impedancia)
export function formatearPotencia(power: PotenciaSalida | null | undefined): string {
  const mediciones = medicionesPotencia(power);
  if (mediciones.length === 0) return 'Sin dato de potencia';
  const tipicas = mediciones.filter(m => m.ohms === 32 || m.ohms === 300);
  const mostrar = tipicas.length > 0 ? tipicas : mediciones.slice(0, 2);
  return mostrar
    .map(m => `${m.mw >= 100 ? Math.round(m.mw) : Number(m.mw.toFixed(1))} mW @ ${m.ohms}Ω${m.balanceada ? ' (bal)' : ''}`)
    .join(' • ');
}

// Lectura del catálogo y de las fichas
export const catalogService = {
  async getHeadphones(): Promise<HeadphoneDB[]> {
    const data = await apiFetch<{ headphones?: HeadphoneDB[] }>('/headphones', {
      errorPorDefecto: 'Error al cargar auriculares'
    });
    return data.headphones || [];
  },

  async getSources(): Promise<SourceDB[]> {
    const data = await apiFetch<{ sources?: SourceDB[] }>('/sources', {
      errorPorDefecto: 'Error al cargar fuentes DAC/Amp'
    });
    return data.sources || [];
  },

  // Detalle completo de un equipo (todas las columnas, procedencia y, en auriculares, las mediciones).
  // Manda el token si hay sesión: la ficha de un equipo propio solo la ve su dueño
  async getHeadphoneDetalle(id: string): Promise<DetalleEquipo> {
    return apiFetch<DetalleEquipo>(`/headphones/${id}`, { auth: true, errorPorDefecto: 'No se pudo cargar la ficha del auricular' });
  },

  async getSourceDetalle(id: string): Promise<DetalleEquipo> {
    return apiFetch<DetalleEquipo>(`/sources/${id}`, { auth: true, errorPorDefecto: 'No se pudo cargar la ficha de la fuente' });
  },

  // Procedencia y licencias de los datos (hay que mostrar la atribución)
  async getFuentesDatos(): Promise<FuenteDatos[]> {
    const data = await apiFetch<{ fuentes?: FuenteDatos[] }>('/fuentes-datos', {
      errorPorDefecto: 'Error al cargar las fuentes de datos'
    });
    return data.fuentes || [];
  },

  // Catálogo completo. Con sesión, suma los equipos propios del usuario (marcados con propio: true)
  async getAllCatalog(usuarioId?: string): Promise<CatalogItem[]> {
    const [headphones, sources, propios] = await Promise.all([
      this.getHeadphones(),
      this.getSources(),
      usuarioId
        ? equiposPropiosService.listar(usuarioId).catch(() => ({ headphones: [] as HeadphoneDB[], sources: [] as SourceDB[] }))
        : Promise.resolve({ headphones: [] as HeadphoneDB[], sources: [] as SourceDB[] })
    ]);

    return [
      ...propios.headphones.map(h => ({ ...mapearAuricular(h), propio: true })),
      ...headphones.map(mapearAuricular),
      ...propios.sources.map(s => ({ ...mapearFuente(s), propio: true })),
      ...sources.map(mapearFuente)
    ];
  }
};

// Convierte un auricular de la API en CatalogItem
export function mapearAuricular(h: HeadphoneDB): CatalogItem {
  return {
    id: h.id,
    name: `${h.brand} ${h.model}`,
    brand: h.brand,
    model: h.model,
    type: 'headphone',
    impedance: Number(h.impedance_ohms),
    sensitivity: numeroONull(h.sensitivity_db_mw),
    sensitivityBasis: h.sensitivity_basis,
    sensitivityPublished: h.sensitivity_published,
    signatureDeviation: h.desvio_firma || null,
    signature: h.sound_signature || undefined,
    signatureOrigin: h.sound_signature_origin,
    headphoneForm: h.form_factor,
    acousticDesign: h.acoustic_design,
    driverType: h.driver_type,
    needsEnergizer: !!h.needs_energizer,
    dacIntegrado: !!h.dac_integrado,
    hasMeasurement: !!h.tiene_medicion,
    officialProfiles: h.perfiles_oficiales ?? 0,
    rawHeadphone: h
  };
}

// Convierte una fuente de la API en CatalogItem
export function mapearFuente(s: SourceDB): CatalogItem {
  return {
    id: s.id,
    name: `${s.brand} ${s.model}`,
    brand: s.brand,
    model: s.model,
    type: 'source',
    typeLabel: ETIQUETA_TIPO_FUENTE[s.type] || s.type,
    formFactor: s.form_factor,
    power: formatearPotencia(s.power_output_mw),
    powerOutput: s.power_output_mw,
    outputImpedance: numeroONull(s.output_impedance_ohms),
    rawSource: s
  };
}
