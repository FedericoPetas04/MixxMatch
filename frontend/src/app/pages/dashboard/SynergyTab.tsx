// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA SINERGIA
// Calcula si una fuente (y un amplificador opcional) alimenta bien a un auricular: potencia y volumen
// alcanzables, relación de impedancias, ruido (hiss) y sugerencias de equipos que andarían mejor.
// Un auricular que trae su propio DAC y amplificador suena solo, sin fuente que elegir; si además se
// usa por cable con una fuente aparte, se calcula como uno común.
// =========================================================================

import React, { useMemo, useState } from 'react';
import { Headphones, Ampersand, Zap, Gauge, Volume2, SlidersHorizontal, TrendingUp, Cable } from 'lucide-react';
import { ETIQUETA_FIRMA, type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { calcularSinergia, SPL_OBJETIVOS, SPL_OBJETIVO_DB, type ResultadoSinergia } from './sinergia';
import { type EqActivo } from './useEqActivo';
import { OpcionesEquipos } from './OpcionesEquipos';
import { leerPreferencia } from '../../../configuracion/usePreferencias';

interface SynergyTabProps {
  catalog: CatalogItem[];
  // EQ activo de la cuenta para el auricular elegido: su preamp negativo pide más potencia
  eqActivo?: EqActivo | null;
  // Inventario del usuario: sus equipos van primero en los selectores
  inventory?: string[];
  selectedHpId: string | '';
  setSelectedHpId: (id: string | '') => void;
  selectedSrcId: string | '';
  setSelectedSrcId: (id: string | '') => void;
  // Amplificador separado entre el DAC y el auricular ('' = la fuente maneja el auricular directo)
  selectedAmpId: string | '';
  setSelectedAmpId: (id: string | '') => void;
  // Con un auricular con DAC integrado: si suena solo (sin fuente) y cómo pasar a usarlo por cable
  sinFuente?: boolean;
  usarFuenteAparte?: (usar: boolean) => void;
}

// Equipos que pueden hacer de amplificador de auriculares
const TIPOS_AMPLIFICADOR = ['amplificador', 'DAC/Amp', 'DAP', 'interfaz_audio'];

// Datos de la etapa que alimenta al auricular
function ChipsEtapa({ item }: { item: CatalogItem }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs pt-1">
      <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">Formato: {item.typeLabel}</span>
      <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold">{item.power}</span>
      <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">
        Z salida: {item.outputImpedance !== null && item.outputImpedance !== undefined ? `${item.outputImpedance}Ω` : 's/d'}
      </span>
      <span className="px-3 py-1.5 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold">
        Ruido: {item.rawSource?.output_noise_uv != null ? `${Number(item.rawSource.output_noise_uv)} µV` : 's/d'}
      </span>
    </div>
  );
}

const ESTADO: Record<ResultadoSinergia['nivel'], { texto: (spl: number) => string; color: string }> = {
  sin_datos: { texto: () => '', color: 'text-[var(--c-text-muted)]' },
  insuficiente: { texto: () => 'Insuficiente: le falta voltaje y distorsiona en los picos', color: 'text-rose-500' },
  aceptable: { texto: () => 'Aceptable: volumen justo, con poco margen dinámico', color: 'text-amber-500' },
  ideal: { texto: (spl) => `Sinergia ideal: ${spl} dB SPL limpios, sin distorsión`, color: 'text-emerald-500' },
  sobrada: { texto: () => 'Potencia de sobra: mucha reserva dinámica', color: 'text-cyan-600' }
};

const PUNTAJE: Record<ResultadoSinergia['nivel'], number> = { ideal: 3, sobrada: 2, aceptable: 1, insuficiente: 0, sin_datos: -1 };

