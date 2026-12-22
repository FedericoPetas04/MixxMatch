// =========================================================================
// MIXXMATCH FRONTEND - PANEL DE AUTOEQ
// Genera un EQ para el auricular hacia una curva objetivo (con ajustes) o hacia otro auricular.
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Wand2, ChevronDown, SlidersHorizontal, AlertTriangle, Loader2 } from 'lucide-react';
import { type CatalogItem } from '../../../services/catalogService';
import { type PEQBand } from '../../../services/peqService';
import {
  enGrilla, familiaRig, targetPorDefecto, useMediciones, useTargets, useCurvaTarget,
  ajustarTarget, desvioRms, hayAjustes, SIN_AJUSTES, type AjustesTarget
} from './curvas';
import { calcularAutoEq, curvaConEq, OPCIONES_AUTOEQ, type OpcionesAutoEq } from './autoeq';
import { calcularPreamp, MAX_BANDAS } from './peq';
import { GraficoResultado, PanelAjustesTarget } from './ControlesCurvas';
import { cn } from '../../components/ui/utils';
import { leerPreferencia } from '../../../configuracion/usePreferencias';

interface Props {
  hp: CatalogItem | undefined;
  catalog: CatalogItem[];
  // Perfil seleccionado del mismo auricular: si existe, se puede reemplazar su EQ por el generado
  nombrePerfil?: string;
  onAplicar?: (bandas: PEQBand[]) => void;
  onCrear: (nombre: string, bandas: PEQBand[]) => void;
}

const OPCIONES_BANDAS = [3, 5, 8, 10, 12, 15, MAX_BANDAS];
const OPCIONES_GANANCIA = [6, 9, 12, 15];
const OPCIONES_Q = [2, 4, 6, 10];
const OPCIONES_HASTA = [{ v: 10000, label: '10 kHz' }, { v: 16000, label: '16 kHz' }, { v: 20000, label: '20 kHz' }];

const selectCls = 'w-full p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer';
const etiquetaTipo: Record<PEQBand['type'], string> = { Peak: 'PK', LowShelf: 'LSC', HighShelf: 'HSC' };

