// =========================================================================
// MIXXMATCH - DASHBOARD: COMPARADOR DE CURVAS A/B
// Muestra mediciones reales de respuesta en frecuencia (AutoEq) contra curvas objetivo.
// =========================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { Layers, AlertTriangle, Loader2, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { type CatalogItem } from '../../../services/catalogService';
import { targetCurvesService, type TargetCurveDB, type MedicionFR, type CurvaFR } from '../../../services/targetCurvesService';
import {
  GRILLA, MARCAS_EJE, enGrilla, etiquetaFrecuencia, familiaRig, targetPorDefecto, useMediciones,
  suavizar, ajustarTarget, desvioRms, SIN_AJUSTES, type AjustesTarget
} from './curvas';

const SUAVIZADOS = [
  { valor: 0, label: 'Sin suavizar' },
  { valor: 12, label: '1/12 oct' },
  { valor: 6, label: '1/6 oct' },
  { valor: 3, label: '1/3 oct' }
];

const AJUSTES: { id: keyof AjustesTarget; label: string; min: number; max: number; paso: number; unidad: string }[] = [
  { id: 'graves', label: 'Graves (shelf 105 Hz)', min: -10, max: 10, paso: 0.5, unidad: 'dB' },
  { id: 'agudos', label: 'Agudos (shelf 10 kHz)', min: -10, max: 10, paso: 0.5, unidad: 'dB' },
  { id: 'inclinacion', label: 'Inclinación', min: -1.5, max: 1.5, paso: 0.1, unidad: 'dB/oct' }
];

