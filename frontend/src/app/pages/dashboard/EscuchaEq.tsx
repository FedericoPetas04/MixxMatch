// =========================================================================
// MIXXMATCH FRONTEND - ESCUCHAR EL EQ EN EL NAVEGADOR
// Aplica las bandas a un archivo de música local con la Web Audio API y permite
// alternar con y sin EQ al instante. El archivo no sale de la computadora.
// Los filtros son los mismos biquads del gráfico (IIRFilterNode con los coeficientes del cookbook).
// =========================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Music, Upload } from 'lucide-react';
import { type PEQBand } from '../../../services/peqService';
import { calcularPreamp, coeficientesBiquad } from './peq';
import { cn } from '../../components/ui/utils';

interface Grafo {
  ctx: AudioContext;
  entradaEq: GainNode;   // preamp del EQ
  salidaEq: GainNode;    // 1 con EQ, 0 sin EQ
  directo: GainNode;     // camino sin EQ
  filtros: AudioNode[];
}

interface Props {
  bandas: PEQBand[];
  titulo?: string;
  descripcion?: string;
}

// Ganancia en dB → factor lineal
const dbALineal = (db: number) => Math.pow(10, db / 20);

// Reproductor con EQ: elegir archivo, Con EQ / Sin EQ e igualar volumen
export function EscuchaEq({ bandas, titulo = 'Escuchar antes de guardar', descripcion }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const grafo = useRef<Grafo | null>(null);
  const [archivo, setArchivo] = useState<{ nombre: string; url: string } | null>(null);
  const [conEq, setConEq] = useState(true);
  const [igualarVolumen, setIgualarVolumen] = useState(true);
  const [error, setError] = useState('');

  // Los callbacks de audio leen siempre los valores actuales
  const estado = useRef({ bandas, conEq, igualarVolumen });
  estado.current = { bandas, conEq, igualarVolumen };

  const soportado = typeof window !== 'undefined' && typeof window.AudioContext === 'function';
  const preampDb = calcularPreamp(bandas);

  // Rearma la cadena de filtros con las bandas actuales
  const reconstruir = () => {
    const g = grafo.current;
    if (!g) return;
    g.entradaEq.disconnect();
    g.filtros.forEach(f => f.disconnect());
    const fs = g.ctx.sampleRate;
    g.filtros = estado.current.bandas
      .filter(b => b.gain !== 0 && b.frequency < fs / 2)
      .map(b => {
        const c = coeficientesBiquad(b, fs);
        return g.ctx.createIIRFilter(c.b, c.a);
      });
    const cadena: AudioNode[] = [g.entradaEq, ...g.filtros, g.salidaEq];
    for (let i = 0; i < cadena.length - 1; i++) cadena[i].connect(cadena[i + 1]);
    g.entradaEq.gain.value = dbALineal(calcularPreamp(estado.current.bandas));
  };

  // Con EQ o sin EQ, con un fundido corto para evitar clics. "Igualar volumen" aplica el mismo preamp
  // al camino sin EQ: si no, el EQ suena más bajo y la comparación queda sesgada
  const aplicarMezcla = () => {
    const g = grafo.current;
    if (!g) return;
    const { bandas: b, conEq: eq, igualarVolumen: igualar } = estado.current;
    const t = g.ctx.currentTime;
    g.salidaEq.gain.setTargetAtTime(eq ? 1 : 0, t, 0.015);
    g.directo.gain.setTargetAtTime(eq ? 0 : igualar ? dbALineal(calcularPreamp(b)) : 1, t, 0.015);
  };

  // El grafo se crea al primer "play": los navegadores exigen un gesto del usuario para habilitar el audio
  const alReproducir = async () => {
    try {
      if (!grafo.current && audioRef.current) {
        const ctx = new AudioContext();
        const fuente = ctx.createMediaElementSource(audioRef.current);
        const entradaEq = ctx.createGain();
        const salidaEq = ctx.createGain();
        const directo = ctx.createGain();
        fuente.connect(entradaEq);
        fuente.connect(directo);
        salidaEq.connect(ctx.destination);
        directo.connect(ctx.destination);
        grafo.current = { ctx, entradaEq, salidaEq, directo, filtros: [] };
        reconstruir();
        aplicarMezcla();
      }
      await grafo.current?.ctx.resume();
    } catch {
      setError('Tu navegador no permitió procesar el audio. Probá con otro archivo o con Chrome/Firefox actualizados.');
    }
  };

  // Los faders se mueven seguido: la cadena se rearma cuando paran
  const claveBandas = JSON.stringify(bandas);
  useEffect(() => {
    const id = setTimeout(() => { reconstruir(); aplicarMezcla(); }, 120);
    return () => clearTimeout(id);
  }, [claveBandas]);
  useEffect(aplicarMezcla, [conEq, igualarVolumen]);

  // Al salir se libera el audio y el archivo
  useEffect(() => () => { grafo.current?.ctx.close().catch(() => {}); }, []);
  useEffect(() => () => { if (archivo) URL.revokeObjectURL(archivo.url); }, [archivo]);

  const elegirArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    setArchivo({ nombre: f.name, url: URL.createObjectURL(f) });
  };

  return (
    <div className="p-6 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4">
      <div>
        <h3 className="text-base font-black tracking-tight mb-1 flex items-center gap-2">
          <Music className="w-5 h-5 text-[var(--c-primary)]" /> {titulo}
        </h3>
        <p className="text-xs text-[var(--c-text-muted)]">
          {descripcion || 'Elegí un tema de tu computadora y alterná con y sin EQ mientras suena.'} El archivo se procesa en tu navegador: no se sube a ningún lado.
        </p>
      </div>

      {!soportado ? (
        <p className="text-xs font-semibold text-[var(--c-text-muted)]">Tu navegador no soporta la Web Audio API.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary-solid)] hover:text-[var(--c-on-primary)] transition-all shadow-sm cursor-pointer focus-within:ring-2 focus-within:ring-[var(--c-primary)]">
              <Upload className="w-4 h-4" /> {archivo ? 'Cambiar archivo' : 'Elegir un archivo de audio'}
              <input type="file" accept="audio/*" onChange={elegirArchivo} className="sr-only" />
            </label>
            {archivo && <span className="text-[11px] font-bold text-[var(--c-text-muted)] truncate max-w-[16rem]">{archivo.nombre}</span>}
          </div>

          {archivo && (
            <>
              <audio ref={audioRef} src={archivo.url} controls onPlay={alReproducir} className="w-full" aria-label="Reproductor de prueba del EQ" />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex p-1 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]" role="radiogroup" aria-label="Escuchar con o sin EQ">
                  {[{ v: true, label: 'Con EQ' }, { v: false, label: 'Sin EQ' }].map(o => (
                    <button
                      key={o.label}
                      role="radio"
                      aria-checked={conEq === o.v}
                      onClick={() => setConEq(o.v)}
                      className={cn(
                        'px-4 py-1.5 rounded-xl text-xs font-bold transition-all',
                        conEq === o.v ? 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-sm' : 'text-[var(--c-text-muted)] hover:text-[var(--c-text)]'
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                  <input type="checkbox" checked={igualarVolumen} onChange={(e) => setIgualarVolumen(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
                  Igualar volumen ({preampDb.toFixed(1)} dB también sin EQ)
                </label>
              </div>
            </>
          )}
          {error && <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{error}</p>}
        </>
      )}
    </div>
  );
}
