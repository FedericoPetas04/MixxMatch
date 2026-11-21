// =========================================================================
// MIXXMATCH FRONTEND - FICHA Y COMPARADOR DE EQUIPOS
// Ficha completa de un auricular o fuente (con procedencia de los datos) y la tabla que compara
// varios equipos lado a lado. En la web, la ficha de un auricular se puede abrir en la app.
// =========================================================================

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, Headphones, Zap, ExternalLink, Loader2, LineChart, Scale } from 'lucide-react';
import {
  catalogService,
  ETIQUETA_DISENO,
  ETIQUETA_FIRMA,
  ETIQUETA_FORMA,
  ETIQUETA_TRANSDUCTOR,
  medicionesPotencia,
  potenciaEnCarga,
  type CatalogItem,
  type DetalleEquipo
} from '../../../services/catalogService';
import { enlaceApp } from '../../../plataforma/enlaces';
import { AbrirEnLaApp } from '../../components/AbrirEnLaApp';

// Valor numérico o null si no hay dato
const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
// Valor con su unidad, o "s/d" (sin dato)
const sd = (v: unknown, sufijo = '') => (v === null || v === undefined || v === '' ? 's/d' : `${v}${sufijo}`);

// Ventana modal genérica de esta pantalla
function Modal({ titulo, onClose, children, ancho = 'max-w-2xl' }: { titulo: string; onClose: () => void; children: React.ReactNode; ancho?: string }) {
  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${ancho} max-h-[90vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6`}
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>
        {children}
      </motion.div>
    </div>
  );
}

// Fila "dato: valor" de la ficha
function Fila({ label, valor }: { label: string; valor: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-[var(--c-border)] last:border-0 text-xs">
      <span className="font-bold text-[var(--c-text-muted)]">{label}</span>
      <span className="font-extrabold text-right text-[var(--c-text)]">{valor}</span>
    </div>
  );
}

// Filas de especificaciones de un equipo a partir de su CatalogItem (lo mismo se usa en el comparador)
export function filasEquipo(item: CatalogItem): [string, string][] {
  if (item.type === 'headphone') {
    return [
      ['Forma', item.headphoneForm ? ETIQUETA_FORMA[item.headphoneForm] : 's/d'],
      ['Diseño acústico', item.acousticDesign ? ETIQUETA_DISENO[item.acousticDesign] : 's/d'],
      ['Transductor', item.driverType ? ETIQUETA_TRANSDUCTOR[item.driverType] : 's/d'],
      ['Impedancia', sd(item.impedance, ' Ω')],
      ['Sensibilidad', item.needsEnergizer ? 'por 100 V (electrostático)' : sd(item.sensitivity, ' dB/mW')],
      ['Firma sonora', ETIQUETA_FIRMA[item.signature || ''] || 's/d'],
      ['Medición FR', item.hasMeasurement ? 'Sí' : 'No'],
      ['Perfiles oficiales de EQ', String(item.officialProfiles ?? 0)]
    ];
  }
  const raw = item.rawSource;
  const p32 = potenciaEnCarga(item.powerOutput, 32);
  const p300 = potenciaEnCarga(item.powerOutput, 300);
  return [
    ['Tipo', [item.typeLabel, item.formFactor].filter(Boolean).join(' • ') || 's/d'],
    ['Potencia a 32 Ω', p32 !== null ? `${Math.round(p32)} mW` : 's/d'],
    ['Potencia a 300 Ω', p300 !== null ? `${Math.round(p300)} mW` : 's/d'],
    ['Impedancia de salida', sd(item.outputImpedance, ' Ω')],
    ['Ruido de salida', sd(n(raw?.output_noise_uv), ' µV')],
    ['Tensión máxima', sd(n(raw?.max_output_vrms), ' Vrms')],
    ['PCM máximo', raw?.pcm_max_khz ? `${n(raw.pcm_max_khz)} kHz${raw.pcm_max_bits ? ` / ${raw.pcm_max_bits} bit` : ''}` : 's/d'],
    ['DSD máximo', raw?.dsd_max ? `DSD${raw.dsd_max}` : 's/d']
  ];
}

// Ficha de un equipo
export function FichaEquipo({ item, onClose }: { item: CatalogItem; onClose: () => void }) {
  const [detalle, setDetalle] = useState<DetalleEquipo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isHp = item.type === 'headphone';

  useEffect(() => {
    (isHp ? catalogService.getHeadphoneDetalle(item.id) : catalogService.getSourceDetalle(item.id))
      .then(setDetalle)
      .catch((e: Error) => setError(e.message));
  }, [item.id, isHp]);

  const potencias = isHp ? [] : medicionesPotencia(item.powerOutput);
  const basis = (detalle?.power_output_basis || {}) as Record<string, string>;

  return (
    <Modal titulo={`Ficha de ${item.name}`} onClose={onClose}>
      <div className="flex items-center gap-4 pr-10">
        <div className="w-12 h-12 rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] flex items-center justify-center shrink-0">
          {isHp ? <Headphones className="w-6 h-6" /> : <Zap className="w-6 h-6" />}
        </div>
        <div className="min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)]">{isHp ? 'Auricular' : 'Fuente'}</span>
          <h2 className="text-xl font-black leading-tight">{item.name}</h2>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
        {filasEquipo(item).map(([label, valor]) => <Fila key={label} label={label} valor={valor} />)}
      </div>

      {isHp && <AbrirEnLaApp enlace={enlaceApp('auricular', item.id)} />}

      {!isHp && potencias.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-extrabold">Potencia por carga</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {potencias.map(m => {
              const clave = `${m.balanceada ? 'bal_' : ''}${m.ohms}`;
              return (
                <div key={clave} className="p-3 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs">
                  <p className="font-black">{m.mw >= 100 ? Math.round(m.mw) : Number(m.mw.toFixed(1))} mW</p>
                  <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
                    @ {m.ohms}Ω{m.balanceada ? ' bal' : ''}{basis[String(m.ohms)] ? ` • ${basis[String(m.ohms)]}` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!detalle && !error && (
        <p className="text-xs font-semibold text-[var(--c-text-muted)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando procedencia…</p>
      )}
      {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}

      {detalle && (
        <div className="space-y-3">
          {isHp && (detalle.mediciones?.length ?? 0) > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-extrabold flex items-center gap-2"><LineChart className="w-4 h-4 text-[var(--c-primary)]" /> Mediciones de respuesta en frecuencia</h3>
              <div className="flex flex-wrap gap-2">
                {detalle.mediciones!.map(m => (
                  <span key={m.id} className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--c-bg)] border border-[var(--c-border)]">
                    {m.reviewer}{m.rig ? ` • ${m.rig}` : ''}{m.is_preferred ? ' ★' : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {isHp && (detalle.sensitivity_published || detalle.impedance_published) ? (
            <p className="text-[11px] font-medium text-[var(--c-text-muted)]">
              Texto del fabricante: {[detalle.impedance_published, detalle.sensitivity_published].filter(Boolean).join(' • ') as string}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--c-border)]">
            <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
              Datos: {item.propio ? 'cargados por vos (equipo propio, privado)' : detalle.fuente_datos?.nombre || 's/d'}{detalle.fuente_datos?.licencia ? ` (${detalle.fuente_datos.licencia})` : ''}
            </p>
            {detalle.source_url && (
              <a href={detalle.source_url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-extrabold text-[var(--c-primary)] flex items-center gap-1 hover:underline">
                Documento del fabricante <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

// Tabla comparativa de varios equipos
export function ComparadorEquipos({ items, onClose }: { items: CatalogItem[]; onClose: () => void }) {
  const filas = items.map(filasEquipo);
  const etiquetas = filas[0]?.map(([label]) => label) ?? [];

  return (
    <Modal titulo="Comparar equipos" onClose={onClose} ancho="max-w-4xl">
      <h2 className="text-xl font-black flex items-center gap-2 pr-10"><Scale className="w-5 h-5 text-[var(--c-primary)]" /> Comparar equipos</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="text-left p-3 font-bold text-[var(--c-text-muted)]" scope="col">Dato</th>
              {items.map(i => <th key={i.id} scope="col" className="text-left p-3 font-extrabold text-[var(--c-text)]">{i.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {etiquetas.map((label, fila) => {
              const valores = filas.map(f => f[fila]?.[1] ?? 's/d');
              const distintos = new Set(valores).size > 1;
              return (
                <tr key={label} className="border-t border-[var(--c-border)]">
                  <th scope="row" className="text-left p-3 font-bold text-[var(--c-text-muted)]">{label}</th>
                  {valores.map((v, i) => (
                    <td key={i} className={`p-3 font-extrabold ${distintos ? 'text-[var(--c-primary)]' : 'text-[var(--c-text)]'}`}>{v}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">Los valores que cambian entre equipos se resaltan.</p>
    </Modal>
  );
}
