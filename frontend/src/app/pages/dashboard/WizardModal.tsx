// =========================================================================
// MIXXMATCH FRONTEND - RECOMENDADOR
// Asistente de tres pasos (géneros, firma sonora y dónde escucha) que recomienda un auricular y una
// fuente del catálogo que combinen bien. Recuerda las respuestas anteriores del usuario.
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Wand2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { type CatalogItem, type DesvioFirma } from '../../../services/catalogService';
import { type Usuario } from '../../../services/authService';
import { cuentaService, ETIQUETA_AMBIENTE, type Ambiente } from '../../../services/cuentaService';
import { cn } from '../../components/ui/utils';
import { calcularSinergia } from './sinergia';

interface WizardModalProps {
  usuario: Usuario | null;
  catalog: CatalogItem[];
  onClose: () => void;
  onApply: (hpId: string, srcId: string) => void;
}

// Cada género sugiere una firma sonora (el usuario puede cambiarla en el paso 2)
const GENEROS = [
  { label: 'K-Pop 🎧', firma: 'brillante' },
  { label: 'Rock / Metal 🎸', firma: 'V' },
  { label: 'Música Clásica 🎻', firma: 'neutro' },
  { label: 'Electrónica / EDM 🔊', firma: 'V' },
  { label: 'Hip-Hop / Trap 🎤', firma: 'calido' },
  { label: 'Jazz / Acústico 🎷', firma: 'neutro' }
];

// Valores del enum firmas_sonoras_tipos de la base
const FIRMAS = [
  { label: 'Neutro', value: 'neutro' },
  { label: 'Cálido', value: 'calido' },
  { label: 'Brillante', value: 'brillante' },
  { label: 'V', value: 'V' },
  { label: 'Analítico', value: 'analitico' },
  { label: 'Oscuro', value: 'oscuro' }
];

// Dónde escucha el usuario → qué formas de fuente tienen sentido (sin precios: MixxMatch no maneja valores monetarios)
const FORMAS_FUENTE_POR_AMBIENTE: Record<Ambiente, string[]> = {
  travel: ['dongle', 'portable'],
  outdoor: ['dongle', 'portable'],
  office: ['dongle', 'portable', 'desktop'],
  home_office: ['desktop', 'dongle', 'portable'],
  studio: ['desktop']
};

const FORMAS = [
  { label: 'Me da igual', value: 'cualquiera' },
  { label: 'In-ear (IEM)', value: 'in_ear' },
  { label: 'Over-ear / On-ear', value: 'over_ear' }
] as const;
type FormaElegida = typeof FORMAS[number]['value'];

// Desvío ideal (dB, relativo a la mediana de su forma) que define cada firma. Mismas zonas que la heurística del
// importador: graves 60-250 Hz, presencia 1-4 kHz y agudos 4-10 kHz.
const DESVIO_IDEAL: Record<string, DesvioFirma> = {
  neutro: { graves: 0, presencia: 0, agudos: 0 },
  calido: { graves: 3, presencia: 0, agudos: -2 },
  brillante: { graves: 0, presencia: 1, agudos: 3 },
  V: { graves: 3, presencia: -1, agudos: 3 },
  analitico: { graves: -3, presencia: 2, agudos: 0 },
  oscuro: { graves: 1, presencia: -1, agudos: -3 }
};

// Cercanía de la medición a la firma pedida: 0 es perfecto, más negativo es más lejos
const afinidad = (d: DesvioFirma, firma: string) => {
  const ideal = DESVIO_IDEAL[firma] || DESVIO_IDEAL.neutro;
  return -Math.sqrt((d.graves - ideal.graves) ** 2 + 0.5 * (d.presencia - ideal.presencia) ** 2 + (d.agudos - ideal.agudos) ** 2);
};

const PUNTAJE_SINERGIA: Record<string, number> = { ideal: 3, sobrada: 2, aceptable: 1, insuficiente: 0, sin_datos: -1 };
const CANDIDATOS_A_EVALUAR = 8;

interface Recomendacion {
  hp?: CatalogItem;
  src?: CatalogItem;
  alternativas: CatalogItem[];
  nivelSinergia?: string;
  sinFuenteParaAmbiente: boolean;
}

