// =========================================================================
// MIXXMATCH FRONTEND - APLICAR EL EQ A TODO EL SISTEMA (SOLO APP DE ESCRITORIO)
// Bloque de la exportación de EQ: aplica el perfil a todo el audio de Windows con Equalizer APO
// (por el puente nativo, escritorio/preload.js) o lo quita. Al aplicarlo, el perfil queda guardado
// en la app; el EQ automático, la bandeja y el atajo se manejan en Ajustar sonido › EQ del sistema.
// =========================================================================

import React, { useState } from 'react';
import { Link } from 'react-router';
import { MonitorSpeaker, Power, Loader2, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { type PEQBand } from '../../../services/peqService';
import { puenteEscritorio } from '../../../plataforma/plataforma';
import { useEstadoApp } from '../../../plataforma/useEstadoApp';
import { textoExportacion } from './peq';

interface EqSistemaPanelProps {
  nombre: string;
  bandas: PEQBand[];
}

// Estado de Equalizer APO y botones Aplicar / Quitar
export function EqSistemaPanel({ nombre, bandas }: EqSistemaPanelProps) {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const [ocupado, setOcupado] = useState(false);
  const activo = estado?.perfiles.find(p => p.id === estado.perfilActivo) ?? null;

  const ejecutar = async (accion: 'aplicar' | 'quitar') => {
    if (!puente) return;
    setOcupado(true);
    try {
      if (accion === 'aplicar') {
        await puente.aplicarEqSistema(textoExportacion(bandas, 'apo'), nombre);
        toast.success(`«${nombre}» suena ahora en todo el sistema`);
      } else {
        await puente.quitarEqSistema();
        toast.success('Se quitó el EQ de MixxMatch del sistema');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el EQ del sistema');
    } finally {
      setOcupado(false);
    }
  };

  const texto = !puente
    ? 'Abrí MixxMatch desde la app de escritorio para aplicar el EQ a todo el sistema.'
    : !estado
      ? 'Buscando Equalizer APO…'
      : !estado.apo.disponible
        ? estado.apo.motivo
        : activo
          ? estado.encendido
            ? `Suena «${activo.nombre}» en todo el audio de Windows.`
            : `«${activo.nombre}» está apagado: queda solo el preamp, para comparar.`
          : estado.apo.activo
            ? 'Equalizer APO está aplicando un EQ de MixxMatch a todo el audio de Windows.'
            : 'Equalizer APO está listo. El EQ se aplica al instante a todo lo que suene en la PC.';

  return (
    <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] space-y-3" data-testid="eq-sistema">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 shrink-0 rounded-xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center">
          <MonitorSpeaker className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-extrabold">EQ en todo el sistema</h4>
          <p className="text-xs font-medium text-[var(--c-text-muted)]">{texto}</p>
        </div>
      </div>
      {puente && estado?.apo.disponible && (
        <>
          <div className="flex gap-3">
            <button
              onClick={() => ejecutar('aplicar')}
              disabled={ocupado || bandas.length === 0}
              className="flex-1 py-3 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <MonitorSpeaker className="w-4 h-4" />} Aplicar al sistema
            </button>
            <button
              onClick={() => ejecutar('quitar')}
              disabled={ocupado || (!activo && !estado.apo.activo)}
              className="flex-1 py-3 rounded-xl text-xs font-extrabold border border-[var(--c-border)] bg-[var(--c-card-bg)] text-[var(--c-text)] hover:bg-[var(--c-card-bg-hover)] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Power className="w-4 h-4" /> Quitar del sistema
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[var(--c-text-muted)]">
              {estado.salidaActual?.apo === false
                ? `Equalizer APO no está instalado en «${estado.salidaActual.nombre}»: el EQ no se va a escuchar ahí.`
                : estado.eqAutomatico && estado.salidaActual
                  ? `Con el EQ automático, lo que apliques queda asociado a «${estado.salidaActual.nombre}».`
                  : 'El perfil que apliques queda guardado en la app.'}
            </p>
            <Link
              to="/dashboard?tab=ajustar&vista=sistema"
              className="text-[11px] font-extrabold text-[var(--c-primary)] hover:underline inline-flex items-center gap-1"
            >
              Más opciones en EQ del sistema <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
