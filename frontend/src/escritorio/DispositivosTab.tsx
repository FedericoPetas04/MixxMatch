// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - DISPOSITIVOS
// Las salidas de audio de Windows, en vivo: cuál es la predeterminada (y cambiarla), el formato de
// cada una en modo compartido (con vuelta atrás si no se confirma), volumen y silencio, si tiene
// Equalizer APO y qué perfil suena con ella. Avisa si un programa usa la salida en modo exclusivo,
// porque ahí el EQ no suena. Cierra con Equalizer APO y una guía corta de bit-perfect.
// Los datos vienen del estado de la app (useEstadoApp); los formatos que acepta cada salida y el
// modo exclusivo se preguntan aparte (useAudio.ts). Qué se puede hacer lo decide dispositivos.ts.
// =========================================================================

import React from 'react';
import { AudioLines, CheckCircle2, ExternalLink, Headphones, MonitorSpeaker, RefreshCw, Speaker, Tv, type LucideIcon } from 'lucide-react';
import { cn } from '../app/components/ui/utils';
import { Aviso, EsqueletoSeccion, EstadoVacio } from '../app/components/Estados';
import { puenteEscritorio, type EstadoAppEscritorio, type SalidaAudio, type TipoSalida } from '../plataforma/plataforma';
import { TIPOS_SALIDA, textoFormato, useAccionNativa } from '../plataforma/salidas';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { AvisoExclusivo, ControlVolumen } from './ControlesAudio';
import { claveFormato, formatoDeClave, incluyeActual, motivoSinFormato, motivoSinPredeterminar, ordenarSalidas, perfilDeLaSalida } from './dispositivos';
import { olvidarFormatos, useFormatos } from './useAudio';

const CLASE_TARJETA = 'p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6';
const CLASE_TITULO = 'text-lg font-bold flex items-center gap-2 text-[var(--c-text)]';
const CLASE_ETIQUETA = 'block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider';
const CLASE_INSIGNIA = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border whitespace-nowrap';
const CLASE_BOTON_SUAVE = 'px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5';
const CLASE_BOTON_BORDE = 'px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5';
const CLASE_SELECT = 'w-full p-2.5 rounded-2xl bg-[var(--c-card-bg)] border border-[var(--c-border)] text-xs font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';

// Ícono de cada tipo de salida
const ICONOS: Partial<Record<TipoSalida, LucideIcon>> = {
  auriculares: Headphones,
  auricularConMicrofono: Headphones,
  parlantes: Speaker,
  hdmi: Tv
};

// Encabezado de la pantalla
function Encabezado() {
  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
        <Speaker className="w-7 h-7 text-[var(--c-primary)]" aria-hidden="true" /> Dispositivos
      </h1>
      <p className="text-[var(--c-text-muted)] text-sm">Las salidas de audio de Windows: cuál suena, en qué formato y con qué volumen.</p>
    </div>
  );
}

// Formato actual y lista para cambiarlo
function SelectorFormato({ estado, salida }: { estado: EstadoAppEscritorio; salida: SalidaAudio }) {
  const puente = puenteEscritorio()!;
  const formatos = useFormatos(salida.id, estado.audio.control);
  const { ocupado, ejecutar } = useAccionNativa('No se pudo cambiar el formato');
  const motivo = motivoSinFormato(estado, salida);
  const lista = formatos ?? [];
  const valor = salida.formato && incluyeActual(lista, salida) ? claveFormato(salida.formato) : '';

  return (
    <div className="space-y-2 min-w-0">
      <p className={CLASE_ETIQUETA}>Formato</p>
      <p className="text-sm font-extrabold text-[var(--c-text)]" data-testid="formato-actual">
        {salida.formato ? textoFormato(salida.formato) : 'Sin dato'}
      </p>
      {estado.audio.control && (
        <select
          value={valor}
          disabled={Boolean(motivo) || ocupado || lista.length === 0}
          title={motivo ?? undefined}
          aria-label={`Formato de ${salida.nombre}`}
          onChange={e => {
            const elegido = formatoDeClave(e.target.value);
            if (elegido) ejecutar(() => puente.audio.cambiarFormato(salida.id, elegido.hz, elegido.bits));
          }}
          className={CLASE_SELECT}
        >
          {valor === '' && <option value="" disabled>{formatos === null ? 'Leyendo los formatos…' : lista.length === 0 ? 'Windows no informó los formatos' : 'Elegí un formato'}</option>}
          {lista.map(f => <option key={claveFormato(f)} value={claveFormato(f)}>{textoFormato(f)}</option>)}
        </select>
      )}
      {motivo && estado.audio.control && <p className="text-[11px] font-medium text-[var(--c-text-muted)] leading-relaxed">{motivo}</p>}
    </div>
  );
}

