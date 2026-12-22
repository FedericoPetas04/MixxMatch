// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: CONTROLES DE CADA AJUSTE
// La fila de un ajuste (nombre, ayuda y control) y el control que corresponde a su tipo:
// interruptor, lista de opciones, selector de tema, deslizador, captura de atajo y dirección del
// servidor. Cada cambio se guarda al instante; si el valor no sirve, el motivo se muestra en la fila.
// =========================================================================

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Keyboard, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { Interruptor } from '../app/components/Interruptor';
import { THEMES } from '../app/components/ThemeProvider';
import { plataformaActual } from '../plataforma/plataforma';
import { atajoDeEvento, revisarAtajo } from './atajos';
import { opcionesDe, type Definicion, type Valor } from './definicion';
import { usePreferencia } from './usePreferencias';

export const CLASE_FILA = 'p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]';
export const CLASE_SELECT = 'p-2.5 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed max-w-full';
export const CLASE_BOTON = 'px-3 py-2 rounded-xl text-xs font-extrabold border border-[var(--c-border)] bg-[var(--c-card-bg)] text-[var(--c-text)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';
export const CLASE_BOTON_PRIMARIO = 'px-3 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity disabled:opacity-50 inline-flex items-center gap-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)]';

// Muestra el motivo si un cambio no se pudo guardar
const avisarError = (error: unknown) => toast.error(error instanceof Error ? error.message : 'No se pudo guardar el ajuste');

interface FilaProps {
  nombre: string;
  ayuda?: React.ReactNode;
  // Id del control, para asociarle el nombre
  idControl?: string;
  // El control va debajo del texto en lugar de a la derecha
  apilado?: boolean;
  children: React.ReactNode;
  testId?: string;
}