// Modal del asistente
export function WizardModal({ usuario, catalog, onClose, onApply }: WizardModalProps) {
  const [step, setStep] = useState(1);
  const [genre, setGenre] = useState<string>(GENEROS[0].label);
  const [signature, setSignature] = useState<string>(GENEROS[0].firma);
  const [forma, setForma] = useState<FormaElegida>('cualquiera');
  const [ambiente, setAmbiente] = useState<Ambiente>('home_office');
  const [recordado, setRecordado] = useState(false);

  // Precarga lo que el usuario respondió la última vez (usuarios.musical_preferences y environment)
  useEffect(() => {
    if (!usuario?.id) return;
    cuentaService.obtenerPerfil(usuario.id).then(perfil => {
      const p = perfil.musical_preferences;
      if (p?.genero && GENEROS.some(g => g.label === p.genero)) setGenre(p.genero);
      if (p?.firma && FIRMAS.some(f => f.value === p.firma)) setSignature(p.firma);
      if (p?.forma && FORMAS.some(f => f.value === p.forma)) setForma(p.forma as FormaElegida);
      if (perfil.environment) setAmbiente(perfil.environment);
      if (p?.genero || perfil.environment) setRecordado(true);
    }).catch(() => { /* sin preferencias: se usan los valores por defecto */ });
  }, [usuario?.id]);

  const { hp: mejorHp, src: mejorSrc, alternativas, nivelSinergia, sinFuenteParaAmbiente } = useMemo<Recomendacion>(() => {
    const coincideForma = (h: CatalogItem) =>
      forma === 'cualquiera' ||
      (forma === 'in_ear' ? h.headphoneForm === 'in_ear' || h.headphoneForm === 'earbud' : h.headphoneForm === 'over_ear' || h.headphoneForm === 'on_ear');

    // Auriculares con medición (tienen desvío), de la forma pedida y que no necesitan energizador
    const candidatos = catalog
      .filter(c => c.type === 'headphone' && !c.needsEnergizer && c.signatureDeviation && coincideForma(c))
      .map(h => ({
        h,
        puntaje: afinidad(h.signatureDeviation!, signature) + ((h.officialProfiles ?? 0) > 0 ? 0.3 : 0)
      }))
      .sort((a, b) => b.puntaje - a.puntaje);

    // Se recomiendan equipos del catálogo, no los propios del usuario
    const fuentes = catalog.filter(c => c.type === 'source' && !c.propio);
    const formasValidas = FORMAS_FUENTE_POR_AMBIENTE[ambiente];
    const paraAmbiente = fuentes.filter(s => !s.formFactor || formasValidas.includes(s.formFactor));
    const fuentesPosibles = paraAmbiente.length > 0 ? paraAmbiente : fuentes;

    // Para cada uno de los mejores auriculares, la fuente que mejor lo alimenta; se elige el mejor par
    const mejorFuentePara = (h: CatalogItem) => {
      let mejor = null as { s: CatalogItem; puntaje: number; nivel: string } | null;
      for (const s of fuentesPosibles) {
        const r = calcularSinergia(h, s);
        // Desempates: sin hiss audible y potencia cerca del 130 % (ni justa ni sobrada)
        const puntaje = PUNTAJE_SINERGIA[r.nivel] - (r.impedanciaSalidaAlta ? 1 : 0) - (r.hissAudible ? 0.5 : 0)
          - Math.abs(r.pct - 130) / 1000;
        if (!mejor || puntaje > mejor.puntaje) mejor = { s, puntaje, nivel: r.nivel };
      }
      return mejor;
    };

    type Par = { h: CatalogItem; s?: CatalogItem; nivel?: string; total: number };
    let elegido = null as Par | null;
    for (const { h, puntaje } of candidatos.slice(0, CANDIDATOS_A_EVALUAR)) {
      const f = mejorFuentePara(h);
      const total = puntaje + (f ? f.puntaje * 0.5 : -2);
      if (!elegido || total > elegido.total) elegido = { h, s: f?.s, nivel: f?.nivel, total };
    }

    return {
      hp: elegido?.h,
      src: elegido?.s,
      nivelSinergia: elegido?.nivel,
      alternativas: candidatos.filter(c => c.h.id !== elegido?.h.id).slice(0, 2).map(c => c.h),
      sinFuenteParaAmbiente: paraAmbiente.length === 0
    };
  }, [catalog, signature, forma, ambiente]);

  const aplicar = async () => {
    if (mejorHp && mejorSrc) {
      onApply(mejorHp.id, mejorSrc.id);
      // Se recuerdan las respuestas para la próxima vez (no bloquea si falla)
      if (usuario?.id) {
        cuentaService.guardarPreferencias(usuario.id, {
          musical_preferences: { genero: genre, firma: signature, forma },
          environment: ambiente
        }).catch(() => { /* no es crítico */ });
      }
    }
    onClose();
  };

  const desvio = mejorHp?.signatureDeviation;
  const ideal = DESVIO_IDEAL[signature] || DESVIO_IDEAL.neutro;

  const firmaLabel = FIRMAS.find(f => f.value === signature)?.label || signature;
  const coincideFirma = mejorHp?.signature === signature;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Asesor de recomendación"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6"
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] flex items-center justify-center text-[var(--c-primary-dark)]">
            <Wand2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-black">Asesor de Recomendación</h2>
            <p className="text-xs font-medium text-[var(--c-text-muted)]">
              Paso {step} de 3 • Inteligencia Acústica{recordado ? ' • Con tus respuestas anteriores' : ''}
            </p>
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <label className="block text-sm font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              1. ¿Qué género musical escuchás principalmente?
            </label>
            <div className="grid grid-cols-2 gap-3">
              {GENEROS.map(g => (
                <button
                  key={g.label}
                  onClick={() => { setGenre(g.label); setSignature(g.firma); }}
                  className={cn(
                    "p-4 rounded-2xl font-bold text-sm border text-left transition-all",
                    genre === g.label
                      ? "bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]"
                      : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <label className="block text-sm font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              2. ¿Qué firma de sonido preferís?
            </label>
            <div className="grid grid-cols-2 gap-3">
              {FIRMAS.map(s => (
                <button
                  key={s.value}
                  onClick={() => setSignature(s.value)}
                  className={cn(
                    "p-4 rounded-2xl font-bold text-sm border text-left transition-all",
                    signature === s.value
                      ? "bg-[var(--c-secondary-light)] border-[var(--c-secondary)] text-[var(--c-secondary-dark)]"
                      : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <label className="block text-sm font-bold text-[var(--c-text-muted)] uppercase tracking-wider pt-2">
              ¿Qué tipo de auricular?
            </label>
            <div className="grid grid-cols-3 gap-3">
              {FORMAS.map(f => (
                <button
                  key={f.value}
                  onClick={() => setForma(f.value)}
                  className={cn(
                    "p-3 rounded-2xl font-bold text-xs border text-left transition-all",
                    forma === f.value
                      ? "bg-[var(--c-secondary-light)] border-[var(--c-secondary)] text-[var(--c-secondary-dark)]"
                      : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <label className="block text-sm font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
              3. ¿Dónde vas a escuchar?
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(ETIQUETA_AMBIENTE) as Ambiente[]).map(a => (
                <button
                  key={a}
                  onClick={() => setAmbiente(a)}
                  aria-pressed={ambiente === a}
                  className={cn(
                    "p-3 rounded-2xl font-bold text-xs border text-left transition-all",
                    ambiente === a
                      ? "bg-[var(--c-primary-light)] border-[var(--c-primary)] text-[var(--c-primary-dark)]"
                      : "bg-[var(--c-bg)] border-[var(--c-border)] text-[var(--c-text-muted)]"
                  )}
                >
                  {ETIQUETA_AMBIENTE[a]}
                </button>
              ))}
            </div>

            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-700">🏆 Tu Recomendación Óptima</p>
              <p className="font-extrabold text-base">
                {mejorHp ? mejorHp.name : 'Auricular'} + {mejorSrc ? mejorSrc.name : 'DAC'}
              </p>
              <p className="text-xs font-medium leading-relaxed">
                {!mejorHp
                  ? 'No hay auriculares medidos con esa forma en el catálogo.'
                  : coincideFirma
                    ? `Su medición responde a la firma ${firmaLabel} para ${genre}`
                    : `Es el auricular medido más cercano a la firma ${firmaLabel} para ${genre}`}
                {mejorHp && mejorSrc ? `, con la fuente que mejor alimenta sus ${mejorHp.impedance}Ω (sinergia ${nivelSinergia}).` : '.'}
              </p>
              {desvio && (
                <p className="text-[11px] font-medium">
                  Por qué: desvío medido graves {desvio.graves > 0 ? '+' : ''}{desvio.graves.toFixed(1)} dB (buscado {ideal.graves > 0 ? '+' : ''}{ideal.graves}),
                  presencia {desvio.presencia > 0 ? '+' : ''}{desvio.presencia.toFixed(1)} ({ideal.presencia > 0 ? '+' : ''}{ideal.presencia}),
                  agudos {desvio.agudos > 0 ? '+' : ''}{desvio.agudos.toFixed(1)} ({ideal.agudos > 0 ? '+' : ''}{ideal.agudos}).
                </p>
              )}
              {alternativas.length > 0 && (
                <p className="text-[11px] font-medium">Alternativas: {alternativas.map(a => a.name).join(' • ')}</p>
              )}
              <p className="text-[10px] font-semibold text-emerald-700">
                {sinFuenteParaAmbiente
                  ? 'No hay fuentes del tipo ideal para ese lugar: se muestra la que mejor alimenta al auricular.'
                  : `Fuentes consideradas para "${ETIQUETA_AMBIENTE[ambiente]}": ${FORMAS_FUENTE_POR_AMBIENTE[ambiente].map(f => f === 'desktop' ? 'de escritorio' : f === 'portable' ? 'portátiles' : 'dongles').join(', ')}.`}
              </p>
            </div>
          </div>
        )}

        <div className="flex justify-between pt-4 border-t border-[var(--c-border)]">
          {step > 1 ? (
            <button onClick={() => setStep(step - 1)} className="px-5 py-2.5 rounded-xl font-bold text-xs bg-[var(--c-bg)] text-[var(--c-text-muted)] border border-[var(--c-border)]">
              Atrás
            </button>
          ) : <div />}
          
          {step < 3 ? (
            <button onClick={() => setStep(step + 1)} className="px-5 py-2.5 rounded-xl font-bold text-xs bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]">
              Siguiente
            </button>
          ) : (
            <button
              onClick={aplicar}
              className="px-6 py-2.5 rounded-xl font-extrabold text-xs bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] text-white shadow-md hover:scale-105 transition-all"
            >
              Aplicar al Setup
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
