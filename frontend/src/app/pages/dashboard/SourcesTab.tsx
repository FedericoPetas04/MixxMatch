// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA FUENTES HI-RES
// Directorio informativo de servicios de streaming: calidad máxima, formato y si la app de escritorio
// tiene modo exclusivo (el audio llega al DAC sin cambios, bit-perfect) o pasa por el mezclador del
// sistema. También explica que el EQ de todo Windows no se aplica en modo exclusivo.
// =========================================================================

import React from 'react';
import { Disc3, Info } from 'lucide-react';
import { cn } from '../../components/ui/utils';

// Un servicio de streaming y lo que entrega en su app de escritorio para Windows
interface Servicio {
  nombre: string;
  logo: string;
  // Calidad máxima y formato del catálogo de mejor calidad
  calidad: string;
  formato: string;
  // true si la app de Windows tiene modo exclusivo (salida bit-perfect)
  exclusivo: boolean;
  detalle: string;
}

// Datos revisados en diciembre de 2026 (cambian seguido: ver docs/datos-del-catalogo.md)
const SERVICIOS: Servicio[] = [
  {
    nombre: 'Qobuz', logo: '🎼', calidad: 'Hasta 24 bit / 192 kHz', formato: 'FLAC', exclusivo: true,
    detalle: 'Catálogo de estudio muy completo. La app de escritorio tiene modo exclusivo y cambia la frecuencia del DAC según cada tema.'
  },
  {
    // Tidal dejó MQA el 24/7/2024: el catálogo de alta resolución pasó a FLAC
    nombre: 'Tidal', logo: '🌊', calidad: 'Hasta 24 bit / 192 kHz', formato: 'FLAC (sin MQA desde 2024)', exclusivo: true,
    detalle: 'Alta resolución en FLAC. Con el modo exclusivo activado en la app, el audio llega al DAC sin pasar por el mezclador.'
  },
  {
    // Lossless en Premium desde septiembre de 2025; modo exclusivo en Windows desde marzo de 2026 (app 1.2.84)
    nombre: 'Spotify', logo: '🎧', calidad: 'Hasta 24 bit / 44,1 kHz', formato: 'FLAC (Lossless, en Premium)', exclusivo: true,
    detalle: 'Desde 2026 la app de Windows tiene modo exclusivo para Premium. En Mac todavía pasa por el mezclador del sistema.'
  },
  {
    nombre: 'Apple Music', logo: '🎵', calidad: 'Hasta 24 bit / 192 kHz', formato: 'ALAC (Lossless y Hi-Res Lossless)', exclusivo: false,
    detalle: 'La app de Windows no tiene modo exclusivo: el audio pasa por el mezclador, con el formato elegido para la salida en Windows.'
  },
  {
    nombre: 'Deezer', logo: '💿', calidad: '16 bit / 44,1 kHz', formato: 'FLAC (calidad CD)', exclusivo: false,
    detalle: 'Calidad de CD sin pérdida. La app de escritorio no tiene modo exclusivo: pasa por el mezclador del sistema.'
  },
  {
    nombre: 'YouTube Music', logo: '▶️', calidad: 'Hasta 256 kbps', formato: 'AAC / Opus (con pérdida)', exclusivo: false,
    detalle: 'Comprimido con pérdida: suena bien, pero no es alta resolución. Se escucha desde el navegador o el teléfono.'
  }
];

// Tarjetas de los servicios de streaming
export function SourcesTab() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
          <Disc3 className="w-7 h-7 text-[var(--c-primary)]" aria-hidden="true" /> Streaming en alta resolución
        </h1>
        <p className="text-[var(--c-text-muted)] text-sm">
          Qué calidad entrega cada servicio y si su app puede mandarle el audio a tu DAC sin cambios (bit-perfect).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SERVICIOS.map(srv => (
          <div key={srv.nombre} className="p-6 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4" data-testid="servicio-streaming">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-3xl" aria-hidden="true">{srv.logo}</span>
                <div className="min-w-0">
                  <h2 className="font-extrabold text-base">{srv.nombre}</h2>
                  <p className="text-xs text-[var(--c-text-muted)] font-semibold">{srv.formato}</p>
                </div>
              </div>
              <span className={cn(
                'px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0',
                srv.exclusivo ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              )}>
                {srv.exclusivo ? 'Modo exclusivo' : 'Pasa por el mezclador'}
              </span>
            </div>

            <p className="text-sm font-extrabold text-[var(--c-text)]">{srv.calidad}</p>
            <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">{srv.detalle}</p>
          </div>
        ))}
      </div>

      <div className="p-5 rounded-[2rem] border border-[var(--c-border)] bg-[var(--c-card-bg)] flex gap-3 text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[var(--c-primary)]" aria-hidden="true" />
        <p>
          <span className="font-extrabold text-[var(--c-text)]">Modo exclusivo y EQ: </span>
          con el modo exclusivo, la app le habla directo al DAC y el EQ de todo Windows (Equalizer APO) no se aplica.
          Para escuchar con el EQ de MixxMatch, dejá el modo exclusivo apagado. Datos revisados en diciembre de 2026.
        </p>
      </div>
    </div>
  );
}