// Fila de un ajuste: nombre y ayuda a la izquierda, control a la derecha
export function FilaAjuste({ nombre, ayuda, idControl, apilado, children, testId }: FilaProps) {
  return (
    <div data-testid={testId} className={cn(CLASE_FILA, apilado ? 'space-y-3' : 'flex flex-wrap items-center justify-between gap-x-4 gap-y-3')}>
      <div className="min-w-0 flex-1 basis-56">
        {idControl
          ? <label htmlFor={idControl} className="block text-sm font-bold text-[var(--c-text)]">{nombre}</label>
          : <p className="text-sm font-bold text-[var(--c-text)]">{nombre}</p>}
        {ayuda && <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">{ayuda}</p>}
      </div>
      {children}
    </div>
  );
}

// Selector de tema: una pastilla por tema, con su color
function SelectorTema({ ruta, definicion }: { ruta: string; definicion: Definicion }) {
  const [valor, cambiar] = usePreferencia<string>(ruta);
  return (
    <div role="radiogroup" aria-label={definicion.nombre} className="flex flex-wrap gap-2">
      {opcionesDe(definicion, plataformaActual()).map(opcion => {
        const tema = THEMES.find(t => t.id === opcion.valor);
        const elegido = valor === opcion.valor;
        return (
          <button
            key={opcion.valor}
            type="button"
            role="radio"
            aria-checked={elegido}
            onClick={() => cambiar(String(opcion.valor)).catch(avisarError)}
            className={cn(
              'flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full text-xs font-bold border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]',
              elegido
                ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-[var(--c-primary)]'
                : 'bg-[var(--c-card-bg)] text-[var(--c-text)] border-[var(--c-border)] hover:border-[var(--c-primary)]'
            )}
          >
            <span
              aria-hidden="true"
              className="w-4 h-4 rounded-full border border-black/10 shadow-inner"
              style={{ background: tema ? tema.hex : 'linear-gradient(135deg, #FAFAFA 50%, #111118 50%)' }}
            />
            {opcion.etiqueta}
            {elegido && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

// Captura de un atajo global: se aprieta la combinación y se guarda sola
function CapturaAtajo({ ruta, definicion, fallido }: { ruta: string; definicion: Definicion; fallido: boolean }) {
  const [valor, cambiar] = usePreferencia<string | null>(ruta);
  const [capturando, setCapturando] = useState(false);
  const [motivo, setMotivo] = useState<string | null>(null);
  const boton = useRef<HTMLButtonElement>(null);

  // Mientras captura, la próxima combinación completa es el atajo; Escape cancela
  useEffect(() => {
    if (!capturando) return;
    const alTeclear = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { setCapturando(false); return; }
      const atajo = atajoDeEvento(e);
      if (atajo === null) return;
      const revisado = revisarAtajo(atajo);
      if (!revisado.atajo) { setMotivo(revisado.motivo ?? null); return; }
      setCapturando(false);
      cambiar(revisado.atajo).then(() => setMotivo(null), (error: unknown) => setMotivo(error instanceof Error ? error.message : 'No se pudo guardar el atajo'));
    };
    const alSalir = () => setCapturando(false);
    window.addEventListener('keydown', alTeclear, true);
    boton.current?.addEventListener('blur', alSalir);
    const elBoton = boton.current;
    return () => {
      window.removeEventListener('keydown', alTeclear, true);
      elBoton?.removeEventListener('blur', alSalir);
    };
  }, [capturando, cambiar]);

  return (
    <div className="flex flex-col items-end gap-1.5 max-w-full">
      <div className="flex items-center gap-2">
        <button
          ref={boton}
          type="button"
          aria-label={`${definicion.nombre}: ${valor ?? 'sin atajo'}. Cambiar`}
          onClick={() => { setMotivo(null); setCapturando(v => !v); }}
          className={cn(CLASE_BOTON, 'min-w-36 justify-center font-mono', capturando && 'border-[var(--c-primary)] text-[var(--c-primary)]')}
        >
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
          {capturando ? 'Apretá el atajo…' : valor ?? 'Sin atajo'}
        </button>
        {valor && !capturando && (
          <button type="button" aria-label={`Quitar el atajo de ${definicion.nombre}`} title="Quitar el atajo" onClick={() => cambiar(null).then(() => setMotivo(null), avisarError)} className={cn(CLASE_BOTON, 'px-2')}>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {motivo && <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300 max-w-xs text-right">{motivo}</p>}
      {!motivo && fallido && valor && <p role="alert" className="text-xs font-semibold text-amber-700 dark:text-amber-200 max-w-xs text-right">Otro programa ya usa este atajo: elegí otro.</p>}
      {capturando && !motivo && <p className="text-xs font-medium text-[var(--c-text-muted)]">Escape para cancelar.</p>}
    </div>
  );
}

// Dirección del servidor: se escribe, se guarda y se aplica al reiniciar
function CampoServidor({ ruta, definicion, id }: { ruta: string; definicion: Definicion; id: string }) {
  const [valor, cambiar] = usePreferencia<string | null>(ruta);
  const [texto, setTexto] = useState(valor ?? '');
  const [motivo, setMotivo] = useState<string | null>(null);
  useEffect(() => { setTexto(valor ?? ''); }, [valor]);

  const guardar = (nuevo: string | null) => cambiar(nuevo).then(
    () => { setMotivo(null); toast.success('Servidor guardado. Se usa desde el próximo arranque.'); },
    (error: unknown) => setMotivo(error instanceof Error ? error.message : 'No se pudo guardar')
  );

  return (
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); guardar(texto.trim() === '' ? null : texto.trim()); }}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="url"
          inputMode="url"
          value={texto}
          onChange={e => setTexto(e.target.value)}
          placeholder="El predeterminado de la app"
          aria-describedby={motivo ? `${id}-error` : undefined}
          aria-invalid={Boolean(motivo)}
          aria-label={definicion.nombre}
          className="flex-1 min-w-56 p-2.5 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] font-mono text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)]"
        />
        <button type="submit" disabled={(texto.trim() || null) === valor} className={CLASE_BOTON_PRIMARIO}>Guardar</button>
        {valor && <button type="button" onClick={() => guardar(null)} className={CLASE_BOTON}>Usar el predeterminado</button>}
      </div>
      {motivo && <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">{motivo}</p>}
    </form>
  );
}

interface ControlProps {
  ruta: string;
  definicion: Definicion;
  // Claves de los atajos que no se pudieron registrar
  atajosFallidos?: string[];
  deshabilitado?: boolean;
}

// La fila completa de un ajuste, con el control de su tipo
export function Ajuste({ ruta, definicion, atajosFallidos = [], deshabilitado }: ControlProps) {
  const id = useId();
  const [valor, cambiar] = usePreferencia<Valor>(ruta);
  const guardar = (nuevo: Valor) => { cambiar(nuevo).catch(avisarError); };
  const comun = { nombre: definicion.nombre, ayuda: definicion.ayuda, testId: `ajuste-${ruta}` };

  if (ruta === 'apariencia.tema') {
    return <FilaAjuste {...comun} apilado><SelectorTema ruta={ruta} definicion={definicion} /></FilaAjuste>;
  }

  switch (definicion.tipo) {
    case 'booleano':
      return (
        <FilaAjuste {...comun}>
          <Interruptor etiqueta={definicion.nombre} activo={valor === true} deshabilitado={deshabilitado} onCambiar={guardar} />
        </FilaAjuste>
      );
    case 'opcion': {
      const opciones = opcionesDe(definicion, plataformaActual());
      return (
        <FilaAjuste {...comun} idControl={id}>
          <select
            id={id}
            value={String(valor)}
            disabled={deshabilitado}
            onChange={e => guardar(opciones.find(o => String(o.valor) === e.target.value)?.valor ?? definicion.inicial)}
            className={CLASE_SELECT}
          >
            {opciones.map(o => <option key={o.valor} value={String(o.valor)}>{o.etiqueta}</option>)}
          </select>
        </FilaAjuste>
      );
    }
    case 'numero':
      return (
        <FilaAjuste {...comun} idControl={id}>
          <div className="flex items-center gap-3">
            <input
              id={id}
              type="range"
              min={definicion.min}
              max={definicion.max}
              step={definicion.paso}
              value={Number(valor)}
              disabled={deshabilitado}
              onChange={e => guardar(Number(e.target.value))}
              className="w-40 accent-[var(--c-primary)] cursor-pointer"
            />
            <output htmlFor={id} className="w-12 text-right text-xs font-extrabold text-[var(--c-text)] tabular-nums">{String(valor)}{definicion.unidad}</output>
          </div>
        </FilaAjuste>
      );
    case 'atajo':
      return (
        <FilaAjuste {...comun}>
          <CapturaAtajo ruta={ruta} definicion={definicion} fallido={atajosFallidos.includes(ruta.split('.')[1])} />
        </FilaAjuste>
      );
    case 'url':
      return <FilaAjuste {...comun} idControl={id} apilado><CampoServidor ruta={ruta} definicion={definicion} id={id} /></FilaAjuste>;
    case 'texto':
      // Los ajustes de texto tienen su propio control en la pantalla (por ejemplo, el perfil por defecto)
      return null;
  }
}
