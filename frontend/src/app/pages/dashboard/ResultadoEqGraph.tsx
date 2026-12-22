// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: RESULTADO PREVISTO DEL EQ
// Medición del auricular, la misma con el EQ aplicado y el target, en un solo gráfico.
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { LineChart as IconoCurva, Loader2, SlidersHorizontal } from 'lucide-react';
import { type CatalogItem } from '../../../services/catalogService';
import { type PEQBand } from '../../../services/peqService';
import { enGrilla, targetPorDefecto, useMediciones, useTargets, useCurvaTarget, desvioRms, ajustarTarget, hayAjustes, SIN_AJUSTES, type AjustesTarget } from './curvas';
import { curvaConEq } from './autoeq';
import { GraficoResultado, PanelAjustesTarget } from './ControlesCurvas';

interface Props {
  hp: CatalogItem | undefined;
  bandas: PEQBand[];
  isBypass: boolean;
}

// Gráfico de resultado con el desvío antes y después
export function ResultadoEqGraph({ hp, bandas, isBypass }: Props) {
  const { mediciones, cargando } = useMediciones(hp?.hasMeasurement ? hp.id : '');
  const targets = useTargets();
  const [targetId, setTargetId] = useState('');
  const [ajustes, setAjustes] = useState<AjustesTarget>(SIN_AJUSTES);
  const [verAjustes, setVerAjustes] = useState(false);
  const curvaBase = useCurvaTarget(targetId);
  const curvaTarget = useMemo(() => (curvaBase ? ajustarTarget(curvaBase, ajustes) : null), [curvaBase, ajustes]);

  useEffect(() => {
    if (targets.length > 0) setTargetId(targetPorDefecto(targets, hp)?.id || '');
  }, [targets, hp?.id]);

  const medicion = mediciones[0];
  const original = useMemo(() => (medicion ? enGrilla(medicion.data) : null), [medicion]);
  // El EQ se suma a la medición y se vuelve a normalizar a 0 dB en 1 kHz, como la medición original
  const conEq = useMemo(() => (original ? (isBypass ? original : curvaConEq(original, bandas)) : null), [original, bandas, isBypass]);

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
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Curva objetivo del resultado"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer"
            >
              {targets.map(t => <option key={t.id} value={t.id}>🎯 {t.name}</option>)}
            </select>
            <button
              onClick={() => setVerAjustes(v => !v)}
              aria-expanded={verAjustes}
              className={`p-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${hayAjustes(ajustes) || verAjustes ? 'bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]' : 'bg-[var(--c-bg)] border-[var(--c-border)]'}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Ajustar target{hayAjustes(ajustes) ? ' •' : ''}
            </button>
          </div>
        )}
      </div>

      {verAjustes && original && <PanelAjustesTarget ajustes={ajustes} onChange={setAjustes} idPrefijo="resultado-ajuste" />}

      {!hp?.hasMeasurement ? (
        <p className="text-xs font-medium text-[var(--c-text-muted)] p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
          Este auricular no tiene medición de respuesta en frecuencia: solo se puede ver la curva del filtro.
        </p>
      ) : cargando || !original ? (
        <p className="text-xs font-semibold text-[var(--c-text-muted)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando medición…</p>
      ) : (
        <>
          <GraficoResultado
            original={original}
            conEq={conEq}
            referencia={curvaTarget}
            etiquetaConEq={isBypass ? 'Con EQ (bypass)' : 'Con tu EQ'}
            etiquetaReferencia={target ? `Target: ${target.name}${hayAjustes(ajustes) ? ' (ajustado)' : ''}` : 'Target'}
          />
          {antes !== null && despues !== null && (
            <p className="text-[11px] font-bold text-[var(--c-text-muted)]">
              Desvío respecto del target (20 Hz–10 kHz): {antes.toFixed(1)} dB sin EQ →{' '}
              <span className={despues < antes ? 'text-emerald-600 dark:text-emerald-400' : despues > antes ? 'text-rose-600 dark:text-rose-400' : ''}>{despues.toFixed(1)} dB con EQ</span>
              {' '}• Medición de {medicion.reviewer}{medicion.rig ? ` (${medicion.rig})` : ''}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