// Selectores de la cadena y resultado del cálculo
export function SynergyTab({ catalog, eqActivo = null, inventory = [], selectedHpId, setSelectedHpId, selectedSrcId, setSelectedSrcId, selectedAmpId, setSelectedAmpId, sinFuente = true, usarFuenteAparte }: SynergyTabProps) {
  const hpActual = catalog.find(c => c.id === selectedHpId);
  const srcActual = catalog.find(c => c.id === selectedSrcId);
  const ampActual = selectedAmpId ? catalog.find(c => c.id === selectedAmpId) : undefined;
  // Auricular con DAC y amplificador propios (USB o inalámbrico): suena solo (no hay cadena que
  // calcular) o, si se eligió, por cable con una fuente aparte
  const conDac = Boolean(hpActual?.dacIntegrado);
  const integrado = conDac && sinFuente;
  const porCable = conDac && !sinFuente;
  const amplificadores = useMemo(
    () => catalog.filter(c => c.type === 'source' && c.id !== selectedSrcId && TIPOS_AMPLIFICADOR.includes(c.rawSource?.type || '')),
    [catalog, selectedSrcId]
  );
  const [splObjetivo, setSplObjetivo] = useState<number>(() => leerPreferencia<number>('audio.splObjetivo') ?? SPL_OBJETIVO_DB);
  const [usarEq, setUsarEq] = useState(true);

  const opciones = { splObjetivo, preampDb: usarEq && eqActivo ? eqActivo.preampDb : 0, porCable };
  const r = useMemo(
    () => (hpActual && (srcActual || integrado)
      ? calcularSinergia(hpActual, srcActual ?? null, { ...opciones, amplificador: ampActual })
      : null),
    [hpActual, srcActual, ampActual, splObjetivo, usarEq, eqActivo, integrado, porCable]
  );
  // Lo que se puede cambiar para mejorar: el amplificador si hay uno separado, si no la fuente
  const etapaActual = ampActual || srcActual;

  // Ruta de mejora: los equipos del catálogo que mejor alimentan a este auricular con las mismas condiciones
  const mejoresFuentes = useMemo(() => {
    if (!hpActual || integrado) return [];
    return (ampActual ? amplificadores.filter(a => a.id !== selectedAmpId) : catalog.filter(c => c.type === 'source' && c.id !== selectedSrcId))
      .map(s => ({ s, r: calcularSinergia(hpActual, s, opciones) }))
      .filter(x => x.r.nivel === 'ideal' || x.r.nivel === 'sobrada')
      .map(x => ({
        ...x,
        puntaje: PUNTAJE[x.r.nivel] - (x.r.impedanciaSalidaAlta ? 1 : 0) - (x.r.hissAudible ? 1 : 0)
          - (x.r.volumenIncomodo ? 0.5 : 0) - Math.abs(x.r.pct - 130) / 1000
          + (etapaActual?.formFactor && x.s.formFactor === etapaActual.formFactor ? 0.2 : 0)
      }))
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 3);
  }, [catalog, amplificadores, hpActual, etapaActual, ampActual, selectedSrcId, selectedAmpId, splObjetivo, usarEq, eqActivo, integrado, porCable]);

  const status = !r
    ? 'Elegí los dos equipos...'
    : r.nivel === 'sin_datos'
      ? r.motivo === 'dac_integrado'
        ? 'DAC y amplificador integrados: no necesita fuente'
        : r.motivo === 'energizador'
        ? 'Auricular electrostático: necesita un energizador dedicado'
        : r.motivo === 'sin_sensibilidad'
          ? 'El fabricante no publica la sensibilidad de este auricular'
          : ampActual ? 'Sin datos de potencia para este amplificador' : 'Sin datos de potencia para esta fuente'
      : ESTADO[r.nivel].texto(splObjetivo);
  const color = r ? ESTADO[r.nivel].color : 'text-[var(--c-text-muted)]';
  const actualEsMejorable = r && (r.nivel === 'insuficiente' || r.nivel === 'aceptable' || r.impedanciaSalidaAlta || r.hissAudible);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-2 flex items-center gap-2">
          <Zap className="w-7 h-7 text-[var(--c-primary)]" aria-hidden="true" /> Calculadora de sinergia
        </h1>
        <p className="text-[var(--c-text-muted)]">
          Calculá si tu fuente alcanza para el volumen que buscás: reserva de potencia, ruido de fondo e impedancia de salida.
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
              <option value="">Elegí un auricular...</option>
              <OpcionesEquipos
                items={catalog.filter(c => c.type === 'headphone')}
                inventario={inventory}
                texto={hp => `${hp.name} (${hp.dacIntegrado ? 'DAC integrado' : `${hp.impedance}Ω • ${hp.sensitivity ?? 's/d'} dB/mW`})`}
              />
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

          {conDac && (
            <label className="flex items-start gap-2 text-xs font-bold text-[var(--c-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={porCable}
                onChange={(e) => usarFuenteAparte?.(e.target.checked)}
                className="accent-[var(--c-primary)] w-4 h-4 mt-0.5"
                data-testid="usar-fuente-aparte"
              />
              <span>
                Usarlo con una fuente aparte (por cable)
                <span className="block font-semibold text-[var(--c-text-muted)]">Para los que también se pueden conectar por cable a un DAC o un amplificador. Así se calcula como un auricular común, con su impedancia y su sensibilidad.</span>
              </span>
            </label>
          )}
          {integrado ? (
            <p className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-semibold text-[var(--c-text-muted)] leading-relaxed" data-testid="sinergia-dac-integrado">
              Este auricular trae su propio DAC y amplificador: se conecta directo a la PC o al teléfono (por USB o inalámbrico), así que no hace falta elegir una fuente ni un amplificador.
            </p>
          ) : (<>
          <div className="space-y-3">
            <label htmlFor="sinergia-src" className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              <Ampersand className="w-4 h-4 text-[var(--c-accent)]" /> {ampActual ? 'Fuente / DAC' : 'Amplificador / Fuente'}
            </label>
            <select
              id="sinergia-src"
              value={selectedSrcId}
              onChange={(e) => setSelectedSrcId(e.target.value)}
              className="w-full p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] transition-colors cursor-pointer"
            >
              <option value="">Elegí una fuente...</option>
              <OpcionesEquipos items={catalog.filter(c => c.type === 'source')} inventario={inventory} texto={src => `${src.name} (${src.typeLabel})`} />
            </select>

            {srcActual && !ampActual && <ChipsEtapa item={srcActual} />}
          </div>

          <div className="space-y-3">
            <label htmlFor="sinergia-amp" className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              <Cable className="w-4 h-4 text-[var(--c-secondary)]" /> Amplificador separado (opcional)
            </label>
            <select
              id="sinergia-amp"
              value={selectedAmpId}
              onChange={(e) => setSelectedAmpId(e.target.value)}
              className="w-full p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] transition-colors cursor-pointer"
            >
              <option value="">Ninguno: la fuente maneja el auricular</option>
              <optgroup label="Amplificadores">
                {amplificadores.filter(a => a.rawSource?.type === 'amplificador').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </optgroup>
              <optgroup label="Otros equipos con salida de auriculares">
                {amplificadores.filter(a => a.rawSource?.type !== 'amplificador').map(a => <option key={a.id} value={a.id}>{a.name} ({a.typeLabel})</option>)}
              </optgroup>
            </select>
            {ampActual ? (
              <>
                <ChipsEtapa item={ampActual} />
                <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
                  Con un amplificador separado, la potencia, la impedancia de salida y el ruido salen del amplificador: el DAC solo convierte la señal.
                </p>
              </>
            ) : null}
          </div>
          </>)}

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
                    splObjetivo === spl ? "bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] border-[var(--c-primary-solid)] shadow-md" : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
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

        {/* En pantallas anchas el resultado queda a la vista mientras se cambian los equipos */}
        <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm flex flex-col justify-center items-center relative overflow-hidden lg:sticky lg:top-6 lg:self-start">
          <h2 className="text-lg font-black mb-6 text-[var(--c-text)] flex items-center gap-2">
            <Gauge className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Capacidad de entrega dinámica
          </h2>

          <div className="w-full max-w-md space-y-6">
            {!integrado && (
            <div>
              <div
                className="h-6 w-full bg-[var(--c-bg)] rounded-full overflow-hidden border border-[var(--c-border)] p-1 relative"
                role="meter" aria-valuemin={0} aria-valuemax={200} aria-valuenow={r?.pct ?? 0} aria-label="Potencia disponible respecto de la necesaria"
              >
                <div
                  className="h-full bg-linear-to-r from-[var(--c-secondary)] via-[var(--c-primary)] to-emerald-500 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${Math.min(100, ((r?.pct ?? 0) / 200) * 100)}%` }}
                />
                {/* Marca del 100 %: la potencia justa para el volumen elegido */}
                <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-[var(--c-text)] opacity-40" aria-hidden="true" />
              </div>
              <div className="grid grid-cols-3 text-[10px] font-black text-[var(--c-text-muted)] mt-2">
                <span>0%</span>
                <span className="text-center">100% ({splObjetivo} dB SPL)</span>
                <span className="text-right">200% (reserva plena)</span>
              </div>
            </div>
            )}

            <div className="text-center p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-[var(--c-text-muted)]">Diagnóstico de sinergia</p>
              <p className={cn("text-base font-extrabold", color)}>{status}</p>
              {r && r.reqMw > 0 && r.maxMw !== null && (
                <p className="text-xs text-[var(--c-text-muted)] font-medium pt-1">
                  Requiere aprox. <strong>{Math.round(r.reqMw * 10) / 10} mW</strong> para {splObjetivo}dB SPL
                  {r.preampDb < 0 ? ` (con ${r.preampDb.toFixed(1)} dB de preamp)` : ''} • {r.etapa === 'amplificador' ? 'El amplificador' : 'La fuente'} entrega aprox. <strong>{Math.round(r.maxMw)} mW</strong> sobre {hpActual?.impedance}Ω
                  {r.margenDb != null ? ` • Margen ${r.margenDb > 0 ? '+' : ''}${r.margenDb.toFixed(1)} dB` : ''}.
                </p>
              )}
              {r?.limitadoPorTension && (
                <p className="text-[11px] text-[var(--c-text-muted)] font-semibold pt-1">La potencia está limitada por la tensión máxima {r.etapa === 'amplificador' ? 'del amplificador' : 'de la fuente'} (P = V²/Z).</p>
              )}
              {r?.impedanciaSalidaAlta && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold pt-1">
                  ⚠ Impedancia de salida alta para este auricular: relación {r.relacionImpedancia?.toFixed(1)}:1 (conviene 8:1 o más). Puede alterar la respuesta en frecuencia.
                </p>
              )}
              {r?.nivelHiss && (
                <p className={cn("text-[11px] font-semibold pt-1", r.nivelHiss === 'audible' ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--c-text-muted)]')}>
                  {r.nivelHiss === 'audible' ? '⚠ ' : ''}Ruido de fondo estimado: {r.hissDb?.toFixed(0)} dB SPL
                  {r.nivelHiss === 'inaudible' ? ' (inaudible).' : r.nivelHiss === 'leve' ? ' (solo en silencio total).' : ' (se oye en una pieza silenciosa: típico con IEMs sensibles).'}
                </p>
              )}
              {r?.volumenIncomodo && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold pt-1">
                  ⚠ Sobra mucha potencia: el volumen útil queda al principio de la perilla, donde los canales pueden desbalancearse. Usá la ganancia baja.
                </p>
              )}
              {r?.sensibilidadDudosa && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold pt-1">
                  ⚠ El fabricante no aclara si la sensibilidad es por mW o por V: el resultado puede variar 10-15 dB.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {hpActual && mejoresFuentes.length > 0 && (
        <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[var(--c-primary)]" />
            {ampActual
              ? (actualEsMejorable ? 'Amplificadores que mejorarían esta cadena' : 'Otros amplificadores que también funcionan bien')
              : (actualEsMejorable ? 'Fuentes que mejorarían esta cadena' : 'Otras fuentes que también funcionan bien')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {mejoresFuentes.map(({ s, r: rs }) => (
              <button
                key={s.id}
                onClick={() => (ampActual ? setSelectedAmpId(s.id) : setSelectedSrcId(s.id))}
                className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] text-left transition-all space-y-1"
              >
                <p className="text-sm font-extrabold truncate">{s.name}</p>
                <p className="text-[11px] font-semibold text-[var(--c-text-muted)]">{s.typeLabel}</p>
                <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  {rs.pct >= 200 ? '200%+' : `${rs.pct}%`} de potencia{rs.nivelHiss === 'inaudible' ? ' • sin hiss' : ''}
                </p>
              </button>
            ))}
          </div>
          <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">Tocá {ampActual ? 'un amplificador' : 'una fuente'} para probarlo en la calculadora. Se ordenan por sinergia, ruido e impedancia de salida.</p>
        </div>
      )}
    </div>
  );
}
