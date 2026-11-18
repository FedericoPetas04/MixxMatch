// =========================================================================
// MIXXMATCH FRONTEND - CARGAR O EDITAR UN EQUIPO PROPIO
// Para auriculares y fuentes que no están en el catálogo. Quedan privados en la cuenta del usuario.
// =========================================================================

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, PackagePlus, Headphones, Zap, Loader2 } from 'lucide-react';
import {
  ETIQUETA_FORMA, ETIQUETA_DISENO, ETIQUETA_TRANSDUCTOR, ETIQUETA_TIPO_FUENTE,
  type CatalogItem, type FormaAuricular, type DisenoAcustico, type TipoTransductor
} from '../../../services/catalogService';
import { type TipoEquipo, type DatosAuricularPropio, type DatosFuentePropia } from '../../../services/equiposPropiosService';
import { cn } from '../../components/ui/utils';

interface Props {
  // Equipo a editar (si no viene, se carga uno nuevo)
  equipo?: CatalogItem | null;
  onClose: () => void;
  onGuardar: (tipo: TipoEquipo, datos: DatosAuricularPropio | DatosFuentePropia) => Promise<void>;
}

const inputCls = 'w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-semibold outline-none focus:border-[var(--c-primary)]';
const labelCls = 'text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block';

// Número opcional: '' = sin dato
const numero = (v: string): number | null => (v.trim() === '' ? null : Number(v.replace(',', '.')));
// Número del formulario como texto (vacío si no hay dato)
const texto = (v: unknown) => (v === null || v === undefined ? '' : String(Number(v)));

