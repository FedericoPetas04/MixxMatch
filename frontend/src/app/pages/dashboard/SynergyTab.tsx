// =========================================================================
// MIXXMATCH - DASHBOARD: CALCULADORA DE SINERGIA
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Headphones, Ampersand, Zap, Gauge, Volume2, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { ETIQUETA_FIRMA, type CatalogItem } from '../../../services/catalogService';
import { peqService } from '../../../services/peqService';
import { type Usuario } from '../../../services/authService';
import { cn } from '../../components/ui/utils';
import { calcularSinergia, SPL_OBJETIVOS, SPL_OBJETIVO_DB, type ResultadoSinergia } from './sinergia';
import { calcularPreamp } from './peq';

interface SynergyTabProps {
  usuario: Usuario | null;
  catalog: CatalogItem[];
  selectedHpId: string | '';
  setSelectedHpId: (id: string | '') => void;
  selectedSrcId: string | '';
  setSelectedSrcId: (id: string | '') => void;
}

const ESTADO: Record<ResultadoSinergia['nivel'], { texto: (spl: number) => string; color: string }> = {
  sin_datos: { texto: () => '', color: 'text-[var(--c-text-muted)]' },
  insuficiente: { texto: () => 'Insuficiente (Falta Voltaje / Distorsión en Picos)', color: 'text-rose-500' },
  aceptable: { texto: () => 'Aceptable (Volumen Justo, Margen Dinámico Limitado)', color: 'text-amber-500' },
  ideal: { texto: (spl) => `Sinergia Ideal (${spl} dB SPL Limpios sin Distorsión)`, color: 'text-emerald-500' },
  sobrada: { texto: () => 'Potencia Sobrada (Extrema Reserva Dinámica)', color: 'text-cyan-600' }
};

const PUNTAJE: Record<ResultadoSinergia['nivel'], number> = { ideal: 3, sobrada: 2, aceptable: 1, insuficiente: 0, sin_datos: -1 };

