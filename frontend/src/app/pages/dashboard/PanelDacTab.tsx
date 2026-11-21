// =========================================================================
// MIXXMATCH FRONTEND - PESTAÑA PANEL DAC (WEB)
// Lo que se puede saber de la salida de audio desde el navegador, sin simular nada: frecuencia de
// mezcla, latencia, canales y las salidas que el navegador muestra (panelDac.ts); el DAC del setup
// con su potencia declarada; y una guía corta de bit-perfect. Elegir la salida, el formato o el
// volumen necesita acceso al sistema: eso lo hace la sección Dispositivos de la app de escritorio.
// =========================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AudioLines, Cpu, MonitorSpeaker, RefreshCw } from 'lucide-react';
import { type CatalogItem } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { EstadoVacio } from '../../components/Estados';
import { textoFrecuencia } from '../../../plataforma/salidas';
import { leerAudioDelNavegador, textoLatencia, type AudioDelNavegador } from './panelDac';

const CLASE_TARJETA = 'p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6';
const CLASE_TITULO = 'text-lg font-bold flex items-center gap-2 text-[var(--c-text)] border-b border-[var(--c-border)] pb-4';
const CLASE_DATO = 'p-5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] min-w-0';
const CLASE_ETIQUETA = 'text-[10px] font-bold text-[var(--c-text-muted)] uppercase tracking-wider mb-1';

interface PanelDacTabProps {
  catalog: CatalogItem[];
  inventory: string[];
  selectedSrcId: string;
  setSelectedSrcId: (id: string) => void;
}

// Un dato medido, con su nombre
function Dato({ etiqueta, valor, testId, ayuda }: { etiqueta: string; valor: string; testId: string; ayuda: string }) {
  return (
    <div className={CLASE_DATO} title={ayuda}>
      <p className={CLASE_ETIQUETA}>{etiqueta}</p>
      <p className="text-xl font-black text-[var(--c-primary)] truncate" data-testid={testId}>{valor}</p>
    </div>
  );
}

