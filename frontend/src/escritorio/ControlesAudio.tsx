// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - CONTROLES DE LAS SALIDAS DE AUDIO
// Piezas que comparten Dispositivos, el Inicio y la disposición de la app:
//  - ControlVolumen: silencio y volumen de una salida. Mientras se arrastra se manda el valor cada
//    poco, y se muestra el propio hasta que Windows confirma el nuevo.
//  - AvisoExclusivo: avisa si un programa usa la salida en modo exclusivo (ahí el EQ no suena).
//  - AvisoFormatoPendiente: "¿se escucha bien?" con la cuenta regresiva hasta volver al formato
//    anterior. Va arriba del contenido, en cualquier sección, mientras haya un cambio sin confirmar;
//    el foco queda en "Volver al anterior", la opción segura.
// =========================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { Aviso } from '../app/components/Estados';
import { puenteEscritorio, type SalidaAudio } from '../plataforma/plataforma';
import { textoFormato } from '../plataforma/salidas';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { segundosRestantes } from './dispositivos';
import { useExclusivo } from './useAudio';

// Cada cuánto se manda el volumen mientras se arrastra, y cuánto se espera la confirmación de Windows
const PASO_VOLUMEN_MS = 120;
const ESPERA_CONFIRMACION_MS = 1500;

// Muestra el motivo si una acción falla
const avisarError = (error: unknown) => toast.error(error instanceof Error ? error.message : 'No se pudo cambiar la salida de audio');

interface ControlVolumenProps {
  salida: SalidaAudio;
  deshabilitado?: boolean;
}

// Silencio y volumen de una salida
export function ControlVolumen({ salida, deshabilitado = false }: ControlVolumenProps) {
  const puente = puenteEscritorio();
  // Valor elegido que Windows todavía no confirmó
  const [propio, setPropio] = useState<number | null>(null);
  const ultimoEnvio = useRef(0);
  const enviarLuego = useRef<number | undefined>(undefined);
  const soltarPropio = useRef<number | undefined>(undefined);

  // Cuando Windows informa el valor elegido, se deja de mostrar el propio
  useEffect(() => {
    if (propio !== null && salida.volumen === propio) setPropio(null);
  }, [salida.volumen, propio]);
  useEffect(() => () => {
    window.clearTimeout(enviarLuego.current);
    window.clearTimeout(soltarPropio.current);
  }, []);

  if (!puente || salida.volumen === null) return null;
  const valor = propio ?? salida.volumen;
  const silencio = salida.silencio === true;

  const enviar = (nuevo: number) => {
    ultimoEnvio.current = Date.now();
    puente.audio.volumen(salida.id, nuevo).catch(error => {
      setPropio(null);
      avisarError(error);
    });
  };
  const mover = (nuevo: number) => {
    setPropio(nuevo);
    window.clearTimeout(enviarLuego.current);
    window.clearTimeout(soltarPropio.current);
    if (Date.now() - ultimoEnvio.current >= PASO_VOLUMEN_MS) enviar(nuevo);
    else enviarLuego.current = window.setTimeout(() => enviar(nuevo), PASO_VOLUMEN_MS);
    // Si Windows no confirma (por ejemplo, lo cambió otro programa), vuelve al valor real
    soltarPropio.current = window.setTimeout(() => setPropio(null), PASO_VOLUMEN_MS + ESPERA_CONFIRMACION_MS);
  };

  return (
    <div className="flex items-center gap-3 min-w-0" data-testid="control-volumen">
      <button
        type="button"
        onClick={() => { puente.audio.silenciar(salida.id, !silencio).catch(avisarError); }}
        disabled={deshabilitado}
        aria-pressed={silencio}
        aria-label={silencio ? `Activar el sonido de ${salida.nombre}` : `Silenciar ${salida.nombre}`}
        title={silencio ? 'Activar el sonido' : 'Silenciar'}
        className={cn(
          'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors disabled:opacity-50',
          silencio
            ? 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] border-transparent'
            : 'bg-[var(--c-card-bg)] text-[var(--c-text)] border-[var(--c-border)] hover:border-[var(--c-primary)]'
        )}
      >
        {silencio ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={valor}
        disabled={deshabilitado}
        onChange={e => mover(Number(e.target.value))}
        aria-label={`Volumen de ${salida.nombre}`}
        className={cn('flex-1 min-w-0 accent-[var(--c-primary)] cursor-pointer disabled:cursor-not-allowed', silencio && 'opacity-50')}
      />
      <span className="w-11 text-right text-xs font-extrabold tabular-nums text-[var(--c-text)]" data-testid="volumen-valor">
        {silencio ? 'Mudo' : `${valor} %`}
      </span>
    </div>
  );
}

// Aviso si un programa usa la salida en modo exclusivo
export function AvisoExclusivo({ salida }: { salida: SalidaAudio }) {
  const estado = useEstadoApp();
  const exclusivo = useExclusivo(salida.id, Boolean(estado?.audio.control));
  if (exclusivo !== true) return null;
  return (
    <Aviso testId="aviso-exclusivo">
      <strong>Un programa está usando «{salida.nombre}» en modo exclusivo.</strong> Mientras tanto, Windows no pasa el audio por sus efectos y el EQ de MixxMatch no suena.
      Pasa con reproductores configurados en WASAPI exclusivo o ASIO: al cerrarlo, o al pasarlo a modo compartido, el EQ vuelve a sonar.
    </Aviso>
  );
}

// "¿Se escucha bien?" mientras haya un formato sin confirmar
export function AvisoFormatoPendiente() {
  const estado = useEstadoApp();
  const puente = puenteEscritorio();
  const pendiente = estado?.audio?.formatoPendiente ?? null;
  const [ahora, setAhora] = useState(() => Date.now());
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!pendiente) return;
    setAhora(Date.now());
    const reloj = window.setInterval(() => setAhora(Date.now()), 250);
    return () => window.clearInterval(reloj);
  }, [pendiente]);

  if (!pendiente || !puente) return null;
  const segundos = segundosRestantes(pendiente.vence, ahora);
  const responder = (accion: () => Promise<void>) => {
    setOcupado(true);
    accion().catch(avisarError).finally(() => setOcupado(false));
  };

  return (
    <div
      role="alertdialog"
      aria-labelledby="formato-pendiente-titulo"
      aria-describedby="formato-pendiente-detalle"
      data-testid="formato-pendiente"
      className="mb-6 p-5 rounded-[2rem] bg-[var(--c-card-bg)] border-2 border-[var(--c-primary)] shadow-lg flex flex-wrap items-center justify-between gap-4"
    >
      <div className="min-w-0">
        <p id="formato-pendiente-titulo" className="text-sm font-extrabold text-[var(--c-text)]">
          ¿Se escucha bien «{pendiente.nombre}» en {textoFormato(pendiente.nuevo)}?
        </p>
        <p id="formato-pendiente-detalle" className="text-xs font-medium text-[var(--c-text-muted)]" aria-live="polite">
          Si no confirmás, vuelve a {textoFormato(pendiente.anterior)} en <span className="font-extrabold tabular-nums" data-testid="formato-segundos">{segundos}</span> s.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={ocupado}
          onClick={() => responder(() => puente.audio.deshacerFormato())}
          className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50"
          autoFocus
        >
          Volver al anterior
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => responder(() => puente.audio.confirmarFormato())}
          className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          Sí, dejarlo
        </button>
      </div>
    </div>
  );
}
