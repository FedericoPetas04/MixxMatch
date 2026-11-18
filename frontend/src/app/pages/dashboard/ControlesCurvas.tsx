// =========================================================================
// MIXXMATCH FRONTEND - PIEZAS COMPARTIDAS DE "AJUSTAR SONIDO"
// Panel de ajustes del target y gráfico de resultado (medición, con EQ y referencia).
// =========================================================================

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { GRILLA, MARCAS_EJE, etiquetaFrecuencia, CONTROLES_AJUSTE, SIN_AJUSTES, type AjustesTarget } from './curvas';
import { useGraficos } from '../../../configuracion/useApariencia';

// Controles de graves, agudos e inclinación del target
export function PanelAjustesTarget({ ajustes, onChange, idPrefijo = 'ajuste' }: {
  ajustes: AjustesTarget;
  onChange: (a: AjustesTarget) => void;
  idPrefijo?: string;
}) {
  return (
    <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] grid grid-cols-1 md:grid-cols-3 gap-4">
      {CONTROLES_AJUSTE.map(a => (
        <div key={a.id} className="space-y-1">
          <label htmlFor={`${idPrefijo}-${a.id}`} className="flex justify-between text-[11px] font-bold text-[var(--c-text-muted)]">
            <span>{a.label}</span>
            <span className="text-[var(--c-primary)]">{ajustes[a.id] > 0 ? '+' : ''}{ajustes[a.id]} {a.unidad}</span>
          </label>
          <input
            id={`${idPrefijo}-${a.id}`}
            type="range" min={a.min} max={a.max} step={a.paso}
            value={ajustes[a.id]}
            onChange={(e) => onChange({ ...ajustes, [a.id]: Number(e.target.value) })}
            className="w-full accent-[var(--c-primary)] cursor-pointer"
          />
        </div>
      ))}
      <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
          Adaptá el target a tu gusto (por ejemplo, más graves o un agudo más suave) antes de comparar o ecualizar.
        </p>
        <button onClick={() => onChange(SIN_AJUSTES)} className="text-[11px] font-extrabold text-[var(--c-primary)] flex items-center gap-1 hover:underline">
          <RotateCcw className="w-3 h-3" /> Restablecer
        </button>
      </div>
    </div>
  );
}

interface GraficoResultadoProps {
  original: number[] | null;
  conEq: number[] | null;
  referencia: number[] | null;
  etiquetaOriginal?: string;
  etiquetaConEq?: string;
  etiquetaReferencia?: string;
  alto?: string;
}

// Medición original, la misma con el EQ y la referencia (un target o la medición de otro auricular)
export function GraficoResultado({
  original, conEq, referencia,
  etiquetaOriginal = 'Medición original', etiquetaConEq = 'Con EQ', etiquetaReferencia = 'Target', alto = 'h-64'
}: GraficoResultadoProps) {
  const graficos = useGraficos();
  const datos = GRILLA.map((freq, i) => ({
    freq,
    original: original ? Number(original[i].toFixed(2)) : undefined,
    conEq: conEq ? Number(conEq[i].toFixed(2)) : undefined,
    referencia: referencia ? Number(referencia[i].toFixed(2)) : undefined
  }));

  return (
    <div className={`${alto} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={datos} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
          {graficos.rejilla && <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" />}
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
          {original && <Line type="monotone" dataKey="original" name={etiquetaOriginal} stroke="var(--c-text-muted)" strokeWidth={1.5 * graficos.grosor} dot={false} isAnimationActive={false} />}
          {conEq && <Line type="monotone" dataKey="conEq" name={etiquetaConEq} stroke="var(--c-primary)" strokeWidth={3 * graficos.grosor} dot={false} isAnimationActive={false} />}
          {referencia && (
            <Line type="monotone" dataKey="referencia" name={etiquetaReferencia} stroke="var(--c-secondary)" strokeWidth={2 * graficos.grosor} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
