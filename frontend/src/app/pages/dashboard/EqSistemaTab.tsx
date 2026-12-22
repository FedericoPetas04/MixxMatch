// =========================================================================
// MIXXMATCH FRONTEND - AJUSTAR SONIDO › EQ DEL SISTEMA (SOLO APP DE ESCRITORIO)
// Lo que suena en todo Windows con Equalizer APO y cómo cambia solo:
//  - Ahora suena: el perfil, la salida de audio y el interruptor para comparar (apagado = solo el preamp).
//  - Opciones: EQ automático por salida, el atajo de teclado (se cambia en Configuración) y
//    arrancar con Windows.
//  - Perfiles guardados en la app (se guardan al aplicarlos; con sesión se pueden subir a la cuenta)
//    y el perfil de cada salida de audio,
//    con su tipo y si tiene Equalizer APO (cuando las detecta el audio de Windows).
//  - Avisos: sin Equalizer APO, el último error, otras instrucciones de config.txt que se suman al
//    perfil y, si MixxMatch desactivó el ejemplo de fábrica de Equalizer APO, dónde quedó la copia.
// Todo pasa por el puente nativo; el estado llega con useEstadoApp y se actualiza solo, también
// cuando el cambio viene del ícono de la bandeja, del atajo o de un cambio de salida.
// =========================================================================

import React from 'react';
import { Link } from 'react-router';
import { AlertTriangle, FolderHeart, Headphones, Keyboard, MonitorSpeaker, Settings2, Trash2 } from 'lucide-react';
import { puenteEscritorio, type EstadoAppEscritorio, type SalidaAudio } from '../../../plataforma/plataforma';
import { TIPOS_SALIDA, esDeSalida, useAccionNativa } from '../../../plataforma/salidas';
import { useEstadoApp } from '../../../plataforma/useEstadoApp';
import { cn } from '../../components/ui/utils';
import { Interruptor } from '../../components/Interruptor';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { SubirPerfilACuenta } from './SubirPerfilACuenta';

interface EqSistemaTabProps {
  // Lleva a Ajustar sonido › Ecualizar, donde se aplican los perfiles
  onIrAEcualizar: () => void;
  // Para subir un perfil guardado a la cuenta: la sesión, el catálogo, el inventario y el auricular de la cadena
  usuario?: Usuario | null;
  catalog?: CatalogItem[];
  inventory?: string[];
  selectedHpId?: string;
}

const CLASE_TARJETA = 'p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6';
const CLASE_FILA = 'p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]';
const CLASE_SELECT = 'w-full p-3.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const CLASE_ETIQUETA = 'block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider';
const CLASE_INSIGNIA = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border whitespace-nowrap';

// Fila con un título, una explicación y un control a la derecha
function FilaOpcion({ titulo, detalle, children }: { titulo: string; detalle: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={cn(CLASE_FILA, 'flex items-center justify-between gap-4')}>
      <div>
        <p className="text-sm font-bold text-[var(--c-text)]">{titulo}</p>
        <p className="text-xs text-[var(--c-text-muted)] font-medium">{detalle}</p>
      </div>
      {children}
    </div>
  );
}

// Cómo se detectan las salidas, para el pie de la lista
const DETECCION: Record<EstadoAppEscritorio['deteccion'], string> = {
  windows: 'Las salidas se detectan con el audio de Windows, al instante.',
  chromium: 'Detección básica: no se sabe el tipo de cada salida ni si tiene Equalizer APO.',
  prueba: 'Salidas simuladas (modo de prueba).'
};

// Salidas para la lista: la actual, las conectadas y las que tienen perfil aunque estén desconectadas
function salidasParaLista(estado: EstadoAppEscritorio): { salida: SalidaAudio; conectada: boolean }[] {
  const lista: { salida: SalidaAudio; conectada: boolean }[] = [];
  for (const s of [estado.salidaActual, ...estado.salidas]) {
    if (s && !lista.some(x => x.salida.id === s.id)) lista.push({ salida: s, conectada: true });
  }
  for (const a of estado.asignaciones) {
    if (!lista.some(x => esDeSalida(a, x.salida))) {
      lista.push({ salida: { id: a.salidaId, nombre: a.nombre, tipo: null, apo: null, formato: null, volumen: null, silencio: null }, conectada: false });
    }
  }
  return lista;
}

// Fecha legible de la última vez que se aplicó un perfil ('' si no se sabe)
function fechaAplicado(iso: string) {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime()) || fecha.getTime() === 0) return '';
  return fecha.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