// Una salida de audio, con todo lo que se puede ver y cambiar
function TarjetaSalida({ estado, salida }: { estado: EstadoAppEscritorio; salida: SalidaAudio }) {
  const puente = puenteEscritorio()!;
  const { ocupado, ejecutar } = useAccionNativa('No se pudo cambiar la salida predeterminada');
  const esActual = estado.salidaActual?.id === salida.id;
  const Icono = (salida.tipo && ICONOS[salida.tipo]) || AudioLines;
  const perfil = perfilDeLaSalida(estado, salida);
  const motivo = motivoSinPredeterminar(estado);

  return (
    <li
      aria-label={salida.nombre}
      data-testid="salida"
      data-predeterminada={String(esActual)}
      className={cn('p-5 rounded-[2rem] border space-y-4', esActual ? 'bg-[var(--c-bg)] border-[var(--c-primary)]' : 'bg-[var(--c-bg)] border-[var(--c-border)]')}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center shrink-0">
          <Icono className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold text-[var(--c-text)] truncate" title={salida.nombre}>{salida.nombre}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            {salida.tipo && (
              <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}>{TIPOS_SALIDA[salida.tipo]}</span>
            )}
            {salida.apo !== null && (
              <span
                data-testid="salida-apo"
                className={cn(CLASE_INSIGNIA, salida.apo
                  ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent'
                  : 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}
              >
                {salida.apo ? 'Con Equalizer APO' : 'Sin Equalizer APO'}
              </span>
            )}
            {perfil && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text)] border-[var(--c-border)] normal-case tracking-normal')}>Perfil: {perfil}</span>}
          </div>
        </div>
        {esActual ? (
          <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] border-transparent inline-flex items-center gap-1')} data-testid="salida-predeterminada">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Predeterminada
          </span>
        ) : estado.audio.control && (
          <button
            type="button"
            disabled={Boolean(motivo) || ocupado}
            title={motivo ?? 'Todo el audio de Windows pasa a sonar por esta salida'}
            onClick={() => ejecutar(() => puente.audio.predeterminar(salida.id), `Ahora suena por «${salida.nombre}»`)}
            className={CLASE_BOTON_SUAVE}
          >
            Usar como predeterminada
          </button>
        )}
      </div>

      {estado.audio.control && (
        <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-5 items-start">
          <div className="space-y-2 min-w-0">
            <p className={CLASE_ETIQUETA}>Volumen</p>
            {salida.volumen === null ? <p className="text-sm font-extrabold text-[var(--c-text)]">Sin dato</p> : <ControlVolumen salida={salida} />}
          </div>
          <SelectorFormato estado={estado} salida={salida} />
        </div>
      )}
    </li>
  );
}

// Equalizer APO: dónde está y en qué salidas
function TarjetaApo({ estado }: { estado: EstadoAppEscritorio }) {
  const puente = puenteEscritorio()!;
  const { ocupado, ejecutar } = useAccionNativa('No se pudo abrir el programa de Equalizer APO');
  const conApo = estado.salidas.filter(s => s.apo === true);
  return (
    <section className={CLASE_TARJETA} data-testid="dispositivos-apo">
      <h2 className={cn(CLASE_TITULO, 'border-b border-[var(--c-border)] pb-4')}>
        <MonitorSpeaker className="w-5 h-5 text-[var(--c-secondary)]" aria-hidden="true" /> Equalizer APO
      </h2>
      {estado.apo.disponible ? (
        <div className="space-y-3 text-xs font-semibold text-[var(--c-text)] leading-relaxed">
          <p>Instalado. Carpeta de su configuración: <span className="font-mono break-all select-text text-[var(--c-text-muted)]">{estado.apo.ruta}</span></p>
          <p data-testid="apo-salidas">
            {conApo.length === 0
              ? 'Todavía no está puesto en ninguna de las salidas conectadas: el EQ no se escucha hasta que elijas tu salida en su programa y reinicies la PC.'
              : `Está puesto en: ${conApo.map(s => `«${s.nombre}»`).join(', ')}.`}
          </p>
          <button type="button" disabled={ocupado} onClick={() => ejecutar(() => puente.sistema.abrirConfigurador())} className={CLASE_BOTON_SUAVE}>
            Elegir las salidas en Equalizer APO <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p className="text-xs font-semibold text-[var(--c-text)] leading-relaxed">{estado.apo.motivo ?? 'Equalizer APO no está disponible.'}</p>
      )}
      <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
        Equalizer APO es el programa que aplica el EQ a todo el audio de Windows. Solo actúa en las salidas que elegiste en su programa.
      </p>
    </section>
  );
}

