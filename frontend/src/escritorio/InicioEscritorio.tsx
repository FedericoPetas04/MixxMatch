// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - INICIO
// La primera pantalla de la app de escritorio, en vivo: qué salida de audio está sonando (con su
// volumen y el aviso si un programa la usa en modo exclusivo), con qué perfil y preamp, el
// interruptor del EQ, cómo está Equalizer APO, los últimos perfiles aplicados (para cambiar con un
// clic) y los pasos que faltan. Se actualiza sola cuando el cambio viene de la bandeja, del atajo o
// de enchufar otro auricular (useEstadoApp). Qué mostrar lo decide inicio.ts.
// =========================================================================

import React from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, FolderHeart, Headphones, House, ListChecks,
  MonitorSpeaker, PictureInPicture2, ShoppingBag, SlidersHorizontal, Speaker, Volume2, Wand2, Zap
} from 'lucide-react';
import { cn } from '../app/components/ui/utils';
import { Aviso, EsqueletoSeccion, EstadoVacio } from '../app/components/Estados';
import { Interruptor } from '../app/components/Interruptor';
import { type DatosDashboard } from '../app/pages/dashboard/useDashboard';
import { funcionDisponible } from '../plataforma/funciones';
import { puenteEscritorio } from '../plataforma/plataforma';
import { TIPOS_SALIDA, useAccionNativa } from '../plataforma/salidas';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { useConexion } from '../services/conexion';
import { AvisoExclusivo, ControlVolumen } from './ControlesAudio';
import { DESCARGA_APO, chequeosApo, pasosPendientes, textoPreamp, ultimosPerfiles } from './inicio';

const CLASE_TARJETA = 'p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6';
const CLASE_TITULO = 'text-lg font-bold flex items-center gap-2 text-[var(--c-text)] border-b border-[var(--c-border)] pb-4';
const CLASE_FILA = 'p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]';
const CLASE_ETIQUETA = 'block text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider';
const CLASE_INSIGNIA = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border whitespace-nowrap';
const CLASE_BOTON = 'px-5 py-2.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2';
const CLASE_BOTON_SUAVE = 'px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 transition-opacity disabled:opacity-50 inline-flex items-center gap-1.5';

// Encabezado de la pantalla
function Encabezado() {
  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
        <House className="w-7 h-7 text-[var(--c-primary)]" aria-hidden="true" /> Inicio
      </h1>
      <p className="text-[var(--c-text-muted)] text-sm">Lo que está sonando en tu PC ahora, y cómo cambiarlo.</p>
    </div>
  );
}