// Formulario de auricular o fuente propia (alta o edición)
export function EquipoPropioModal({ equipo, onClose, onGuardar }: Props) {
  const editando = !!equipo;
  const hp = equipo?.rawHeadphone;
  const src = equipo?.rawSource;
  const potencia = (clave: string) => texto(src?.power_output_mw?.[clave]);

  const [tipo, setTipo] = useState<TipoEquipo>(equipo?.type || 'headphone');
  const [marca, setMarca] = useState(equipo?.brand || '');
  const [modelo, setModelo] = useState(equipo?.model || '');
  // Auricular
  const [forma, setForma] = useState<FormaAuricular>(hp?.form_factor || 'over_ear');
  const [impedancia, setImpedancia] = useState(texto(hp?.impedance_ohms));
  const [unidadSens, setUnidadSens] = useState<'mw' | 'v'>('mw');
  const [sensibilidad, setSensibilidad] = useState(texto(hp?.sensitivity_db_mw));
  const [diseno, setDiseno] = useState<DisenoAcustico | ''>(hp?.acoustic_design || '');
  const [transductor, setTransductor] = useState<TipoTransductor | ''>(hp?.driver_type || '');
  // Fuente
  const [tipoFuente, setTipoFuente] = useState(src?.type || 'DAC/Amp');
  const [formato, setFormato] = useState<'desktop' | 'portable' | 'dongle'>(src?.form_factor || 'dongle');
  const [p32, setP32] = useState(potencia('32'));
  const [p300, setP300] = useState(potencia('300'));
  const [zOut, setZOut] = useState(texto(src?.output_impedance_ohms));
  const [vrms, setVrms] = useState(texto(src?.max_output_vrms));
  const [ruido, setRuido] = useState(texto(src?.output_noise_uv));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const comunes = { brand: marca.trim(), model: modelo.trim() };
    let datos: DatosAuricularPropio | DatosFuentePropia;

    if (tipo === 'headphone') {
      const z = numero(impedancia);
      const s = numero(sensibilidad);
      if (!z || z <= 0) { setError('La impedancia tiene que ser un número mayor a 0.'); return; }
      datos = {
        ...comunes,
        form_factor: forma,
        impedance_ohms: z,
        ...(unidadSens === 'mw' ? { sensitivity_db_mw: s } : { sensitivity_db_v: s }),
        acoustic_design: diseno || null,
        driver_type: transductor || null
      };
    } else {
      const potencias: Record<string, number> = {};
      const v32 = numero(p32), v300 = numero(p300);
      if (v32) potencias['32'] = v32;
      if (v300) potencias['300'] = v300;
      datos = {
        ...comunes,
        type: tipoFuente,
        form_factor: formato,
        power_output_mw: Object.keys(potencias).length > 0 ? potencias : null,
        output_impedance_ohms: numero(zOut),
        max_output_vrms: numero(vrms),
        output_noise_uv: numero(ruido)
      };
    }

    setGuardando(true);
    try {
      await onGuardar(tipo, datos);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const campoNumero = (id: string, label: string, valor: string, set: (v: string) => void, unidad: string, requerido = false) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className={labelCls}>{label}</label>
      <div className="relative">
        <input id={id} type="number" step="any" min="0" required={requerido} value={valor} onChange={(e) => set(e.target.value)} className={cn(inputCls, 'pr-14')} />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[var(--c-text-muted)]">{unidad}</span>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        role="dialog"
        aria-modal="true"
        aria-label={editando ? 'Editar equipo propio' : 'Cargar equipo propio'}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6"
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <div className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] flex items-center justify-center text-[var(--c-primary-dark)]">
            <PackagePlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black">{editando ? 'Editar equipo propio' : 'Cargar un equipo propio'}</h2>
            <p className="text-xs text-[var(--c-text-muted)] font-medium">Para lo que no está en el catálogo. Solo lo ves vos.</p>
          </div>
        </div>

        <form onSubmit={enviar} className="space-y-4">
          {!editando && (
            <div className="flex p-1 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]" role="radiogroup" aria-label="Tipo de equipo">
              {([['headphone', 'Auricular', Headphones], ['source', 'Fuente / DAC / Amplificador', Zap]] as const).map(([v, label, Icono]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={tipo === v}
                  onClick={() => setTipo(v)}
                  className={cn('flex-1 px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5', tipo === v ? 'bg-[var(--c-primary)] text-white shadow-sm' : 'text-[var(--c-text-muted)]')}
                >
                  <Icono className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="propio-marca" className={labelCls}>Marca</label>
              <input id="propio-marca" required maxLength={100} value={marca} onChange={(e) => setMarca(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="propio-modelo" className={labelCls}>Modelo</label>
              <input id="propio-modelo" required maxLength={100} value={modelo} onChange={(e) => setModelo(e.target.value)} className={inputCls} />
            </div>
          </div>

          {tipo === 'headphone' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="propio-forma" className={labelCls}>Forma</label>
                  <select id="propio-forma" value={forma} onChange={(e) => setForma(e.target.value as FormaAuricular)} className={cn(inputCls, 'cursor-pointer')}>
                    {(Object.keys(ETIQUETA_FORMA) as FormaAuricular[]).map(f => <option key={f} value={f}>{ETIQUETA_FORMA[f]}</option>)}
                  </select>
                </div>
                {campoNumero('propio-impedancia', 'Impedancia', impedancia, setImpedancia, 'Ω', true)}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="propio-sens" className={labelCls}>Sensibilidad (opcional)</label>
                <div className="flex gap-2">
                  <input id="propio-sens" type="number" step="any" value={sensibilidad} onChange={(e) => setSensibilidad(e.target.value)} className={inputCls} />
                  <select aria-label="Unidad de la sensibilidad" value={unidadSens} onChange={(e) => setUnidadSens(e.target.value as 'mw' | 'v')} className={cn(inputCls, 'w-36 cursor-pointer')}>
                    <option value="mw">dB/mW</option>
                    <option value="v">dB/V</option>
                  </select>
                </div>
                <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">Sin sensibilidad no se puede calcular la potencia que necesita. Fijate en la caja o la web del fabricante.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="propio-diseno" className={labelCls}>Diseño</label>
                  <select id="propio-diseno" value={diseno} onChange={(e) => setDiseno(e.target.value as DisenoAcustico | '')} className={cn(inputCls, 'cursor-pointer')}>
                    <option value="">Sin dato</option>
                    {(Object.keys(ETIQUETA_DISENO) as DisenoAcustico[]).map(d => <option key={d} value={d}>{ETIQUETA_DISENO[d]}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="propio-transductor" className={labelCls}>Transductor</label>
                  <select id="propio-transductor" value={transductor} onChange={(e) => setTransductor(e.target.value as TipoTransductor | '')} className={cn(inputCls, 'cursor-pointer')}>
                    <option value="">Sin dato</option>
                    {(Object.keys(ETIQUETA_TRANSDUCTOR) as TipoTransductor[]).map(t => <option key={t} value={t}>{ETIQUETA_TRANSDUCTOR[t]}</option>)}
                  </select>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="propio-tipo-fuente" className={labelCls}>Tipo</label>
                  <select id="propio-tipo-fuente" value={tipoFuente} onChange={(e) => setTipoFuente(e.target.value)} className={cn(inputCls, 'cursor-pointer')}>
                    {Object.entries(ETIQUETA_TIPO_FUENTE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="propio-formato" className={labelCls}>Formato</label>
                  <select id="propio-formato" value={formato} onChange={(e) => setFormato(e.target.value as typeof formato)} className={cn(inputCls, 'cursor-pointer')}>
                    <option value="dongle">Dongle</option>
                    <option value="portable">Portátil</option>
                    <option value="desktop">De escritorio</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {campoNumero('propio-p32', 'Potencia a 32 Ω', p32, setP32, 'mW')}
                {campoNumero('propio-p300', 'Potencia a 300 Ω', p300, setP300, 'mW')}
                {campoNumero('propio-zout', 'Impedancia de salida', zOut, setZOut, 'Ω')}
                {campoNumero('propio-vrms', 'Tensión máxima', vrms, setVrms, 'Vrms')}
                {campoNumero('propio-ruido', 'Ruido de salida', ruido, setRuido, 'µV')}
              </div>
              <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">Todo es opcional salvo marca, modelo, tipo y formato. Con la potencia se calcula la sinergia; con el ruido, el hiss.</p>
            </>
          )}

          {error && <p className="text-[11px] font-bold text-rose-600" role="alert">{error}</p>}

          <button
            type="submit"
            disabled={guardando}
            className="w-full py-3.5 rounded-2xl font-extrabold text-sm text-white bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] shadow-md hover:scale-[1.02] transition-all mt-2 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {editando ? 'Guardar cambios' : 'Guardar equipo'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