// Guía corta: qué es bit-perfect y qué tiene que ver con el EQ
function GuiaBitPerfect() {
  return (
    <section className={CLASE_TARJETA} data-testid="guia-bit-perfect">
      <h2 className={cn(CLASE_TITULO, 'border-b border-[var(--c-border)] pb-4')}>
        <AudioLines className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Formato, bit-perfect y EQ
      </h2>
      <ul className="space-y-3 text-xs font-medium text-[var(--c-text-muted)] leading-relaxed list-disc pl-5">
        <li><strong className="text-[var(--c-text)]">Modo compartido:</strong> Windows mezcla todo lo que suena y lo manda a la salida en el formato elegido acá. Es el modo en el que funciona el EQ de MixxMatch.</li>
        <li><strong className="text-[var(--c-text)]">Qué formato elegir:</strong> el de la mayoría de tu música evita conversiones (44,1 kHz para CD y casi todo el streaming). Más bits o más frecuencia no mejoran un archivo que no los tiene.</li>
        <li><strong className="text-[var(--c-text)]">Bit-perfect:</strong> necesita un reproductor en modo exclusivo (WASAPI exclusivo o ASIO), que le habla directo al DAC. En ese modo Windows saltea los efectos, así que el EQ del sistema no suena: si querés EQ y bit-perfect a la vez, el EQ tiene que ir en el propio reproductor.</li>
      </ul>
    </section>
  );
}

// Pantalla Dispositivos de la app de escritorio
export function DispositivosTab() {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const { ocupado, ejecutar } = useAccionNativa('No se pudieron volver a leer las salidas');

  if (!puente) {
    return (
      <div className="@container space-y-8">
        <Encabezado />
        <EstadoVacio icono={Speaker} titulo="Abrí MixxMatch desde la app de escritorio" detalle="Las salidas de audio de Windows solo las puede leer y cambiar la app instalada." />
      </div>
    );
  }
  if (!estado) return <EsqueletoSeccion />;

  const salidas = ordenarSalidas(estado.salidas, estado.salidaActual?.id ?? null);
  const escanear = () => ejecutar(async () => {
    olvidarFormatos();
    await puente.audio.escanear();
  }, 'Se volvieron a leer las salidas');

  return (
    <div className="@container space-y-8" data-testid="dispositivos">
      <Encabezado />

      {estado.audio.ultimoError && <Aviso tono="error">{estado.audio.ultimoError}</Aviso>}
      {!estado.audio.control && (
        <Aviso testId="dispositivos-sin-control">
          {puente.capacidades.sistema === 'windows'
            ? 'No está andando el ayudante de audio de Windows, así que solo se ven los nombres de las salidas. Probá cerrar y volver a abrir MixxMatch.'
            : 'El control de las salidas de audio por ahora solo existe en Windows. Acá se ven los nombres que informa el sistema.'}
        </Aviso>
      )}
      {estado.audio.control && estado.audio.cambios === false && (
        <Aviso testId="dispositivos-sin-cambios">
          <span className="block">
            {estado.audio.motivoCambios ?? 'Windows no deja cambiar la salida predeterminada ni el formato desde MixxMatch.'} El volumen y el silencio funcionan igual;
            la salida y el formato se cambian desde la configuración de sonido de Windows.
          </span>
          {puente.capacidades.sistema === 'windows' && (
            <button type="button" onClick={() => ejecutar(() => puente.sistema.abrirSonido())} className={cn(CLASE_BOTON_BORDE, 'mt-2')}>
              Abrir la configuración de sonido <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </Aviso>
      )}
      {estado.salidaActual && <AvisoExclusivo salida={estado.salidaActual} />}

      <section className={CLASE_TARJETA} data-testid="lista-salidas">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--c-border)] pb-4">
          <h2 className={CLASE_TITULO}>
            <Speaker className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Salidas de audio
          </h2>
          <button type="button" onClick={escanear} disabled={ocupado} className={CLASE_BOTON_BORDE}>
            <RefreshCw className={cn('w-3.5 h-3.5', ocupado && 'animate-spin')} aria-hidden="true" /> Volver a escanear
          </button>
        </div>
        {salidas.length === 0 ? (
          <EstadoVacio
            variante="interno"
            icono={Speaker}
            titulo="No hay salidas de audio activas"
            detalle="Conectá tu DAC o tus auriculares. Si ya están conectados, revisá que no estén desactivados en la configuración de sonido de Windows."
          />
        ) : (
          <ul className="space-y-4">
            {salidas.map(s => <TarjetaSalida key={s.id} estado={estado} salida={s} />)}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-8">
        <TarjetaApo estado={estado} />
        <GuiaBitPerfect />
      </div>
    </div>
  );
}