export function SynergyTab({ usuario, catalog, selectedHpId, setSelectedHpId, selectedSrcId, setSelectedSrcId }: SynergyTabProps) {
  const hpActual = catalog.find(c => c.id === selectedHpId);
  const srcActual = catalog.find(c => c.id === selectedSrcId);
  const [splObjetivo, setSplObjetivo] = useState<number>(SPL_OBJETIVO_DB);
  const [usarEq, setUsarEq] = useState(true);
  const [eqActivo, setEqActivo] = useState<{ nombre: string; preampDb: number } | null>(null);

  // EQ activo del usuario para este auricular: su preamp negativo pide más potencia
  useEffect(() => {
    setEqActivo(null);
    if (!usuario?.id || !selectedHpId) return;
    peqService.getCustomConfigs(String(usuario.id))
      .then(configs => {
        const activa = configs.find(c => c.is_active && c.headphone_id === selectedHpId);
        if (activa) setEqActivo({ nombre: activa.config_name, preampDb: calcularPreamp(activa.peq_settings) });
      })
      .catch(() => { /* sin EQ: se calcula sin preamp */ });
  }, [usuario?.id, selectedHpId]);

  const opciones = { splObjetivo, preampDb: usarEq && eqActivo ? eqActivo.preampDb : 0 };
  const r = useMemo(
    () => (hpActual && srcActual ? calcularSinergia(hpActual, srcActual, opciones) : null),
    [hpActual, srcActual, splObjetivo, usarEq, eqActivo]
  );

  // Ruta de mejora: las fuentes del catálogo que mejor alimentan a este auricular con las mismas condiciones
  const mejoresFuentes = useMemo(() => {
    if (!hpActual) return [];
    return catalog
      .filter(c => c.type === 'source' && c.id !== selectedSrcId)
      .map(s => ({ s, r: calcularSinergia(hpActual, s, opciones) }))
      .filter(x => x.r.nivel === 'ideal' || x.r.nivel === 'sobrada')
      .map(x => ({
        ...x,
        puntaje: PUNTAJE[x.r.nivel] - (x.r.impedanciaSalidaAlta ? 1 : 0) - (x.r.hissAudible ? 1 : 0)
          - (x.r.volumenIncomodo ? 0.5 : 0) - Math.abs(x.r.pct - 130) / 1000
          + (srcActual?.formFactor && x.s.formFactor === srcActual.formFactor ? 0.2 : 0)
      }))
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 3);
  }, [catalog, hpActual, srcActual, selectedSrcId, splObjetivo, usarEq, eqActivo]);

  const status = !r
    ? 'Selecciona ambos equipos...'
    : r.nivel === 'sin_datos'
      ? r.motivo === 'energizador'
        ? 'Auricular electrostático: necesita un energizador dedicado'
        : r.motivo === 'sin_sensibilidad'
          ? 'El fabricante no publica la sensibilidad de este auricular'
          : 'Sin datos de potencia para esta fuente'
      : ESTADO[r.nivel].texto(splObjetivo);
  const color = r ? ESTADO[r.nivel].color : 'text-[var(--c-text-muted)]';
  const actualEsMejorable = r && (r.nivel === 'insuficiente' || r.nivel === 'aceptable' || r.impedanciaSalidaAlta || r.hissAudible);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-2 flex items-center gap-2">
          <Zap className="w-7 h-7 text-[var(--c-primary)]" /> Calculadora de Sinergia Acústica
        </h1>
        <p className="text-[var(--c-text-muted)]">
          Evalúa la reserva dinámica de tu amplificador, el ruido de fondo y la impedancia de salida para el volumen que buscás.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6">
          <div className="space-y-3">
            <label htmlFor="sinergia-hp" className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              <Headphones className="w-4 h-4 text-[var(--c-primary)]" /> Auricular
            </label>
            <select
              id="sinergia-hp"
              value={selectedHpId}
              onChange={(e) => setSelectedHpId(e.target.value)}
              className="w-full p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] transition-colors cursor-pointer"
            >
              <option value="">Selecciona un auricular...</option>
              {catalog.filter(c => c.type === 'headphone').map(hp => (
                <option key={hp.id} value={hp.id}>{hp.name} ({hp.impedance}Ω • {hp.sensitivity ?? 's/d'} dB/mW)</option>
              ))}
            </select>

            {hpActual && (
              <div className="flex flex-wrap gap-3 text-xs pt-1">
                <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">Impedancia: {hpActual.impedance}Ω</span>
                <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">Sensibilidad: {hpActual.sensitivity ?? 's/d'} dB/mW</span>
                {hpActual.signature && (
                  <span className="px-3 py-1.5 rounded-xl bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] font-bold">{ETIQUETA_FIRMA[hpActual.signature] || hpActual.signature}</span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label htmlFor="sinergia-src" className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              <Ampersand className="w-4 h-4 text-[var(--c-accent)]" /> Amplificador / Fuente
            </label>
            <select
              id="sinergia-src"
              value={selectedSrcId}
              onChange={(e) => setSelectedSrcId(e.target.value)}
              className="w-full p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] transition-colors cursor-pointer"
            >
              <option value="">Selecciona una fuente...</option>
              {catalog.filter(c => c.type === 'source').map(src => (
                <option key={src.id} value={src.id}>{src.name} ({src.typeLabel})</option>
              ))}
            </select>

            {srcActual && (
              <div className="flex flex-wrap gap-3 text-xs pt-1">
                <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">Formato: {srcActual.typeLabel}</span>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">{srcActual.power}</span>
                <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">
                  Z salida: {srcActual.outputImpedance !== null && srcActual.outputImpedance !== undefined ? `${srcActual.outputImpedance}Ω` : 's/d'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">
                  Ruido: {srcActual.rawSource?.output_noise_uv != null ? `${Number(srcActual.rawSource.output_noise_uv)} µV` : 's/d'}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--c-border)]">
            <span className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider pt-3">
              <Volume2 className="w-4 h-4 text-[var(--c-secondary)]" /> Volumen máximo que buscás
            </span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Volumen objetivo">
              {SPL_OBJETIVOS.map(spl => (
                <button
                  key={spl}
                  role="radio"
                  aria-checked={splObjetivo === spl}
                  onClick={() => setSplObjetivo(spl)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-bold border transition-all",
                    splObjetivo === spl ? "bg-[var(--c-primary)] text-white border-[var(--c-primary)] shadow-md" : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {spl} dB{spl === SPL_OBJETIVO_DB ? ' (referencia)' : ''}
                </button>
              ))}
            </div>
            {eqActivo && (
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                <input type="checkbox" checked={usarEq} onChange={(e) => setUsarEq(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--c-primary)]" />
                Incluir mi EQ activo "{eqActivo.nombre}" (preamp {eqActivo.preampDb.toFixed(1)} dB)
              </label>
            )}
          </div>
        </div>

        <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm flex flex-col justify-center items-center relative overflow-hidden">
          <h3 className="text-lg font-black mb-6 text-[var(--c-text)] flex items-center gap-2">
            <Gauge className="w-5 h-5 text-[var(--c-primary)]" /> Capacidad de Entrega Dinámica
          </h3>

          <div className="w-full max-w-md space-y-6">
            <div>
              <div
                className="h-6 w-full bg-[var(--c-bg)] rounded-full overflow-hidden border border-[var(--c-border)] p-1 relative"
                role="meter" aria-valuemin={0} aria-valuemax={200} aria-valuenow={r?.pct ?? 0} aria-label="Potencia disponible respecto de la necesaria"
              >
                <div
                  className="h-full bg-gradient-to-r from-[var(--c-secondary)] via-[var(--c-primary)] to-emerald-500 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${Math.min(100, ((r?.pct ?? 0) / 200) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-black text-[var(--c-text-muted)] mt-2">
                <span>0% (Insuficiente)</span>
                <span>100% ({splObjetivo}dB SPL Objetivo)</span>
                <span>200% (Reserva Plena)</span>
              </div>
            </div>

            <div className="text-center p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-[var(--c-text-muted)]">Diagnóstico de Sinergia</p>
              <p className={cn("text-base font-extrabold", color)}>{status}</p>
              {r && r.reqMw > 0 && r.maxMw !== null && (
                <p className="text-xs text-[var(--c-text-muted)] font-medium pt-1">
                  Requiere aprox. <strong>{Math.round(r.reqMw * 10) / 10} mW</strong> para {splObjetivo}dB SPL
                  {r.preampDb < 0 ? ` (con ${r.preampDb.toFixed(1)} dB de preamp)` : ''} • El DAC entrega aprox. <strong>{Math.round(r.maxMw)} mW</strong> sobre {hpActual?.impedance}Ω
                  {r.margenDb != null ? ` • Margen ${r.margenDb > 0 ? '+' : ''}${r.margenDb.toFixed(1)} dB` : ''}.
                </p>
              )}
              {r?.limitadoPorTension && (
                <p className="text-[11px] text-[var(--c-text-muted)] font-semibold pt-1">La potencia está limitada por la tensión máxima de la fuente (P = V²/Z).</p>
              )}
              {r?.impedanciaSalidaAlta && (
                <p className="text-[11px] text-amber-600 font-semibold pt-1">
                  ⚠ Impedancia de salida alta para este auricular: relación {r.relacionImpedancia?.toFixed(1)}:1 (conviene 8:1 o más). Puede alterar la respuesta en frecuencia.
                </p>
              )}
              {r?.nivelHiss && (
                <p className={cn("text-[11px] font-semibold pt-1", r.nivelHiss === 'audible' ? 'text-amber-600' : 'text-[var(--c-text-muted)]')}>
                  {r.nivelHiss === 'audible' ? '⚠ ' : ''}Ruido de fondo estimado: {r.hissDb?.toFixed(0)} dB SPL
                  {r.nivelHiss === 'inaudible' ? ' (inaudible).' : r.nivelHiss === 'leve' ? ' (solo en silencio total).' : ' (se oye en una pieza silenciosa: típico con IEMs sensibles).'}
                </p>
              )}
              {r?.volumenIncomodo && (
                <p className="text-[11px] text-amber-600 font-semibold pt-1">
                  ⚠ Sobra mucha potencia: el volumen útil queda al principio de la perilla, donde los canales pueden desbalancearse. Usá la ganancia baja.
                </p>
              )}
              {r?.sensibilidadDudosa && (
                <p className="text-[11px] text-amber-600 font-semibold pt-1">
                  ⚠ El fabricante no aclara si la sensibilidad es por mW o por V: el resultado puede variar 10-15 dB.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {hpActual && mejoresFuentes.length > 0 && (
        <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[var(--c-primary)]" />
            {actualEsMejorable ? 'Fuentes que mejorarían esta cadena' : 'Otras fuentes que también funcionan bien'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {mejoresFuentes.map(({ s, r: rs }) => (
              <button
                key={s.id}
                onClick={() => setSelectedSrcId(s.id)}
                className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] text-left transition-all space-y-1"
              >
                <p className="text-sm font-extrabold truncate">{s.name}</p>
                <p className="text-[11px] font-semibold text-[var(--c-text-muted)]">{s.typeLabel}</p>
                <p className="text-[11px] font-bold text-emerald-600">
                  {rs.pct >= 200 ? '200%+' : `${rs.pct}%`} de potencia{rs.nivelHiss === 'inaudible' ? ' • sin hiss' : ''}
                </p>
              </button>
            ))}
          </div>
          <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">Tocá una fuente para probarla en la calculadora. Se ordenan por sinergia, ruido e impedancia de salida.</p>
        </div>
      )}
    </div>
  );
}
