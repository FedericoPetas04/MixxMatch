// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - PRIMEROS PASOS (/bienvenida)
// La primera vez que se abre la app (sin perfiles guardados), tres pasos para dejar un EQ sonando:
//  1. Equalizer APO: si está instalado y en la salida actual; si no, cómo instalarlo.
//  2. Tu auricular: se busca en el catálogo.
//  3. Tu perfil: el oficial del auricular o, si no tiene, un AutoEQ hacia la curva de su forma.
//     Se aplica a todo el sistema y queda guardado en la app.
// El auricular elegido queda en la cadena de este equipo (services/cadenaLocal.ts).
// Se puede omitir en cualquier momento y volver a ver desde Configuración › General. Qué proponer
// lo decide primerArranque.ts.
// =========================================================================

import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, Check, ExternalLink, Headphones, Loader2, MonitorSpeaker, RefreshCw, Search, Sparkles } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { Aviso, Esqueleto, EstadoVacio } from '../app/components/Estados';
import { puenteEscritorio, type EstadoAppEscritorio } from '../plataforma/plataforma';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { catalogService, type CatalogItem } from '../services/catalogService';
import { peqService, type PEQBand } from '../services/peqService';
import { guardarCadenaLocal } from '../services/cadenaLocal';
import { calcularAutoEq } from '../app/pages/dashboard/autoeq';
import { enGrilla, targetPorDefecto, useCurvaTarget, useMediciones, useTargets } from '../app/pages/dashboard/curvas';
import { textoExportacion } from '../app/pages/dashboard/peq';
import { chequeosApo, DESCARGA_APO } from './inicio';
import { apoListo, buscarAuriculares, nombreDelPerfil, perfilOficialPreferido, propuestaPara } from './primerArranque';

const DynamicPEQGraph = lazy(() => import('../app/pages/dashboard/PeqComponents').then(m => ({ default: m.DynamicPEQGraph })));

const CLASE_TARJETA = 'p-6 @3xl:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6';
const CLASE_BOTON = 'px-5 py-2.5 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity disabled:opacity-50 inline-flex items-center justify-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)]';
const CLASE_BOTON_SUAVE = 'px-4 py-2.5 rounded-xl text-xs font-extrabold border border-[var(--c-border)] bg-[var(--c-bg)] text-[var(--c-text)] hover:border-[var(--c-primary)] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]';
const CLASE_INSIGNIA = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border whitespace-nowrap';

const PASOS = ['Equalizer APO', 'Tu auricular', 'Tu perfil'];

