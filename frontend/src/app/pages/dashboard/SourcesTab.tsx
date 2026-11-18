// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA FUENTES HI-RES
// Directorio informativo de servicios de streaming de alta resolución: calidad máxima, formato y si
// permiten salida bit-perfect.
// =========================================================================

import React from 'react';
import { Disc3 } from 'lucide-react';
import { cn } from '../../components/ui/utils';

const STREAMING_SERVICES = [
  { name: 'Apple Music', maxQuality: '24-bit / 192 kHz', format: 'ALAC Lossless', bitPerfect: true, logo: '🎵', desc: 'Máxima fidelidad nativa con bypass ASIO/WASAPI exclusivo.' },
  { name: 'Qobuz', maxQuality: '24-bit / 192 kHz', format: 'FLAC Hi-Res', bitPerfect: true, logo: '🎼', desc: 'Catálogo de estudio preferido por audiófilos de referencia.' },
  // Tidal dejó MQA el 24/7/2024: el catálogo hi-res pasó a FLAC
  { name: 'Tidal', maxQuality: '24-bit / 192 kHz', format: 'FLAC Hi-Res', bitPerfect: true, logo: '🌊', desc: 'Audio de alta resolución en FLAC (sin MQA desde 2024) con integración nativa a DAC USB.' },
  // Spotify Lossless (Premium) desde septiembre de 2025: FLAC de hasta 24-bit / 44.1 kHz
  { name: 'Spotify', maxQuality: '24-bit / 44.1 kHz', format: 'FLAC Lossless (Premium)', bitPerfect: false, logo: '🎧', desc: 'Lossless sin costo extra en Premium, pero sin modo exclusivo: pasa por el mezclador del sistema operativo.' },
];


// Tarjetas de los servicios de streaming
export function SourcesTab() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
          <Disc3 className="w-7 h-7 text-[var(--c-primary)]" /> Directorio de Fuentes & Streaming Hi-Res
        </h1>
        <p className="text-[var(--c-text-muted)] text-sm">Compatibilidad Bit-Perfect de servicios y aplicaciones de audio de alta fidelidad.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {STREAMING_SERVICES.map(srv => (
          <div key={srv.name} className="p-6 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{srv.logo}</span>
                <div>
                  <h3 className="font-extrabold text-base">{srv.name}</h3>
                  <p className="text-xs text-[var(--c-text-muted)] font-semibold">{srv.format}</p>
                </div>
              </div>
              <span className={cn("px-3 py-1 rounded-full text-xs font-bold border", srv.bitPerfect ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200")}>
                {srv.bitPerfect ? "Bit-Perfect Nativo" : "Shared Mixer"}
              </span>
            </div>

            <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">{srv.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