// Panel DAC de la web
export function PanelDacTab({ catalog, inventory, selectedSrcId, setSelectedSrcId }: PanelDacTabProps) {
  const [audio, setAudio] = useState<AudioDelNavegador | null>(null);
  const [leyendo, setLeyendo] = useState(false);

  const medir = useCallback(() => {
    setLeyendo(true);
    leerAudioDelNavegador()
      .then(setAudio, () => setAudio({ frecuenciaHz: null, latenciaMs: null, canales: null, salidas: null }))
      .finally(() => setLeyendo(false));
  }, []);
  useEffect(() => { medir(); }, [medir]);

  // Solo las fuentes que están en el inventario del usuario
  const dacsEnSetup = useMemo(() => catalog.filter(c => c.type === 'source' && inventory.includes(c.id)), [catalog, inventory]);
  const dacActivo = dacsEnSetup.find(c => c.id === selectedSrcId) ?? dacsEnSetup[0] ?? null;

  return (
    <div className="@container space-y-8" data-testid="panel-dac">
      <div>
        <h1 className="text-3xl font-extrabold text-[var(--c-text)] mb-1">Panel DAC</h1>
        <p className="text-[var(--c-text-muted)] text-sm">
          Lo que el navegador puede ver de tu salida de audio. Elegir la salida, el formato o el volumen necesita acceso al sistema: eso está en la app de escritorio, en Dispositivos.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <section className={cn(CLASE_TARJETA, 'lg:col-span-2')} data-testid="dac-navegador">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--c-border)] pb-4">
            <h2 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)]">
              <Activity className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Tu salida, según el navegador
            </h2>
            <button
              type="button"
              onClick={medir}
              disabled={leyendo}
              className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', leyendo && 'animate-spin')} aria-hidden="true" /> Volver a medir
            </button>
          </div>

          <div className="grid grid-cols-1 @xl:grid-cols-3 gap-4">
            <Dato
              etiqueta="Frecuencia de mezcla"
              valor={audio?.frecuenciaHz ? textoFrecuencia(audio.frecuenciaHz) : audio ? 'Sin dato' : '…'}
              testId="dac-frecuencia"
              ayuda="La frecuencia a la que el sistema mezcla el audio de tu salida predeterminada"
            />
            <Dato
              etiqueta="Latencia de salida"
              valor={audio?.latenciaMs ? textoLatencia(audio.latenciaMs) : audio ? 'Sin dato' : '…'}
              testId="dac-latencia"
              ayuda="Cuánto tarda el audio del navegador en llegar a la salida"
            />
            <Dato
              etiqueta="Canales"
              valor={audio?.canales ? String(audio.canales) : audio ? 'Sin dato' : '…'}
              testId="dac-canales"
              ayuda="Cuántos canales acepta la salida predeterminada"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">Salidas que ve el navegador</p>
            {audio?.salidas ? (
              <ul className="space-y-1.5" data-testid="dac-salidas">
                {audio.salidas.map(nombre => (
                  <li key={nombre} className="text-sm font-semibold text-[var(--c-text)] flex items-center gap-2">
                    <MonitorSpeaker className="w-4 h-4 text-[var(--c-secondary)] shrink-0" aria-hidden="true" /> {nombre}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed" data-testid="dac-sin-salidas">
                Por privacidad, el navegador no muestra qué salidas tenés sin pedirte un permiso. La app de escritorio las ve todas, con su formato y su volumen.
              </p>
            )}
          </div>

          <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
            Todo lo que suena en el navegador pasa por el mezclador del sistema y sale a esa frecuencia: el navegador nunca reproduce en modo exclusivo.
          </p>
        </section>

        <section className={CLASE_TARJETA} data-testid="dac-setup">
          <h2 className={CLASE_TITULO}>
            <Cpu className="w-5 h-5 text-[var(--c-secondary)]" aria-hidden="true" /> DAC de tu setup
          </h2>
          {dacActivo ? (
            <div className="space-y-4">
              {dacsEnSetup.length > 1 && (
                <select
                  value={dacActivo.id}
                  onChange={e => setSelectedSrcId(e.target.value)}
                  aria-label="DAC de tu setup"
                  className="w-full p-2.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer"
                >
                  {dacsEnSetup.map(src => <option key={src.id} value={src.id}>{src.name}</option>)}
                </select>
              )}
              <div className={CLASE_DATO}>
                <p className={CLASE_ETIQUETA}>Equipo</p>
                <p className="text-base font-extrabold text-[var(--c-text)]">{dacActivo.name}</p>
                {dacActivo.typeLabel && <p className="text-xs font-medium text-[var(--c-text-muted)]">{dacActivo.typeLabel}</p>}
              </div>
              <div className={CLASE_DATO}>
                <p className={CLASE_ETIQUETA}>Potencia declarada</p>
                <p className="text-base font-extrabold text-[var(--c-text)]">{dacActivo.power || 'Sin dato de potencia'}</p>
              </div>
            </div>
          ) : (
            <EstadoVacio variante="interno" icono={Cpu} titulo="Todavía no hay un DAC en tu inventario" detalle="Agregá tu DAC o tu amplificador desde el Catálogo para ver acá sus datos." />
          )}
        </section>
      </div>

      <section className={CLASE_TARJETA} data-testid="guia-bit-perfect">
        <h2 className={CLASE_TITULO}>
          <AudioLines className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Bit-perfect, sin vueltas
        </h2>
        <ul className="grid grid-cols-1 @3xl:grid-cols-3 gap-4 text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
          <li className={CLASE_DATO}><strong className="block text-sm text-[var(--c-text)] mb-1">Qué es</strong>Que los datos del archivo lleguen al DAC sin ningún cambio: sin mezclar, sin convertir la frecuencia y sin tocar el volumen digital.</li>
          <li className={CLASE_DATO}><strong className="block text-sm text-[var(--c-text)] mb-1">Cómo se logra</strong>Con un reproductor en modo exclusivo (WASAPI exclusivo o ASIO en Windows). En el modo compartido de siempre, el sistema mezcla y convierte al formato de la salida.</li>
          <li className={CLASE_DATO}><strong className="block text-sm text-[var(--c-text)] mb-1">Y el EQ</strong>Un EQ cambia los datos a propósito: con EQ no hay bit-perfect. En modo exclusivo, además, el EQ del sistema no suena; si lo querés, tiene que ir en el reproductor.</li>
        </ul>
      </section>
    </div>
  );
}