// Paso 1: Equalizer APO
function PasoApo({ estado, onSeguir }: { estado: EstadoAppEscritorio; onSeguir: () => void }) {
  const puente = puenteEscritorio()!;
  const [comprobando, setComprobando] = useState(false);
  const listo = apoListo(estado);

  // Pide el estado de nuevo (por ejemplo, después de elegir la salida en el Configurator)
  const comprobar = async () => {
    setComprobando(true);
    try {
      const nuevo = await puente.estadoApp();
      toast[apoListo(nuevo) ? 'success' : 'info'](apoListo(nuevo) ? 'Equalizer APO está listo' : 'Todavía no está listo. Si recién lo instalaste, reiniciá la PC.');
    } finally {
      setComprobando(false);
    }
  };

  return (
    <section className={CLASE_TARJETA} data-testid="paso-apo">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-[var(--c-text)] flex items-center gap-2">
          <MonitorSpeaker className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Equalizer APO
        </h2>
        <p className="text-sm font-medium text-[var(--c-text-muted)]">
          Es el programa gratuito que aplica el EQ a todo el audio de Windows. MixxMatch le escribe el perfil y él lo hace sonar.
        </p>
      </div>
      <ul className="space-y-3">
        {chequeosApo(estado).map(c => (
          <li key={c.id} data-chequeo={c.id} data-ok={String(c.ok)} className="flex items-start gap-2.5 text-sm font-semibold text-[var(--c-text)]">
            <span aria-hidden="true" className={cn('w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-black',
              c.ok === true ? 'bg-emerald-500 text-white' : c.ok === false ? 'bg-amber-500 text-white' : 'bg-[var(--c-card-bg-hover)] text-[var(--c-text-muted)]')}
            >
              {c.ok === true ? <Check className="w-3 h-3" /> : c.ok === false ? '!' : '?'}
            </span>
            {c.texto}
          </li>
        ))}
      </ul>

      {!estado.apo.disponible && (
        <ol className="list-decimal pl-5 space-y-1.5 text-sm font-medium text-[var(--c-text-muted)]" data-testid="pasos-instalar-apo">
          <li>Bajalo de su página oficial y ejecutá el instalador.</li>
          <li>En la ventana que se abre al final (Device Selector o Configurator), tildá tu auricular, tu DAC o tus parlantes.</li>
          <li>Reiniciá la PC y volvé a abrir MixxMatch.</li>
        </ol>
      )}

      <div className="flex flex-wrap gap-3">
        {!estado.apo.disponible && (
          <a href={DESCARGA_APO} target="_blank" rel="noreferrer" className={CLASE_BOTON}>
            Ir a la descarga <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
        {estado.apo.disponible && estado.salidaActual?.apo === false && (
          <button type="button" onClick={() => { puente.sistema.abrirConfigurador().catch(e => toast.error(e.message)); }} className={CLASE_BOTON}>
            Elegir las salidas en Equalizer APO
          </button>
        )}
        {!listo && (
          <button type="button" onClick={comprobar} disabled={comprobando} className={CLASE_BOTON_SUAVE}>
            {comprobando ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />} Volver a comprobar
          </button>
        )}
        <button type="button" onClick={onSeguir} className={listo ? CLASE_BOTON : CLASE_BOTON_SUAVE}>
          {listo ? 'Seguir' : 'Seguir sin Equalizer APO'} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      {!listo && (
        <p className="text-xs font-medium text-[var(--c-text-muted)]">
          Sin Equalizer APO podés elegir tu auricular y su perfil igual: queda guardado y suena en cuanto lo instales.
        </p>
      )}
    </section>
  );
}

// Paso 2: elegir el auricular
function PasoAuricular({ elegido, onElegir, onVolver }: { elegido: CatalogItem | null; onElegir: (h: CatalogItem) => void; onVolver: () => void }) {
  const [catalogo, setCatalogo] = useState<CatalogItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState(elegido?.name ?? '');
  const resultados = useMemo(() => buscarAuriculares(catalogo ?? [], texto), [catalogo, texto]);

  useEffect(() => {
    let vigente = true;
    catalogService.getAllCatalog()
      .then(c => { if (vigente) setCatalogo(c); })
      .catch(e => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo cargar el catálogo.'); });
    return () => { vigente = false; };
  }, []);

  return (
    <section className={CLASE_TARJETA} data-testid="paso-auricular">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-[var(--c-text)] flex items-center gap-2">
          <Headphones className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> ¿Qué auricular usás?
        </h2>
        <p className="text-sm font-medium text-[var(--c-text-muted)]">Escribí la marca o el modelo. Con los que tienen perfil oficial o medición te proponemos un EQ.</p>
      </div>

      {error ? (
        <Aviso>{error} Podés omitir este paso y elegir tu perfil más tarde desde Ecualizar.</Aviso>
      ) : (
        <>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={texto}
              onChange={e => setTexto(e.target.value)}
              placeholder="Por ejemplo: Sennheiser HD 600"
              aria-label="Buscar tu auricular"
              disabled={!catalogo}
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-semibold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] disabled:opacity-50"
            />
          </div>
          {!catalogo ? (
            <div className="space-y-2"><Esqueleto className="h-12" /><Esqueleto className="h-12" /></div>
          ) : texto.trim() === '' ? null : resultados.length === 0 ? (
            <p className="text-sm font-medium text-[var(--c-text-muted)] text-center py-4">No encontramos ese auricular en el catálogo. Probá con otra forma de escribirlo.</p>
          ) : (
            <ul className="space-y-2" aria-label="Auriculares encontrados">
              {resultados.map(h => {
                const propuesta = propuestaPara(h);
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => onElegir(h)}
                      aria-pressed={elegido?.id === h.id}
                      className={cn(
                        'w-full p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]',
                        elegido?.id === h.id ? 'border-[var(--c-primary)] bg-[var(--c-primary-light)]' : 'border-[var(--c-border)] bg-[var(--c-bg)] hover:border-[var(--c-primary)]'
                      )}
                    >
                      <span className="flex-1 min-w-0 text-sm font-bold text-[var(--c-text)] truncate">{h.name}</span>
                      {propuesta === 'oficial' && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent')}>Perfil oficial</span>}
                      {propuesta === 'autoeq' && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}>Medición</span>}
                      {propuesta === 'ninguna' && <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}>Sin datos de EQ</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onVolver} className={CLASE_BOTON_SUAVE}><ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Volver</button>
      </div>
    </section>
  );
}

// Bandas propuestas para el auricular: el perfil oficial o un AutoEQ hacia la curva de su forma
function usePropuesta(auricular: CatalogItem) {
  const tipo = propuestaPara(auricular);
  const [oficial, setOficial] = useState<{ bandas: PEQBand[]; autor: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { mediciones, cargando } = useMediciones(tipo === 'autoeq' ? auricular.id : '');
  const targets = useTargets();
  const target = tipo === 'autoeq' ? targetPorDefecto(targets, auricular) : undefined;
  const curvaTarget = useCurvaTarget(target?.id ?? '');

  useEffect(() => {
    if (tipo !== 'oficial') return;
    let vigente = true;
    peqService.getOfficialProfiles(auricular.id)
      .then(lista => {
        const elegido = perfilOficialPreferido(lista);
        if (!elegido) throw new Error('Este auricular no tiene perfiles oficiales.');
        return peqService.getOfficialProfile(auricular.id, elegido.id);
      })
      .then(p => { if (vigente) setOficial({ bandas: p.peq_parameters ?? [], autor: p.author ?? null }); })
      .catch(e => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo cargar el perfil oficial.'); });
    return () => { vigente = false; };
  }, [auricular.id, tipo]);

  const autoeq = useMemo(() => {
    if (tipo !== 'autoeq' || !curvaTarget || mediciones.length === 0) return null;
    return calcularAutoEq(enGrilla(mediciones[0].data), curvaTarget);
  }, [tipo, curvaTarget, mediciones]);

  if (tipo === 'ninguna') return { estado: 'ninguna' as const };
  if (error) return { estado: 'error' as const, error };
  if (tipo === 'oficial') {
    return oficial ? { estado: 'lista' as const, bandas: oficial.bandas, nombre: nombreDelPerfil(auricular, { autor: oficial.autor }), origen: `Perfil oficial${oficial.autor ? ` de ${oficial.autor}` : ''}` } : { estado: 'cargando' as const };
  }
  if (!cargando && mediciones.length === 0 && targets.length > 0) return { estado: 'error' as const, error: 'No se pudo cargar la medición del auricular.' };
  return autoeq && target
    ? { estado: 'lista' as const, bandas: autoeq, nombre: nombreDelPerfil(auricular, { target: target.name }), origen: `AutoEQ con la medición de ${mediciones[0].reviewer}, hacia ${target.name}` }
    : { estado: 'cargando' as const };
}

// Paso 3: el perfil propuesto, para aplicar
function PasoPerfil({ auricular, estado, onListo, onVolver }: { auricular: CatalogItem; estado: EstadoAppEscritorio; onListo: () => void; onVolver: () => void }) {
  const puente = puenteEscritorio()!;
  const propuesta = usePropuesta(auricular);
  const [aplicando, setAplicando] = useState(false);
  const conApo = estado.apo.disponible;

  const aplicar = async () => {
    if (propuesta.estado !== 'lista') return;
    setAplicando(true);
    try {
      await puente.aplicarEqSistema(textoExportacion(propuesta.bandas, 'apo'), propuesta.nombre);
      toast.success(`Suena «${propuesta.nombre}» en todo el sistema`);
      onListo();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo aplicar el EQ');
    } finally {
      setAplicando(false);
    }
  };

  return (
    <section className={CLASE_TARJETA} data-testid="paso-perfil">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-[var(--c-text)] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> Tu perfil para {auricular.name}
        </h2>
        <p className="text-sm font-medium text-[var(--c-text-muted)]">Un punto de partida neutro. Después lo podés ajustar a tu gusto en Ecualizar.</p>
      </div>

      {propuesta.estado === 'cargando' && <Esqueleto className="h-48 rounded-[2rem]" />}
      {propuesta.estado === 'error' && <Aviso>{propuesta.error}</Aviso>}
      {propuesta.estado === 'ninguna' && (
        <EstadoVacio variante="interno" icono={Headphones} titulo="Todavía no hay datos de EQ para este auricular" detalle="No tiene perfil oficial ni medición en el catálogo. Podés armar un perfil a mano en Ecualizar." />
      )}
      {propuesta.estado === 'lista' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-extrabold text-[var(--c-text)]" data-testid="perfil-propuesto">{propuesta.nombre}</p>
            <span className={cn(CLASE_INSIGNIA, 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]')}>{propuesta.bandas.length} bandas</span>
          </div>
          <p className="text-xs font-medium text-[var(--c-text-muted)]">{propuesta.origen}</p>
          <Suspense fallback={<Esqueleto className="h-48 rounded-[2rem]" />}>
            <DynamicPEQGraph peqSettings={propuesta.bandas} isBypass={false} />
          </Suspense>
        </div>
      )}

      {!conApo && propuesta.estado === 'lista' && (
        <Aviso>Falta Equalizer APO: el perfil no se puede aplicar todavía. Cuando lo instales, buscalo en Ecualizar y tocá «Aplicar al sistema».</Aviso>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onVolver} className={CLASE_BOTON_SUAVE}><ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Elegir otro auricular</button>
        <button type="button" onClick={aplicar} disabled={propuesta.estado !== 'lista' || !conApo || aplicando} className={CLASE_BOTON}>
          {aplicando ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Check className="w-3.5 h-3.5" aria-hidden="true" />} Aplicar al sistema
        </button>
      </div>
    </section>
  );
}

// Pantalla de primeros pasos
export function PrimerArranque() {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  const navigate = useNavigate();
  const [paso, setPaso] = useState(0);
  const [auricular, setAuricular] = useState<CatalogItem | null>(null);

  // Termina (aplicó un perfil u omitió): no se vuelve a ofrecer y lleva a la app
  const terminar = async (destino: string) => {
    await puente?.sistema.primerArranque(true).catch(() => {});
    navigate(destino, { replace: true });
  };

  if (!puente) {
    return <div className="p-8"><EstadoVacio icono={MonitorSpeaker} titulo="Los primeros pasos son de la app de escritorio" /></div>;
  }

  return (
    <div className="min-h-screen bg-[var(--c-bg)] p-6 xl:p-10" data-testid="primer-arranque">
      <Toaster position="bottom-right" richColors />
      <div className="@container max-w-3xl mx-auto space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1">Bienvenido a MixxMatch</h1>
            <p className="text-[var(--c-text-muted)] text-sm">En tres pasos dejás un EQ sonando en todo tu sistema.</p>
          </div>
          <button type="button" onClick={() => { terminar('/dashboard'); }} className={CLASE_BOTON_SUAVE}>Omitir por ahora</button>
        </div>

        <ol className="flex flex-wrap gap-2" aria-label="Pasos">
          {PASOS.map((nombre, i) => (
            <li
              key={nombre}
              aria-current={i === paso ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border',
                i === paso ? 'bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] border-[var(--c-primary-solid)] shadow-md'
                  : i < paso ? 'bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-transparent'
                  : 'bg-[var(--c-card-bg)] text-[var(--c-text-muted)] border-[var(--c-border)]'
              )}
            >
              <span aria-hidden="true">{i < paso ? <Check className="w-3.5 h-3.5" /> : i + 1}</span> {nombre}
            </li>
          ))}
        </ol>

        {!estado ? (
          <Esqueleto className="h-64 rounded-[2.5rem]" />
        ) : paso === 0 ? (
          <PasoApo estado={estado} onSeguir={() => setPaso(1)} />
        ) : paso === 1 || !auricular ? (
          <PasoAuricular elegido={auricular} onElegir={h => { setAuricular(h); guardarCadenaLocal({ hpId: h.id }); setPaso(2); }} onVolver={() => setPaso(0)} />
        ) : (
          <PasoPerfil auricular={auricular} estado={estado} onListo={() => { terminar('/dashboard?tab=inicio'); }} onVolver={() => setPaso(1)} />
        )}
      </div>
    </div>
  );
}
