// =========================================================================
// MIXXMATCH - DASHBOARD: RESULTADO PREVISTO DEL EQ
// Medición del auricular, la misma con el EQ aplicado y el target, en un solo gráfico.
// =========================================================================
import React, { useEffect, useMemo, useState } from 'react';
import { LineChart as IconoCurva, Loader2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { type CatalogItem } from '../../../services/catalogService';
import { targetCurvesService, type TargetCurveDB } from '../../../services/targetCurvesService';
import { type PEQBand } from '../../../services/peqService';
import { GRILLA, MARCAS_EJE, enGrilla, etiquetaFrecuencia, targetPorDefecto, useMediciones, curvaDeTarget, desvioRms } from './curvas';
import { gananciaTotal } from './peq';

interface Props {
  hp: CatalogItem | undefined;
  bandas: PEQBand[];
  isBypass: boolean;
}

export function ResultadoEqGraph({ hp, bandas, isBypass }: Props) {
  const { mediciones, cargando } = useMediciones(hp?.hasMeasurement ? hp.id : '');
  const [targets, setTargets] = useState<TargetCurveDB[]>([]);
  const [targetId, setTargetId] = useState('');
  const [curvaTarget, setCurvaTarget] = useState<number[] | null>(null);

  useEffect(() => {
    targetCurvesService.getTargets().then(t => setTargets(t.filter(x => x.tiene_curva))).catch(() => setTargets([]));
  }, []);
  useEffect(() => {
    if (targets.length > 0) setTargetId(targetPorDefecto(targets, hp)?.id || '');
  }, [targets, hp?.id]);
  useEffect(() => {
    setCurvaTarget(null);
    if (!targetId) return;
    let vigente = true;
    curvaDeTarget(targetId).then(c => { if (vigente) setCurvaTarget(c ? enGrilla(c) : null); });
    return () => { vigente = false; };
  }, [targetId]);

  const medicion = mediciones[0];
  const original = useMemo(() => (medicion ? enGrilla(medicion.data) : null), [medicion]);

  // El EQ se suma a la medición y se vuelve a normalizar a 0 dB en 1 kHz, como la medición original
  const conEq = useMemo(() => {
    if (!original) return null;
    if (isBypass) return original;
    const en1k = gananciaTotal(bandas, 1000);
    return original.map((v, i) => v + gananciaTotal(bandas, GRILLA[i]) - en1k);
  }, [original, bandas, isBypass]);

  const datos = useMemo(() => GRILLA.map((freq, i) => ({
    freq,
    original: original ? Number(original[i].toFixed(2)) : undefined,
    conEq: conEq ? Number(conEq[i].toFixed(2)) : undefined,
    target: curvaTarget ? Number(curvaTarget[i].toFixed(2)) : undefined
  })), [original, conEq, curvaTarget]);

  const antes = original && curvaTarget ? desvioRms(original, curvaTarget) : null;
  const despues = conEq && curvaTarget ? desvioRms(conEq, curvaTarget) : null;
  const target = targets.find(t => t.id === targetId);

  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-extrabold flex items-center gap-2">
          <IconoCurva className="w-5 h-5 text-[var(--c-primary)]" /> Resultado previsto sobre {hp?.name || 'el auricular'}
        </h3>
        {targets.length > 0 && original && (
          <select
            aria-label="Curva objetivo del resultado"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] font-bold outline-none cursor-pointer"
          >
            {targets.map(t => <option key={t.id} value={t.id}>🎯 {t.name}</option>)}
          </select>
        )}
      </div>

      {!hp?.hasMeasurement ? (
        <p className="text-xs font-medium text-[var(--c-text-muted)] p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
          Este auricular no tiene medición de respuesta en frecuencia: solo se puede ver la curva del filtro.
        </p>
      ) : cargando || !original ? (
        <p className="text-xs font-semibold text-[var(--c-text-muted)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando medición…</p>
      ) : (
        <>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={datos} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" />
                <XAxis
                  dataKey="freq" type="number" scale="log" domain={[20, 20000]} ticks={MARCAS_EJE}
                  tickFormatter={etiquetaFrecuencia} allowDataOverflow
                  tick={{ fill: 'var(--c-text-muted)', fontSize: 10 }} axisLine={{ stroke: 'var(--c-border)' }}
                />
                <YAxis domain={[-25, 20]} allowDataOverflow unit=" dB" tick={{ fill: 'var(--c-text-muted)', fontSize: 10 }} axisLine={{ stroke: 'var(--c-border)' }} />
                <Tooltip
                  labelFormatter={(f) => `${Math.round(Number(f))} Hz`}
                  formatter={(v: number) => `${v} dB`}
                  contentStyle={{ backgroundColor: 'var(--c-card-bg)', borderColor: 'var(--c-border)', borderRadius: '1rem', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Line type="monotone" dataKey="original" name="Medición original" stroke="var(--c-text-muted)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="conEq" name={isBypass ? 'Con EQ (bypass)' : 'Con tu EQ'} stroke="var(--c-primary)" strokeWidth={3} dot={false} isAnimationActive={false} />
                {curvaTarget && (
                  <Line type="monotone" dataKey="target" name={target ? `Target: ${target.name}` : 'Target'} stroke="var(--c-secondary)" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {antes !== null && despues !== null && (
            <p className="text-[11px] font-bold text-[var(--c-text-muted)]">
              Desvío respecto del target (20 Hz–10 kHz): {antes.toFixed(1)} dB sin EQ →{' '}
              <span className={despues < antes ? 'text-emerald-600' : despues > antes ? 'text-rose-600' : ''}>{despues.toFixed(1)} dB con EQ</span>
              {' '}• Medición de {medicion.reviewer}{medicion.rig ? ` (${medicion.rig})` : ''}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