// Vista EQ del sistema
export function EqSistemaTab({ onIrAEcualizar, usuario = null, catalog = [], inventory = [], selectedHpId = '' }: EqSistemaTabProps) {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const { ocupado, ejecutar } = useAccionNativa();

  if (!puente) {
    return (
      <div className={cn(CLASE_TARJETA, 'text-center')}>
        <p className="text-sm font-medium text-[var(--c-text-muted)]">Abrí MixxMatch desde la app de escritorio para manejar el EQ del sistema.</p>
      </div>
    );
  }
  if (!estado) return <p className="text-sm font-semibold text-[var(--c-text-muted)]">Cargando el EQ del sistema...</p>;

  const activo = estado.perfiles.find(p => p.id === estado.perfilActivo) ?? null;
  const apoListo = estado.apo.disponible;
  const salidasDePerfil = (id: string) => estado.asignaciones.filter(a => a.perfilId === id).map(a => a.nombre);
  const perfilDeSalida = (s: SalidaAudio) =>
    (estado.asignaciones.find(a => a.salidaId === s.id) ?? estado.asignaciones.find(a => esDeSalida(a, s)))?.perfilId ?? '';
  const salidas = salidasParaLista(estado);
  const actual = estado.salidaActual;
  // Aviso por salida solo si Equalizer APO está instalado en la PC (si no, ya lo dice el aviso general)
  const sinApo = (s: SalidaAudio) => apoListo && s.apo === false;
  // Instrucciones de config.txt que no son de MixxMatch (se muestran las primeras)
  const otrasLineas = apoListo ? estado.apo.otrasLineas ?? [] : [];
  const OTRAS_A_LA_VISTA = 5;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
          <MonitorSpeaker className="w-7 h-7 text-[var(--c-primary)]" /> EQ del sistema
        </h1>
        <p className="text-[var(--c-text-muted)] text-sm">
          El EQ que suena en todo Windows con Equalizer APO. Sigue funcionando con la ventana cerrada: manejalo desde el ícono junto al reloj.
        </p>
      </div>

      {!apoListo && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold leading-relaxed flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {estado.apo.motivo}
        </div>
      )}
      {otrasLineas.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold leading-relaxed flex items-start gap-2" data-testid="eq-sistema-otras-lineas">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-2">
            <p>La configuración de Equalizer APO tiene otras instrucciones activas además de MixxMatch. Si cambian el sonido, se suman a tu perfil y no vas a escuchar lo que calculó la app:</p>
            <ul className="space-y-1 font-mono font-medium break-all">
              {otrasLineas.slice(0, OTRAS_A_LA_VISTA).map((linea, i) => <li key={i}>{linea}</li>)}
            </ul>
            {otrasLineas.length > OTRAS_A_LA_VISTA && <p>Y {otrasLineas.length - OTRAS_A_LA_VISTA} más.</p>}
            <p>
              Si no las usás, desactivalas poniendo un # al principio de cada una en config.txt{estado.apo.ruta ? ` (en ${estado.apo.ruta})` : ''} o desde el Editor de Equalizer APO.
            </p>
          </div>
        </div>
      )}
      {apoListo && estado.apo.ejemploDesactivado && otrasLineas.length === 0 && (
        <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed" data-testid="eq-sistema-ejemplo-desactivado">
          MixxMatch desactivó el ejemplo con el que se instala Equalizer APO, que bajaba 6 dB y realzaba los graves, para que suene solo tu perfil.
          {estado.apo.copiaOriginal ? ` Tu configuración anterior quedó copiada en «${estado.apo.copiaOriginal}», en la misma carpeta.` : ''}
        </p>
      )}
      {estado.ultimoError && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-semibold leading-relaxed flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {estado.ultimoError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <section className={cn(CLASE_TARJETA, 'lg:col-span-2')} data-testid="eq-sistema-ahora">
          <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)] border-b border-[var(--c-border)] pb-4">
            <MonitorSpeaker className="w-5 h-5 text-[var(--c-primary)]" /> Ahora suena
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={cn(CLASE_FILA, 'min-w-0')}>
              <div className="flex items-center justify-between gap-2">
                <p className={CLASE_ETIQUETA}>Perfil</p>
                {activo && (
                  <span className={cn(CLASE_INSIGNIA, estado.encendido
                    ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent'
                    : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30')}
                  >
                    {estado.encendido ? 'Encendido' : 'Apagado'}
                  </span>
                )}
              </div>
              <p className="text-base font-extrabold text-[var(--c-text)] mt-1.5 truncate" title={activo?.nombre} data-testid="perfil-sonando">
                {activo ? activo.nombre : 'Sin EQ'}
              </p>
            </div>
            <div className={cn(CLASE_FILA, 'min-w-0')}>
              <div className="flex items-center justify-between gap-2">
                <p className={CLASE_ETIQUETA}>Salida de audio</p>
                {actual?.tipo && (
                  <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')} title="Tipo que informa Windows">
                    {TIPOS_SALIDA[actual.tipo]}
                  </span>
                )}
              </div>
              <p className="text-base font-extrabold text-[var(--c-text)] mt-1.5 truncate" title={actual?.nombre} data-testid="salida-actual">
                {actual ? actual.nombre : 'Sin identificar'}
              </p>
              {actual && sinApo(actual) && (
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-1" data-testid="salida-sin-apo">
                  Equalizer APO no está instalado en esta salida: el EQ no se escucha. Agregala en su Configurator.
                </p>
              )}
            </div>
          </div>

          <FilaOpcion
            titulo="EQ encendido"
            detalle={`Apagado deja solo el preamp, para comparar con y sin EQ al mismo volumen.${estado.atajo && estado.atajoRegistrado ? ` Atajo: ${estado.atajo}.` : ''}`}
          >
            <Interruptor
              etiqueta="EQ encendido"
              activo={Boolean(activo) && estado.encendido}
              deshabilitado={!activo || !apoListo || ocupado}
              onCambiar={valor => ejecutar(() => puente.encenderEq(valor))}
            />
          </FilaOpcion>

          <div className="space-y-2">
            <label htmlFor="perfil-sistema" className={CLASE_ETIQUETA}>Perfil que suena</label>
            <select
              id="perfil-sistema"
              value={estado.perfilActivo ?? ''}
              disabled={!apoListo || ocupado}
              onChange={e => ejecutar(() => puente.usarPerfilGuardado(e.target.value || null))}
              className={CLASE_SELECT}
            >
              <option value="">Sin EQ</option>
              {estado.perfiles.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
        </section>

        <section className={CLASE_TARJETA} data-testid="eq-sistema-opciones">
          <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)] border-b border-[var(--c-border)] pb-4">
            <Settings2 className="w-5 h-5 text-[var(--c-secondary)]" /> Opciones
          </h3>

          <FilaOpcion titulo="EQ automático por salida" detalle="Al cambiar de auricular o DAC suena el perfil que usaste la última vez con esa salida (o ninguno).">
            <Interruptor
              etiqueta="EQ automático por salida"
              activo={estado.eqAutomatico}
              deshabilitado={ocupado}
              onCambiar={valor => ejecutar(() => puente.configurarApp({ eqAutomatico: valor }))}
            />
          </FilaOpcion>

          <div className={CLASE_FILA} data-testid="atajo-comparar">
            <p className="text-sm font-bold text-[var(--c-text)] flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" /> Atajo para encender y apagar
            </p>
            <p className="text-xs font-medium text-[var(--c-text-muted)]">
              {!estado.atajo
                ? 'Sin atajo.'
                : estado.atajoRegistrado
                  ? `${estado.atajo}. Funciona desde cualquier programa, aunque MixxMatch esté en la bandeja.`
                  : `${estado.atajo}: otro programa ya usa este atajo.`}
              {' '}
              <Link to="/configuracion?seccion=atajos" className="font-bold text-[var(--c-primary)] hover:underline">Cambiar los atajos</Link>
            </p>
          </div>

          {estado.arranqueDisponible && (
            <FilaOpcion titulo="Arrancar con Windows" detalle="Arranca oculta en la bandeja, con el último EQ.">
              <Interruptor
                etiqueta="Arrancar con Windows"
                activo={estado.arrancarConSistema}
                deshabilitado={ocupado}
                onCambiar={valor => ejecutar(() => puente.configurarApp({ arrancarConSistema: valor }))}
              />
            </FilaOpcion>
          )}

          {estado.bandeja && (
            <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
              Al cerrar la ventana, MixxMatch sigue en la bandeja del sistema y el EQ automático y el atajo siguen andando.
              Para salir: clic derecho en el ícono › Salir.
            </p>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className={CLASE_TARJETA} data-testid="perfiles-guardados">
          <div className="border-b border-[var(--c-border)] pb-4 space-y-1">
            <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)]">
              <FolderHeart className="w-5 h-5 text-[var(--c-primary)]" /> Perfiles guardados en la app
            </h3>
            <p className="text-xs font-medium text-[var(--c-text-muted)]">
              Se guardan al tocar «Aplicar al sistema» en Ajustar sonido. Desde acá o desde la bandeja los cambiás sin abrirlos.
            </p>
          </div>

          {estado.perfiles.length === 0 ? (
            <div className="text-center space-y-4 py-2">
              <p className="text-sm font-medium text-[var(--c-text-muted)]">Todavía no aplicaste ningún EQ al sistema.</p>
              <button
                onClick={onIrAEcualizar}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity"
              >
                Ir a Ecualizar
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {estado.perfiles.map(p => {
                const suena = p.id === estado.perfilActivo;
                const conSalidas = salidasDePerfil(p.id);
                const aplicado = fechaAplicado(p.actualizado);
                return (
                  <li key={p.id} className={cn(CLASE_FILA, 'flex flex-wrap items-center gap-3')}>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--c-text)] truncate" title={p.nombre}>{p.nombre}</p>
                      {aplicado && <p className="text-xs font-medium text-[var(--c-text-muted)] truncate">Aplicado el {aplicado}</p>}
                      {conSalidas.length > 0 && (
                        <p className="text-xs font-medium text-[var(--c-text-muted)] truncate" title={conSalidas.join(', ')}>Con: {conSalidas.join(', ')}</p>
                      )}
                    </div>
                    {suena ? (
                      <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent')}>Suena</span>
                    ) : (
                      <button
                        onClick={() => ejecutar(() => puente.usarPerfilGuardado(p.id), `Suena «${p.nombre}» en todo el sistema`)}
                        disabled={!apoListo || ocupado}
                        aria-label={`Usar ${p.nombre}`}
                        className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 transition-opacity disabled:opacity-50"
                      >
                        Usar
                      </button>
                    )}
                    {usuario && (
                      <SubirPerfilACuenta perfil={p} usuario={usuario} catalogo={catalog} inventario={inventory} cadena={selectedHpId} />
                    )}
                    <button
                      onClick={() => ejecutar(() => puente.borrarPerfilGuardado(p.id), `Se borró «${p.nombre}» de la app`)}
                      disabled={ocupado}
                      aria-label={`Borrar ${p.nombre}`}
                      className="p-2 rounded-xl text-[var(--c-text-muted)] hover:text-rose-600 hover:bg-[var(--c-card-bg-hover)] transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={CLASE_TARJETA} data-testid="eq-por-salida">
          <div className="border-b border-[var(--c-border)] pb-4 space-y-1">
            <h3 className="text-lg font-bold flex items-center gap-2 text-[var(--c-text)]">
              <Headphones className="w-5 h-5 text-[var(--c-secondary)]" /> EQ por salida de audio
            </h3>
            <p className="text-xs font-medium text-[var(--c-text-muted)]">
              {estado.eqAutomatico
                ? 'Qué perfil suena con cada auricular o DAC. Se completa solo con lo que elegís mientras suena cada salida.'
                : 'El EQ automático está apagado: estos perfiles no se aplican solos al cambiar de salida.'}
            </p>
          </div>

          {salidas.length === 0 ? (
            <p className="text-sm font-medium text-[var(--c-text-muted)] text-center py-2">Todavía no se detectó ninguna salida de audio.</p>
          ) : (
            <ul className="space-y-3">
              {salidas.map(({ salida, conectada }) => {
                const esActual = salida.id === actual?.id;
                const perfilId = perfilDeSalida(salida);
                return (
                  <li key={salida.id} className={cn(CLASE_FILA, 'space-y-3')}>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <p className="text-sm font-bold text-[var(--c-text)] truncate flex-1 min-w-0" title={salida.nombre}>{salida.nombre}</p>
                      {salida.tipo && (
                        <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')} title="Tipo que informa Windows">
                          {TIPOS_SALIDA[salida.tipo]}
                        </span>
                      )}
                      {sinApo(salida) && (
                        <span
                          className={cn(CLASE_INSIGNIA, 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30')}
                          title="Equalizer APO no está instalado en esta salida: el EQ no se escucha. Agregala en su Configurator."
                        >
                          Sin Equalizer APO
                        </span>
                      )}
                      {esActual && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent')}>Actual</span>}
                      {!conectada && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}>Desconectada</span>}
                    </div>
                    <select
                      value={perfilId}
                      disabled={ocupado}
                      aria-label={`Perfil para ${salida.nombre}`}
                      onChange={e => ejecutar(() => puente.asignarPerfilASalida(salida.id, e.target.value || null))}
                      className={CLASE_SELECT}
                    >
                      <option value="">Sin EQ</option>
                      {estado.perfiles.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </select>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed" data-testid="deteccion-salidas">
            {DETECCION[estado.deteccion]} Equalizer APO tiene que estar instalado en cada salida (se elige en su Configurator) para que el EQ suene en ella.
          </p>
        </section>
      </div>
    </div>
  );
}