// Accesos a lo que más se usa
function AccesosRapidos({ d }: { d: DatosDashboard }) {
  const accesos = [
    { texto: 'Ecualizar', detalle: 'Armá o calculá un perfil para tu auricular', icono: SlidersHorizontal, alTocar: () => d.setVistaAjuste('ecualizar'), visible: funcionDisponible('perfiles') },
    { texto: 'Probá antes de comprar', detalle: 'Hacé que tu auricular suene parecido a otro', icono: ShoppingBag, alTocar: () => d.setVistaAjuste('probar'), visible: funcionDisponible('probarAntes') },
    { texto: 'Sinergia', detalle: 'Revisá si tu fuente mueve bien tu auricular', icono: Zap, alTocar: () => d.setActiveTab('synergy'), visible: funcionDisponible('sinergia') },
    { texto: 'Recomendador', detalle: 'Te sugiere una cadena según lo que escuchás', icono: Wand2, alTocar: () => d.setIsWizardOpen(true), visible: funcionDisponible('recomendador') }
  ].filter(a => a.visible);

  return (
    <section className={CLASE_TARJETA} data-testid="inicio-accesos">
      <h2 className={CLASE_TITULO}>
        <Zap className="w-5 h-5 text-[var(--c-secondary)]" aria-hidden="true" /> Accesos rápidos
      </h2>
      <div className="grid grid-cols-1 @xl:grid-cols-2 @5xl:grid-cols-4 gap-3">
        {accesos.map(a => (
          <button key={a.texto} type="button" onClick={a.alTocar} className={cn(CLASE_FILA, 'text-left flex items-start gap-3 hover:border-[var(--c-primary)] transition-colors')}>
            <span className="w-9 h-9 rounded-xl bg-[var(--c-primary-light)] text-[var(--c-primary)] flex items-center justify-center shrink-0">
              <a.icono className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--c-text)]">{a.texto}</span>
              <span className="block text-xs font-medium text-[var(--c-text-muted)]">{a.detalle}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Pantalla de Inicio de la app de escritorio
export function InicioEscritorio({ d }: { d: DatosDashboard }) {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const { conexion } = useConexion();
  const { ocupado, ejecutar } = useAccionNativa();

  // Sin la app nativa (el frontend de escritorio abierto en un navegador) no hay nada en vivo que mostrar
  if (!puente) {
    return (
      <div className="@container space-y-8">
        <Encabezado />
        <EstadoVacio icono={MonitorSpeaker} titulo="Abrí MixxMatch desde la app de escritorio" detalle="El Inicio muestra en vivo la salida de audio y el EQ del sistema, y eso solo lo puede leer la app instalada." />
        <AccesosRapidos d={d} />
      </div>
    );
  }
  if (!estado) return <EsqueletoSeccion />;

  const conMotor = puente.capacidades.motorEq !== null;
  const activo = estado.perfiles.find(p => p.id === estado.perfilActivo) ?? null;
  const apoListo = estado.apo.disponible;
  const salida = estado.salidaActual;
  const recientes = ultimosPerfiles(estado);
  const pasos = conMotor ? pasosPendientes(estado, Boolean(d.usuario), conexion) : [];

  return (
    <div className="@container space-y-8" data-testid="inicio">
      <Encabezado />

      {conexion === 'sin-conexion' && (
        <Aviso testId="inicio-sin-conexion">
          No se pudo conectar con el servidor de MixxMatch. El EQ del sistema y los perfiles guardados en la app siguen funcionando;
          el catálogo, las curvas y tus perfiles de la cuenta se ven como estaban la última vez que se cargaron, y hasta que vuelva la conexión no se pueden guardar cambios.
        </Aviso>
      )}
      {estado.ultimoError && <Aviso tono="error">{estado.ultimoError}</Aviso>}
      {salida && <AvisoExclusivo salida={salida} />}

      {!conMotor ? (
        <EstadoVacio
          icono={MonitorSpeaker}
          titulo="El EQ del sistema todavía no está disponible en este sistema"
          detalle="Por ahora MixxMatch aplica el EQ a todo el audio solo en Windows, con Equalizer APO. El resto de la app funciona igual."
          testId="inicio-sin-motor"
        />
      ) : (
        <>
          <section className={CLASE_TARJETA} data-testid="inicio-ahora">
            <h2 className={CLASE_TITULO}>
              <Volume2 className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Ahora suena
            </h2>

            <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4">
              <div className={cn(CLASE_FILA, 'min-w-0')}>
                <div className="flex items-center justify-between gap-2">
                  <p className={CLASE_ETIQUETA}>Salida de audio</p>
                  {salida?.tipo && (
                    <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')} title="Tipo que informa Windows">
                      {TIPOS_SALIDA[salida.tipo]}
                    </span>
                  )}
                </div>
                <p className="text-base font-extrabold text-[var(--c-text)] mt-1.5 truncate flex items-center gap-2" title={salida?.nombre}>
                  <Headphones className="w-4 h-4 text-[var(--c-secondary)] shrink-0" aria-hidden="true" />
                  <span className="truncate" data-testid="inicio-salida">{salida ? salida.nombre : 'Sin identificar'}</span>
                </p>
                {!salida && (
                  <p className="text-xs font-medium text-[var(--c-text-muted)] mt-1">Todavía no se detectó ninguna salida de audio. Si desenchufaste tu DAC o tus auriculares, volvé a conectarlos.</p>
                )}
                {salida && estado.audio.control && salida.volumen !== null && (
                  <div className="mt-3" data-testid="inicio-volumen">
                    <ControlVolumen salida={salida} />
                  </div>
                )}
              </div>

              <div className={cn(CLASE_FILA, 'min-w-0')}>
                <div className="flex items-center justify-between gap-2">
                  <p className={CLASE_ETIQUETA}>Perfil</p>
                  {activo && (
                    <span
                      data-testid="inicio-encendido"
                      className={cn(CLASE_INSIGNIA, estado.encendido
                        ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent'
                        : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/30')}
                    >
                      {estado.encendido ? 'Encendido' : 'Apagado'}
                    </span>
                  )}
                </div>
                <p className="text-base font-extrabold text-[var(--c-text)] mt-1.5 truncate" title={activo?.nombre} data-testid="inicio-perfil">
                  {activo ? activo.nombre : 'Sin EQ'}
                </p>
                {activo && estado.preampDb !== null && (
                  <p className="text-xs font-medium text-[var(--c-text-muted)] mt-1" data-testid="inicio-preamp" title="Baja el volumen general lo justo para que el EQ no sature">
                    Preamp {textoPreamp(estado.preampDb)}
                  </p>
                )}
              </div>
            </div>

            <div className={cn(CLASE_FILA, 'flex items-center justify-between gap-4')}>
              <div>
                <p className="text-sm font-bold text-[var(--c-text)]">EQ encendido</p>
                <p className="text-xs text-[var(--c-text-muted)] font-medium">
                  {activo
                    ? `Apagado deja solo el preamp, para comparar con y sin EQ al mismo volumen.${estado.atajo && estado.atajoRegistrado ? ` Atajo: ${estado.atajo}.` : ''}`
                    : 'Elegí un perfil de la lista o aplicá uno desde Ecualizar.'}
                </p>
              </div>
              <Interruptor
                etiqueta="EQ encendido"
                activo={Boolean(activo) && estado.encendido}
                deshabilitado={!activo || !apoListo || ocupado}
                onCambiar={valor => ejecutar(() => puente.encenderEq(valor))}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => d.setVistaAjuste('sistema')} className={CLASE_BOTON_SUAVE}>
                <MonitorSpeaker className="w-3.5 h-3.5" aria-hidden="true" /> Más opciones en EQ del sistema
              </button>
              {funcionDisponible('dispositivos') && (
                <button type="button" onClick={() => d.setActiveTab('desktop')} className={cn(CLASE_BOTON_SUAVE, 'bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)]')}>
                  <Speaker className="w-3.5 h-3.5" aria-hidden="true" /> Salidas y formato
                </button>
              )}
              <button
                type="button"
                onClick={() => ejecutar(() => (estado.miniAbierta ? puente.ventana.cerrarMini() : puente.ventana.abrirMini()))}
                className={cn(CLASE_BOTON_SUAVE, 'bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)]')}
              >
                <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" /> {estado.miniAbierta ? 'Cerrar la mini ventana' : 'Mini ventana'}
              </button>
              {activo && (
                <button type="button" disabled={!apoListo || ocupado} onClick={() => ejecutar(() => puente.usarPerfilGuardado(null), 'El sistema quedó sin EQ')} className={cn(CLASE_BOTON_SUAVE, 'bg-[var(--c-bg)] border border-[var(--c-border)] text-[var(--c-text)]')}>
                  Quitar el EQ
                </button>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-8">
            <section className={CLASE_TARJETA} data-testid="inicio-perfiles">
              <h2 className={CLASE_TITULO}>
                <FolderHeart className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Últimos perfiles
              </h2>
              {recientes.length === 0 ? (
                <EstadoVacio variante="interno" icono={FolderHeart} titulo="Todavía no aplicaste ningún EQ" detalle="Los perfiles que aplicás al sistema quedan guardados en la app y aparecen acá para cambiar con un clic.">
                  <button type="button" onClick={() => d.setVistaAjuste('ecualizar')} className={CLASE_BOTON}>Ir a Ecualizar</button>
                </EstadoVacio>
              ) : (
                <ul className="space-y-3">
                  {recientes.map(p => (
                    <li key={p.id} className={cn(CLASE_FILA, 'flex items-center gap-3')}>
                      <p className="min-w-0 flex-1 text-sm font-bold text-[var(--c-text)] truncate" title={p.nombre}>{p.nombre}</p>
                      {p.id === estado.perfilActivo ? (
                        <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent')}>Suena</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => ejecutar(() => puente.usarPerfilGuardado(p.id), `Suena «${p.nombre}» en todo el sistema`)}
                          disabled={!apoListo || ocupado}
                          aria-label={`Usar ${p.nombre}`}
                          className={CLASE_BOTON_SUAVE}
                        >
                          Usar
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {estado.perfiles.length > recientes.length && (
                <p className="text-xs font-medium text-[var(--c-text-muted)]">
                  Hay {estado.perfiles.length - recientes.length} más en EQ del sistema.
                </p>
              )}
            </section>
            <section className={CLASE_TARJETA} data-testid="inicio-apo">
              <h2 className={CLASE_TITULO}>
                <MonitorSpeaker className="w-5 h-5 text-[var(--c-secondary)]" aria-hidden="true" /> Equalizer APO
              </h2>
              <ul className="space-y-3">
                {chequeosApo(estado).map(chequeo => (
                  <li key={chequeo.id} data-chequeo={chequeo.id} data-ok={String(chequeo.ok)} className="flex items-start gap-2.5 text-xs font-semibold leading-relaxed text-[var(--c-text)]">
                    {chequeo.ok === true && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" aria-label="Bien" />}
                    {chequeo.ok === false && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" aria-label="Falta" />}
                    {chequeo.ok === null && <CircleDashed className="w-4 h-4 shrink-0 mt-0.5 text-[var(--c-text-muted)]" aria-label="Pendiente" />}
                    <span>{chequeo.texto}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">
                Equalizer APO es el programa que aplica el EQ a todo el audio de Windows. MixxMatch le escribe el perfil y él lo hace sonar.
              </p>
            </section>
          </div>
        </>
      )}

      {pasos.length > 0 && (
        <section className={CLASE_TARJETA} data-testid="inicio-pasos">
          <h2 className={CLASE_TITULO}>
            <ListChecks className="w-5 h-5 text-[var(--c-secondary)]" aria-hidden="true" /> Pasos pendientes
          </h2>
          <ol className="space-y-3">
            {pasos.map((paso, i) => (
              <li key={paso.id} data-paso={paso.id} className={cn(CLASE_FILA, 'flex items-start gap-3')}>
                <span aria-hidden="true" className="w-7 h-7 rounded-full bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] text-xs font-black flex items-center justify-center shrink-0">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-sm font-bold text-[var(--c-text)]">{paso.titulo}</p>
                    <p className="text-xs font-medium text-[var(--c-text-muted)] leading-relaxed">{paso.detalle}</p>
                  </div>
                  {paso.accion && (paso.accion.destino === 'descargar-apo' ? (
                    <a href={DESCARGA_APO} target="_blank" rel="noreferrer" className={CLASE_BOTON_SUAVE}>
                      {paso.accion.texto} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : paso.accion.destino === 'acceso' ? (
                    <Link to="/auth" className={CLASE_BOTON_SUAVE}>{paso.accion.texto}</Link>
                  ) : (
                    <button type="button" onClick={() => d.setVistaAjuste('ecualizar')} className={CLASE_BOTON_SUAVE}>{paso.accion.texto}</button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <AccesosRapidos d={d} />
    </div>
  );
}
