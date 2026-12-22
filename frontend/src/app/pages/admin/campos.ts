// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: CAMPOS DE LOS FORMULARIOS
// Campos editables de auriculares y fuentes, iguales a los que acepta el backend
// (CAMPOS_EDITABLES y REGLAS_* en backend/utils/catalogo.js).
// =========================================================================

// Definición de un campo del formulario (tipo, opciones, ayuda)
export interface Campo {
  id: string;
  label: string;
  tipo: 'texto' | 'numero' | 'select' | 'bool' | 'json';
  opciones?: (string | number)[];
  requerido?: boolean;
  ayuda?: string;
  completo?: boolean;
}

const FIRMAS = ['analitico', 'calido', 'V', 'neutro', 'brillante', 'oscuro'];

export const CAMPOS_AURICULAR: Campo[] = [
  { id: 'brand', label: 'Marca', tipo: 'texto', requerido: true },
  { id: 'model', label: 'Modelo', tipo: 'texto', requerido: true },
  { id: 'impedance_ohms', label: 'Impedancia (Ω)', tipo: 'numero', requerido: true },
  { id: 'sensitivity_db_mw', label: 'Sensibilidad (dB/mW)', tipo: 'numero', ayuda: 'Si cargás solo una de las dos, el backend calcula la otra con la impedancia' },
  { id: 'sensitivity_db_v', label: 'Sensibilidad (dB/V)', tipo: 'numero' },
  { id: 'sensitivity_basis', label: 'Origen de la sensibilidad', tipo: 'texto' },
  { id: 'form_factor', label: 'Forma', tipo: 'select', opciones: ['over_ear', 'on_ear', 'in_ear', 'earbud'], requerido: true },
  { id: 'acoustic_design', label: 'Diseño acústico', tipo: 'select', opciones: ['abierto', 'semi_abierto', 'cerrado'] },
  { id: 'driver_type', label: 'Transductor', tipo: 'select', opciones: ['dinamico', 'planar_magnetico', 'balanced_armature', 'electrostatico', 'hibrido', 'otro'] },
  { id: 'sound_signature', label: 'Firma sonora', tipo: 'select', opciones: FIRMAS, ayuda: 'Cargada a mano queda como origen "manual" y el importador no la pisa' },
  { id: 'needs_energizer', label: 'Necesita energizador (electrostático)', tipo: 'bool' },
  { id: 'dac_integrado', label: 'Trae su propio DAC y amplificador (USB o inalámbrico)', tipo: 'bool' },
  { id: 'source_url', label: 'URL del documento del fabricante', tipo: 'texto', completo: true }
];

export const CAMPOS_FUENTE: Campo[] = [
  { id: 'brand', label: 'Marca', tipo: 'texto', requerido: true },
  { id: 'model', label: 'Modelo', tipo: 'texto', requerido: true },
  { id: 'type', label: 'Tipo', tipo: 'select', opciones: ['DAC', 'amplificador', 'DAP', 'interfaz_audio', 'DAC/Amp', 'receptor_bluetooth'] },
  { id: 'form_factor', label: 'Formato', tipo: 'select', opciones: ['desktop', 'portable', 'dongle'] },
  { id: 'sound_profile', label: 'Perfil sonoro', tipo: 'select', opciones: FIRMAS },
  { id: 'power_output_mw', label: 'Potencia por carga (JSON)', tipo: 'json', completo: true, ayuda: 'Ejemplo: {"32": 1000, "300": 120, "bal_32": 2000}' },
  { id: 'power_rated_output', label: 'Salida de referencia', tipo: 'select', opciones: ['se', 'bal'] },
  { id: 'output_impedance_ohms', label: 'Impedancia de salida (Ω)', tipo: 'numero' },
  { id: 'max_output_vrms', label: 'Tensión máxima (Vrms)', tipo: 'numero' },
  { id: 'output_noise_uv', label: 'Ruido de salida (µV)', tipo: 'numero' },
  { id: 'snr_db', label: 'SNR (dB, fabricante)', tipo: 'numero' },
  { id: 'sinad_db', label: 'SINAD (dB, medido)', tipo: 'numero' },
  { id: 'dynamic_range_db', label: 'Rango dinámico (dB)', tipo: 'numero' },
  { id: 'thd_n_percent', label: 'THD+N (%)', tipo: 'numero' },
  { id: 'pcm_max_khz', label: 'PCM máximo (kHz)', tipo: 'numero' },
  { id: 'pcm_max_bits', label: 'PCM máximo (bits)', tipo: 'numero' },
  { id: 'dsd_max', label: 'DSD máximo', tipo: 'select', opciones: [64, 128, 256, 512, 1024] },
  { id: 'exclusive_mode', label: 'Soporta modo exclusivo', tipo: 'bool' },
  { id: 'source_url', label: 'URL del documento del fabricante', tipo: 'texto', completo: true }
];

// Valor de un campo mientras se edita
export type ValorFormulario = string | boolean;

// Fila de la base → valores del formulario (todo como texto salvo los booleanos)
export function aFormulario(campos: Campo[], fila: Record<string, unknown> | null): Record<string, ValorFormulario> {
  return Object.fromEntries(campos.map(c => {
    const v = fila?.[c.id];
    if (c.tipo === 'bool') return [c.id, v === true];
    if (v === null || v === undefined) return [c.id, ''];
    if (c.tipo === 'json') return [c.id, JSON.stringify(v, null, 2)];
    if (c.tipo === 'numero') return [c.id, String(Number(v))];
    return [c.id, String(v)];
  }));
}

// Valor del formulario → valor para la API ('' es null). Lanza un Error si un JSON o un número es inválido.
export function aValorApi(campo: Campo, v: ValorFormulario): unknown {
  if (campo.tipo === 'bool') return v === true;
  const texto = String(v).trim();
  if (texto === '') return null;
  if (campo.tipo === 'numero') {
    const n = Number(texto.replace(',', '.'));
    if (!Number.isFinite(n)) throw new Error(`"${campo.label}" tiene que ser un número.`);
    return n;
  }
  if (campo.tipo === 'json') {
    try { return JSON.parse(texto); } catch { throw new Error(`"${campo.label}" no es un JSON válido.`); }
  }
  if (campo.tipo === 'select' && campo.opciones?.every(o => typeof o === 'number')) return Number(texto);
  return texto;
}