export function CurvesTab({ catalog, selectedHpId }: { catalog: CatalogItem[]; selectedHpId: string }) {
  // Solo se pueden graficar los auriculares que tienen al menos una medición
  const headphones = useMemo(() => catalog.filter(c => c.type === 'headphone' && c.hasMeasurement), [catalog]);
  const inicialA = headphones.some(h => h.id === selectedHpId) ? selectedHpId : headphones[0]?.id || '';

  const [hpAId, setHpAId] = useState<string>(inicialA);
  const [hpBId, setHpBId] = useState<string>('');
  const [medAId, setMedAId] = useState('');
  const [medBId, setMedBId] = useState('');
  const [targets, setTargets] = useState<TargetCurveDB[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [curvasTarget, setCurvasTarget] = useState<Record<string, CurvaFR | null>>({});
  const [verDesvio, setVerDesvio] = useState(false);
  const [suavizado, setSuavizado] = useState(0);
  const [ajustes, setAjustes] = useState<AjustesTarget>(SIN_AJUSTES);
  const [verAjustes, setVerAjustes] = useState(false);
  const hayAjustes = ajustes.graves !== 0 || ajustes.agudos !== 0 || ajustes.inclinacion !== 0;

  const hpA = catalog.find(c => c.id === hpAId);
  const hpB = catalog.find(c => c.id === hpBId);
  const { mediciones: medicionesA, cargando: cargandoA } = useMediciones(hpAId);
  const { mediciones: medicionesB } = useMediciones(hpBId);

  useEffect(() => {
    if (!hpAId && headphones.length > 0) setHpAId(headphones[0].id);
  }, [headphones, hpAId]);

  useEffect(() => {
    targetCurvesService.getTargets()
      .then(data => setTargets(data.filter(t => t.tiene_curva)))
      .catch(() => toast.error('No se pudieron cargar las curvas objetivo'));
  }, []);

  // Al cambiar de auricular A se propone el target que corresponde a su forma
  useEffect(() => {
    if (targets.length > 0) setSelectedTargetId(targetPorDefecto(targets, hpA)?.id || '');
  }, [targets, hpAId]);

  // Por defecto se usa la medición preferida de cada auricular
  useEffect(() => setMedAId(medicionesA[0]?.id || ''), [medicionesA]);
  useEffect(() => setMedBId(medicionesB[0]?.id || ''), [medicionesB]);

  // Los puntos de cada target se piden una sola vez
  useEffect(() => {
    if (!selectedTargetId || selectedTargetId in curvasTarget) return;
    targetCurvesService.getTargetById(selectedTargetId)
      .then(t => setCurvasTarget(prev => ({ ...prev, [selectedTargetId]: t.curve_data || null })))
      .catch(() => toast.error('No se pudo cargar la curva objetivo'));
  }, [selectedTargetId, curvasTarget]);

  const targetActual = targets.find(t => t.id === selectedTargetId);
  const curvaTarget = curvasTarget[selectedTargetId] || null;
  const medA = medicionesA.find(m => m.id === medAId);
  const medB = medicionesB.find(m => m.id === medBId);

  // Todo se lleva a la grilla común; el target se ajusta según las preferencias y las mediciones se suavizan
  const target = useMemo(() => (curvaTarget ? ajustarTarget(enGrilla(curvaTarget), ajustes) : null), [curvaTarget, ajustes]);
  const curvaA = useMemo(() => (medA ? suavizar(enGrilla(medA.data), suavizado) : null), [medA, suavizado]);
  const curvaB = useMemo(() => (medB ? suavizar(enGrilla(medB.data), suavizado) : null), [medB, suavizado]);
  const desvioA = curvaA && target ? desvioRms(curvaA, target) : null;
  const desvioB = curvaB && target ? desvioRms(curvaB, target) : null;

  const chartData = useMemo(() => {
    return GRILLA.map((freq, i) => {
      const t = target ? target[i] : null;
      const valor = (curva: number[] | null) => {
        if (!curva) return undefined;
        if (verDesvio) return t === null ? undefined : Number((curva[i] - t).toFixed(2));
        return Number(curva[i].toFixed(2));
      };
      return {
        freq,
        hpA: valor(curvaA),
        hpB: valor(curvaB),
        target: t === null ? undefined : verDesvio ? 0 : Number(t.toFixed(2))
      };
    });
  }, [curvaA, curvaB, target, verDesvio]);

  const advertenciasRig = [medA, medB]
    .filter((m): m is MedicionFR => !!m && !!targetActual?.rig && familiaRig(m.rig) !== familiaRig(targetActual.rig))
    .map(m => `${m.source_name} (${m.reviewer}, rig ${m.rig || 's/d'})`);

  const selectorMedicion = (lista: MedicionFR[], valor: string, setValor: (v: string) => void, color: string) =>
    lista.length > 1 && (
      <select
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        className={`p-2 rounded-xl bg-[var(--c-card-bg)] border text-[11px] font-bold outline-none cursor-pointer ${color}`}
      >
        {lista.map(m => <option key={m.id} value={m.id}>{m.reviewer} • {m.rig || 'rig s/d'}</option>)}
      </select>
    );

  if (headphones.length === 0) {
    return (
      <div className="p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] text-sm text-[var(--c-text-muted)]">
        Todavía no hay auriculares con mediciones de respuesta en frecuencia cargadas.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
            <Layers className="w-7 h-7 text-[var(--c-primary)]" /> Visualizador y Comparador A/B
          </h1>
          <p className="text-[var(--c-text-muted)] text-sm">
            Mediciones reales de respuesta en frecuencia ({headphones.length} auriculares), normalizadas a 0 dB en 1 kHz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Curva objetivo"
            value={selectedTargetId}
            onChange={(e) => setSelectedTargetId(e.target.value)}
            className="p-3 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none cursor-pointer"
          >
            {targets.map(t => (
              <option key={t.id} value={t.id}>🎯 {t.name}</option>
            ))}
          </select>

          <select
            aria-label="Auricular A"
            value={hpAId}
            onChange={(e) => setHpAId(e.target.value)}
            className="p-3 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-primary)] text-xs font-bold text-[var(--c-primary)] outline-none cursor-pointer max-w-[16rem]"
          >
            {headphones.map(hp => <option key={hp.id} value={hp.id}>A: {hp.name}</option>)}
          </select>

          <span className="text-xs font-extrabold text-[var(--c-text-muted)]">VS</span>

          <select
            aria-label="Auricular B"
            value={hpBId}
            onChange={(e) => setHpBId(e.target.value)}
            className="p-3 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-secondary)] text-xs font-bold text-[var(--c-secondary)] outline-none cursor-pointer max-w-[16rem]"
          >
            <option value="">Ninguno (Solo A)</option>
            {headphones.filter(h => h.id !== hpAId).map(hp => <option key={hp.id} value={hp.id}>B: {hp.name}</option>)}
          </select>
        </div>
      </div>

      <div className="p-4 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {selectorMedicion(medicionesA, medAId, setMedAId, 'border-[var(--c-primary)] text-[var(--c-primary)]')}
            {selectorMedicion(medicionesB, medBId, setMedBId, 'border-[var(--c-secondary)] text-[var(--c-secondary)]')}
            <select
              aria-label="Suavizado"
              value={suavizado}
              onChange={(e) => setSuavizado(Number(e.target.value))}
              className="p-2 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-[11px] font-bold outline-none cursor-pointer"
            >
              {SUAVIZADOS.map(s => <option key={s.valor} value={s.valor}>{s.label}</option>)}
            </select>
            <button
              onClick={() => setVerAjustes(v => !v)}
              aria-expanded={verAjustes}
              className={`p-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${hayAjustes || verAjustes ? 'bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]' : 'bg-[var(--c-card-bg)] border-[var(--c-border)]'}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Ajustar target{hayAjustes ? ' •' : ''}
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--c-text-muted)] cursor-pointer">
            <input type="checkbox" checked={verDesvio} onChange={(e) => setVerDesvio(e.target.checked)} className="accent-[var(--c-primary)]" />
            Ver desvío respecto del target
          </label>
        </div>

        {verAjustes && (
          <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] grid grid-cols-1 md:grid-cols-3 gap-4">
            {AJUSTES.map(a => (
              <div key={a.id} className="space-y-1">
                <label htmlFor={`ajuste-${a.id}`} className="flex justify-between text-[11px] font-bold text-[var(--c-text-muted)]">
                  <span>{a.label}</span>
                  <span className="text-[var(--c-primary)]">{ajustes[a.id] > 0 ? '+' : ''}{ajustes[a.id]} {a.unidad}</span>
                </label>
                <input
                  id={`ajuste-${a.id}`}
                  type="range" min={a.min} max={a.max} step={a.paso}
                  value={ajustes[a.id]}
                  onChange={(e) => setAjustes(prev => ({ ...prev, [a.id]: Number(e.target.value) }))}
                  className="w-full accent-[var(--c-primary)] cursor-pointer"
                />
              </div>
            ))}
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
                Adaptá el target a tu gusto (por ejemplo, más graves o un agudo más suave) antes de comparar o ecualizar.
              </p>
              <button onClick={() => setAjustes(SIN_AJUSTES)} className="text-[11px] font-extrabold text-[var(--c-primary)] flex items-center gap-1 hover:underline">
                <RotateCcw className="w-3 h-3" /> Restablecer
              </button>
            </div>
          </div>
        )}

        {(desvioA !== null || desvioB !== null) && (
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            {desvioA !== null && (
              <span className="px-3 py-1.5 rounded-xl border border-[var(--c-primary)] text-[var(--c-primary)]" title="Desvío cuadrático medio entre 20 Hz y 10 kHz, con la curva alineada al target: cuanto más bajo, más se parece">
                A: desvío {desvioA.toFixed(1)} dB
              </span>
            )}
            {desvioB !== null && (
              <span className="px-3 py-1.5 rounded-xl border border-[var(--c-secondary)] text-[var(--c-secondary)]" title="Desvío cuadrático medio entre 20 Hz y 10 kHz">
                B: desvío {desvioB.toFixed(1)} dB
              </span>
            )}
            <span className="px-3 py-1.5 text-[var(--c-text-muted)] font-semibold">respecto de {targetActual?.name}{hayAjustes ? ' ajustado' : ''} (20 Hz–10 kHz; menos es más parecido)</span>
          </div>
        )}

        <div className="h-[420px] w-full relative">
          {cargandoA && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--c-primary)]" />
            </div>
          )}
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" />
              <XAxis
                dataKey="freq" type="number" scale="log" domain={[20, 20000]} ticks={MARCAS_EJE}
                tickFormatter={etiquetaFrecuencia} allowDataOverflow
                tick={{ fill: 'var(--c-text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--c-border)' }}
              />
              <YAxis
                domain={verDesvio ? [-15, 15] : [-25, 20]} allowDataOverflow unit=" dB"
                tick={{ fill: 'var(--c-text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--c-border)' }}
              />
              <Tooltip
                labelFormatter={(f) => `${Math.round(Number(f))} Hz`}
                formatter={(v: number) => `${v} dB`}
                contentStyle={{ backgroundColor: 'var(--c-card-bg)', borderColor: 'var(--c-border)', borderRadius: '1rem', fontSize: 12 }}
              />
              {verDesvio && <ReferenceLine y={0} stroke="var(--c-text-muted)" />}

              {medA && <Line type="monotone" dataKey="hpA" name={`A: ${hpA?.name || 'A'}`} stroke="var(--c-primary)" strokeWidth={3} dot={false} isAnimationActive={false} />}
              {medB && <Line type="monotone" dataKey="hpB" name={`B: ${hpB?.name || 'B'}`} stroke="var(--c-secondary)" strokeWidth={3} dot={false} isAnimationActive={false} />}
              {curvaTarget && !verDesvio && (
                <Line
                  type="monotone" dataKey="target"
                  name={targetActual ? `Target: ${targetActual.name}` : 'Curva de Referencia'}
                  stroke="var(--c-text-muted)" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {advertenciasRig.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {advertenciasRig.join(' y ')} se midió con un rig distinto al del target ({targetActual?.rig}).
              Las diferencias en agudos pueden deberse al equipo de medición y no al auricular.
            </span>
          </div>
        )}

        {targetActual?.description && (
          <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs text-[var(--c-text-muted)] font-medium leading-relaxed">
            💡 <strong>Sobre {targetActual.name}:</strong> {targetActual.description}
          </div>
        )}

        <p className="text-[11px] text-[var(--c-text-muted)]">
          {[medA && `A: ${medA.reviewer} (${medA.rig || 'rig s/d'})`, medB && `B: ${medB.reviewer} (${medB.rig || 'rig s/d'})`].filter(Boolean).join(' • ')}
          {medA && ` — ${medA.atribucion}`}
        </p>
      </div>
    </div>
  );
}