// Opciones, cálculo y resultado de AutoEQ, con guardar o reemplazar el perfil
export function AutoEqPanel({ hp, catalog, nombrePerfil, onAplicar, onCrear }: Props) {
  const [abierto, setAbierto] = useState(false);
  const targets = useTargets();
  // "t:<id>" = curva objetivo, "h:<id>" = medición de otro auricular
  const [referencia, setReferencia] = useState('');
  const [ajustes, setAjustes] = useState<AjustesTarget>(SIN_AJUSTES);
  const [verAjustes, setVerAjustes] = useState(false);
  const [opciones, setOpciones] = useState<OpcionesAutoEq>(() => ({ ...OPCIONES_AUTOEQ, gananciaMax: leerPreferencia<number>('audio.gananciaMaxAutoEq') ?? OPCIONES_AUTOEQ.gananciaMax }));
  const [resultado, setResultado] = useState<{ bandas: PEQBand[]; clave: string } | null>(null);
  const [nombre, setNombre] = useState('');

  const { mediciones, cargando } = useMediciones(abierto && hp?.hasMeasurement ? hp.id : '');
  const otroId = referencia.startsWith('h:') ? referencia.slice(2) : '';
  const { mediciones: medicionesOtro } = useMediciones(otroId);
  const curvaTargetBase = useCurvaTarget(referencia.startsWith('t:') ? referencia.slice(2) : '');
  const otros = useMemo(() => catalog.filter(c => c.type === 'headphone' && c.hasMeasurement && c.id !== hp?.id), [catalog, hp?.id]);

  useEffect(() => {
    if (targets.length > 0) setReferencia(`t:${targetPorDefecto(targets, hp)?.id || ''}`);
  }, [targets, hp?.id]);
  useEffect(() => setResultado(null), [hp?.id]);

  const medicion = mediciones[0];
  const original = useMemo(() => (medicion ? enGrilla(medicion.data) : null), [medicion]);
  const curvaReferencia = useMemo(() => {
    const base = otroId ? (medicionesOtro[0] ? enGrilla(medicionesOtro[0].data) : null) : curvaTargetBase;
    return base ? ajustarTarget(base, ajustes) : null;
  }, [otroId, medicionesOtro, curvaTargetBase, ajustes]);

  const nombreReferencia = otroId
    ? catalog.find(c => c.id === otroId)?.name || 'otro auricular'
    : targets.find(t => `t:${t.id}` === referencia)?.name || 'target';
  const rigReferencia = otroId ? medicionesOtro[0]?.rig : targets.find(t => `t:${t.id}` === referencia)?.rig;
  const rigsDistintos = !!medicion && !!rigReferencia && familiaRig(medicion.rig) !== familiaRig(rigReferencia);

  // Si cambian las entradas después de generar, se avisa que el resultado quedó viejo
  const clave = JSON.stringify([medicion?.id, referencia, ajustes, opciones]);
  const desactualizado = !!resultado && resultado.clave !== clave;

  const generar = () => {
    if (!original || !curvaReferencia) return;
    const bandas = calcularAutoEq(original, curvaReferencia, opciones);
    setResultado({ bandas, clave });
    setNombre(`AutoEQ → ${nombreReferencia}${hayAjustes(ajustes) ? ' (ajustado)' : ''}`.slice(0, 100));
  };

  const conEq = useMemo(() => (original && resultado ? curvaConEq(original, resultado.bandas) : null), [original, resultado]);
  const antes = original && curvaReferencia ? desvioRms(original, curvaReferencia) : null;
  const despues = conEq && curvaReferencia ? desvioRms(conEq, curvaReferencia) : null;

  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
      <button
        onClick={() => setAbierto(a => !a)}
        aria-expanded={abierto}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="text-base font-black tracking-tight flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-[var(--c-primary)]" /> AutoEQ: generar el EQ automáticamente
          </span>
          <span className="block text-xs text-[var(--c-text-muted)] mt-1">
            Calcula los filtros que llevan {hp?.name || 'tu auricular'} hacia una curva objetivo o hacia el sonido de otro auricular.
          </span>
        </span>
        <ChevronDown className={cn('w-5 h-5 shrink-0 text-[var(--c-text-muted)] transition-transform', abierto && 'rotate-180')} />
      </button>

      {abierto && (!hp?.hasMeasurement ? (
        <p className="text-xs font-medium text-[var(--c-text-muted)] p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
          {hp ? `${hp.name} no tiene medición de respuesta en frecuencia: AutoEQ necesita una para calcular.` : 'Elegí un auricular primero.'}
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Hacia dónde ecualizar" value={referencia} onChange={(e) => setReferencia(e.target.value)} className={cn(selectCls, 'w-auto max-w-full p-2.5')}>
              <optgroup label="Curvas objetivo">
                {targets.map(t => <option key={t.id} value={`t:${t.id}`}>🎯 {t.name}</option>)}
              </optgroup>
              <optgroup label="Sonar como otro auricular">
                {otros.map(h => <option key={h.id} value={`h:${h.id}`}>🎧 {h.name}</option>)}
              </optgroup>
            </select>
            <button
              onClick={() => setVerAjustes(v => !v)}
              aria-expanded={verAjustes}
              className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${hayAjustes(ajustes) || verAjustes ? 'bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]' : 'bg-[var(--c-bg)] border-[var(--c-border)]'}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Ajustar{hayAjustes(ajustes) ? ' •' : ''}
            </button>
          </div>

          {verAjustes && <PanelAjustesTarget ajustes={ajustes} onChange={setAjustes} idPrefijo="autoeq-ajuste" />}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
            <label className="space-y-1 text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">
              Bandas
              <select value={opciones.bandas} onChange={(e) => setOpciones(o => ({ ...o, bandas: Number(e.target.value) }))} className={selectCls}>
                {OPCIONES_BANDAS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">
              Ganancia máx.
              <select value={opciones.gananciaMax} onChange={(e) => setOpciones(o => ({ ...o, gananciaMax: Number(e.target.value) }))} className={selectCls}>
                {OPCIONES_GANANCIA.map(g => <option key={g} value={g}>±{g} dB</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">
              Q máximo
              <select value={opciones.qMax} onChange={(e) => setOpciones(o => ({ ...o, qMax: Number(e.target.value) }))} className={selectCls}>
                {OPCIONES_Q.map(q => <option key={q} value={q}>{q}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">
              Corregir hasta
              <select value={opciones.fMax} onChange={(e) => setOpciones(o => ({ ...o, fMax: Number(e.target.value) }))} className={selectCls}>
                {OPCIONES_HASTA.map(h => <option key={h.v} value={h.v}>{h.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer select-none pb-2 col-span-2 md:col-span-1">
              <input type="checkbox" checked={opciones.usarShelves} onChange={(e) => setOpciones(o => ({ ...o, usarShelves: e.target.checked }))} className="accent-[var(--c-primary)] w-4 h-4" />
              Usar shelves
            </label>
          </div>
          <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
            Si tu dongle o tu app tienen límites (por ejemplo 5 bandas o ±12 dB), ponelos acá. Por encima de 10 kHz se corrige con menos peso: ahí la medición depende mucho del equipo de medición y de la colocación.
          </p>

          {rigsDistintos && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 font-semibold flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              La medición ({medicion?.rig || 'rig s/d'}) y la referencia ({rigReferencia}) son de equipos de medición distintos: la corrección de agudos puede no ser fiable.
            </div>
          )}

          <button
            onClick={generar}
            disabled={!original || !curvaReferencia || cargando}
            className="w-full py-3 rounded-2xl font-extrabold text-sm text-[var(--c-on-primary)] bg-[var(--c-primary-solid)] shadow-md hover:opacity-90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {cargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {resultado ? 'Generar de nuevo' : 'Generar EQ'}
          </button>

          {resultado && (
            <div className="space-y-4">
              {desactualizado && (
                <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">Cambiaste las opciones: generá de nuevo para actualizar el resultado.</p>
              )}
              <GraficoResultado
                original={original}
                conEq={conEq}
                referencia={curvaReferencia}
                etiquetaConEq="Con el EQ generado"
                etiquetaReferencia={`${otroId ? '' : 'Target: '}${nombreReferencia}${hayAjustes(ajustes) ? ' (ajustado)' : ''}`}
              />
              {antes !== null && despues !== null && (
                <p className="text-[11px] font-bold text-[var(--c-text-muted)]">
                  Desvío (20 Hz–10 kHz): {antes.toFixed(1)} dB sin EQ → <span className="text-emerald-600 dark:text-emerald-400">{despues.toFixed(1)} dB con el EQ generado</span>
                  {' '}• {resultado.bandas.length} filtros • preamp {calcularPreamp(resultado.bandas).toFixed(1)} dB.
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {resultado.bandas.map(b => (
                  <span key={b.band} className="px-2.5 py-1 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)] text-[10px] font-mono font-bold">
                    {etiquetaTipo[b.type]} {b.frequency} Hz {b.gain > 0 ? '+' : ''}{b.gain} dB Q {b.q_factor}
                  </span>
                ))}
              </div>

              <div className="flex flex-col md:flex-row gap-3">
                {onAplicar && nombrePerfil && (
                  <button
                    onClick={() => onAplicar(resultado.bandas)}
                    className="flex-1 py-3 rounded-xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 transition-opacity"
                  >
                    Reemplazar el EQ de «{nombrePerfil}»
                  </button>
                )}
                <div className="flex-1 flex gap-2">
                  <input
                    aria-label="Nombre del perfil nuevo"
                    value={nombre}
                    maxLength={100}
                    onChange={(e) => setNombre(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-semibold outline-none focus:border-[var(--c-primary)]"
                  />
                  <button
                    onClick={() => nombre.trim() && onCrear(nombre.trim(), resultado.bandas)}
                    disabled={!nombre.trim() || resultado.bandas.length === 0}
                    className="px-4 py-2 rounded-xl text-xs font-extrabold border border-[var(--c-border)] bg-[var(--c-bg)] hover:bg-[var(--c-card-bg-hover)] transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    Guardar como perfil nuevo
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
