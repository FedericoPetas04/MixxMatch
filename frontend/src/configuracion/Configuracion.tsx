// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN
// La pantalla de ajustes, en la web (/configuracion) y en la app de escritorio: lista de secciones a
// la izquierda, buscador arriba y la sección elegida a la derecha (queda en la URL, ?seccion=).
// Cada cambio se guarda y se aplica al instante, y cada sección se puede restablecer.
// Los ajustes salen de definicion.ts; acá se agrega lo que no es un ajuste guardado: arrancar con
// Windows, el perfil por defecto, la cuenta, el respaldo, las carpetas de la app y "Acerca de".
// Solo se muestra lo que existe en la plataforma actual.
// =========================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  BarChart2, Download, FolderOpen, Info, Keyboard, Palette, RotateCcw, Search, Settings, Shield, SlidersHorizontal,
  Upload, User, Volume2, Wrench, type LucideIcon
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { confirmar } from '../app/components/Confirmar';
import { EstadoVacio } from '../app/components/Estados';
import { Interruptor } from '../app/components/Interruptor';
import { type Usuario } from '../services/authService';
import { API_URL } from '../services/api';
import { plataformaActual, puenteEscritorio, type InfoSistema } from '../plataforma/plataforma';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { almacen, importarArchivo } from './almacen';
import { Ajuste, CLASE_BOTON, CLASE_BOTON_PRIMARIO, CLASE_SELECT, FilaAjuste } from './controles';
import { SECCIONES, SECCIONES_SIN_AJUSTES, buscarAjustes, enPlataforma, type SeccionAjustes } from './definicion';
import { usePreferencia } from './usePreferencias';

interface Props {
  usuario: Usuario | null;
  // Abre "Mi Cuenta" (contraseña, sesiones, borrar la cuenta)
  onAbrirCuenta?: () => void;
}

const CLASE_TARJETA = 'p-6 @3xl:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-4';
const CLASE_PARRAFO = 'text-xs font-medium text-[var(--c-text-muted)] leading-relaxed';

// Orden e ícono de las secciones en la lista
const ORDEN: { id: string; icono: LucideIcon }[] = [
  { id: 'general', icono: Settings },
  { id: 'apariencia', icono: Palette },
  { id: 'graficos', icono: BarChart2 },
  { id: 'audio', icono: Volume2 },
  { id: 'atajos', icono: Keyboard },
  { id: 'cuenta', icono: User },
  { id: 'privacidad', icono: Shield },
  { id: 'avanzado', icono: Wrench },
  { id: 'acerca', icono: Info }
];

const PLATAFORMA = plataformaActual();
// Ajustes de una sección que existen en esta plataforma
const ajustesDe = (seccion: SeccionAjustes) => Object.entries(seccion.ajustes).filter(([, d]) => enPlataforma(d, PLATAFORMA));
// Secciones que se muestran: las que tienen ajustes en esta plataforma, más Privacidad y las de contenido propio
const VISIBLES = ORDEN
  .map(({ id, icono }) => {
    const conAjustes = SECCIONES.find(s => s.id === id);
    const propia = SECCIONES_SIN_AJUSTES.find(s => s.id === id);
    if (conAjustes && (ajustesDe(conAjustes).length > 0 || id === 'privacidad' || id === 'atajos')) return { id, icono, nombre: conAjustes.nombre, descripcion: conAjustes.descripcion, conAjustes };
    return propia ? { id, icono, nombre: propia.nombre, descripcion: propia.descripcion, conAjustes: null } : null;
  })
  .filter((s): s is NonNullable<typeof s> => s !== null);

// Muestra el motivo si una acción falla
const avisarError = (error: unknown) => toast.error(error instanceof Error ? error.message : 'No se pudo completar la acción');

// Pregunta y, si acepta, vuelve una sección (o todo) a los valores iniciales
async function restablecer(seccion?: { id: string; nombre: string }) {
  const acepto = await confirmar({
    titulo: seccion ? `¿Restablecer «${seccion.nombre}»?` : '¿Restablecer todos los ajustes?',
    detalle: seccion ? 'Los ajustes de esta sección vuelven a sus valores iniciales.' : 'Todos los ajustes vuelven a sus valores iniciales. Tus perfiles y tu cuenta no se tocan.',
    confirmar: 'Restablecer',
    peligro: true
  });
  if (!acepto) return;
  await almacen.restablecer(seccion?.id).then(() => toast.success(seccion ? `«${seccion.nombre}» volvió a los valores iniciales` : 'Todos los ajustes volvieron a los valores iniciales'), avisarError);
}

// General: arrancar con Windows (lo guarda Windows, no los ajustes de la app)
function ArrancarConWindows() {
  const estado = useEstadoApp();
  const puente = puenteEscritorio();
  if (!puente || !estado?.arranqueDisponible) return null;
  return (
    <FilaAjuste nombre="Arrancar con Windows" ayuda="MixxMatch se abre sola al iniciar sesión, con el último EQ." testId="ajuste-arranque">
      <Interruptor etiqueta="Arrancar con Windows" activo={estado.arrancarConSistema} onCambiar={valor => { puente.configurarApp({ arrancarConSistema: valor }).catch(avisarError); }} />
    </FilaAjuste>
  );
}

// General: volver a ver los primeros pasos de la app de escritorio
function VolverAPrimerosPasos() {
  const puente = puenteEscritorio();
  const navigate = useNavigate();
  if (!puente) return null;
  return (
    <FilaAjuste nombre="Primeros pasos" ayuda="Los tres pasos de la primera vez: Equalizer APO, tu auricular y su perfil." testId="primeros-pasos">
      <button
        type="button"
        onClick={() => { puente.sistema.primerArranque(false).catch(() => {}); navigate('/bienvenida'); }}
        className={CLASE_BOTON}
      >
        Volver a verlos
      </button>
    </FilaAjuste>
  );
}

// Atajos: los de adentro de la app (fijos; los globales de la app de escritorio van arriba)
function AtajosLocales() {
  const atajos: [string, string][] = [
    ['Ctrl+K', 'Buscar una sección, un ajuste, un equipo o una acción'],
    ['Ctrl+,', 'Abrir Configuración'],
    ...(PLATAFORMA === 'escritorio'
      ? [['Ctrl+B', 'Plegar o desplegar la barra lateral'], ['Ctrl+1 … Ctrl+9', 'Ir a cada sección de la barra lateral']] as [string, string][]
      : [])
  ];
  return (
    <div className="space-y-2" data-testid="atajos-locales">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--c-text-muted)] pt-2">Dentro de la app</p>
      <ul className="space-y-2">
        {atajos.map(([tecla, que]) => (
          <li key={tecla} className="flex items-center justify-between gap-4 text-sm font-semibold text-[var(--c-text)]">
            <span>{que}</span>
            <kbd className="shrink-0 px-2 py-1 rounded-lg border border-[var(--c-border)] bg-[var(--c-bg)] font-mono text-xs">{tecla}</kbd>
          </li>
        ))}
      </ul>
      <p className={CLASE_PARRAFO}>En macOS, Cmd en lugar de Ctrl.</p>
    </div>
  );
}

// Audio y EQ: el perfil por defecto se elige entre los perfiles guardados en la app
function PerfilPorDefecto() {
  const estado = useEstadoApp();
  const [regla] = usePreferencia<string>('audio.salidaSinPerfil');
  const [perfil, cambiar] = usePreferencia<string | null>('audio.perfilPorDefecto');
  if (!puenteEscritorio() || !estado) return null;
  const existe = perfil !== null && estado.perfiles.some(p => p.id === perfil);
  return (
    <FilaAjuste
      nombre="Perfil por defecto"
      idControl="perfil-por-defecto"
      testId="ajuste-audio.perfilPorDefecto"
      ayuda={regla === 'porDefecto'
        ? 'El perfil guardado en la app que suena en las salidas sin perfil.'
        : 'Se usa cuando «En una salida sin perfil» está en «El perfil por defecto».'}
    >
      <select
        id="perfil-por-defecto"
        value={existe ? perfil : ''}
        disabled={regla !== 'porDefecto' || estado.perfiles.length === 0}
        onChange={e => { cambiar(e.target.value || null).catch(avisarError); }}
        className={CLASE_SELECT}
      >
        <option value="">{estado.perfiles.length === 0 ? 'Todavía no hay perfiles guardados' : 'Ninguno'}</option>
        {estado.perfiles.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      </select>
    </FilaAjuste>
  );
}

// Cuenta y respaldo: la sesión, la copia de los ajustes y restablecer todo
function Cuenta({ usuario, onAbrirCuenta }: Props) {
  const puente = puenteEscritorio();
  const entrada = useRef<HTMLInputElement>(null);

  const exportar = async () => {
    if (puente) {
      if (await puente.preferencias.exportar()) toast.success('Ajustes exportados');
      return;
    }
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(new Blob([JSON.stringify(almacen.respaldo(), null, 2)], { type: 'application/json' }));
    enlace.download = 'mixxmatch-ajustes.json';
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  };
  const importar = async () => {
    if (!puente) { entrada.current?.click(); return; }
    if (await puente.preferencias.importar()) toast.success('Ajustes importados');
  };

  return (
    <>
      <FilaAjuste
        nombre={usuario ? usuario.username : 'Sin cuenta'}
        ayuda={usuario ? usuario.email : 'Con una cuenta guardás tu inventario, tus setups y tus perfiles propios.'}
        testId="cuenta-sesion"
      >
        {usuario
          ? onAbrirCuenta && <button type="button" onClick={onAbrirCuenta} className={CLASE_BOTON}><User className="w-3.5 h-3.5" aria-hidden="true" /> Abrir Mi Cuenta</button>
          : <Link to="/auth" className={CLASE_BOTON_PRIMARIO}>Iniciar sesión</Link>}
      </FilaAjuste>
      <FilaAjuste
        nombre="Respaldo de los ajustes"
        ayuda="Guardá todos los ajustes de esta pantalla en un archivo, o traelos de uno. Al importar, lo que el archivo no trae queda como está."
        testId="respaldo"
      >
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { exportar().catch(avisarError); }} className={CLASE_BOTON}><Download className="w-3.5 h-3.5" aria-hidden="true" /> Exportar</button>
          <button type="button" onClick={() => { importar().catch(avisarError); }} className={CLASE_BOTON}><Upload className="w-3.5 h-3.5" aria-hidden="true" /> Importar</button>
          {!puente && <input
            ref={entrada}
            type="file"
            accept="application/json,.json"
            aria-label="Archivo de ajustes"
            className="sr-only"
            onChange={e => {
              const archivo = e.target.files?.[0];
              e.target.value = '';
              if (archivo) importarArchivo(archivo).then(() => toast.success('Ajustes importados'), avisarError);
            }}
          />}
        </div>
      </FilaAjuste>
      <FilaAjuste nombre="Restablecer todos los ajustes" ayuda="Vuelve todo a los valores iniciales. Tus perfiles y tu cuenta no se tocan." testId="restablecer-todo">
        <button type="button" onClick={() => { restablecer(); }} className={cn(CLASE_BOTON, 'text-rose-600 hover:border-rose-400')}><RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Restablecer todo</button>
      </FilaAjuste>
    </>
  );
}

// Privacidad: qué se guarda y dónde
function Privacidad() {
  const puente = puenteEscritorio();
  return (
    <>
      <div className={cn(CLASE_PARRAFO, 'space-y-2')} data-testid="privacidad-texto">
        <p><strong className="text-[var(--c-text)]">MixxMatch no envía datos de uso ni estadísticas a nadie.</strong> No hay telemetría que apagar.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>En tu cuenta (el servidor de MixxMatch): tu usuario, tu inventario, tus setups y tus perfiles propios.</li>
          <li>{puente
            ? 'En esta PC: los ajustes de esta pantalla, los perfiles que aplicaste al sistema, dónde estaba la ventana y el registro de errores.'
            : 'En este navegador: los ajustes de esta pantalla y tu sesión.'}</li>
        </ul>
      </div>
      {puente && (
        <FilaAjuste nombre="Carpeta de registros" ayuda="Los archivos donde quedan anotados los errores de la app.">
          <button type="button" onClick={() => { puente.sistema.abrirCarpeta('registros').catch(avisarError); }} className={CLASE_BOTON}><FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> Abrir la carpeta</button>
        </FilaAjuste>
      )}
    </>
  );
}

// Datos de la app de escritorio (null en la web y mientras carga)
function useInfoSistema(): InfoSistema | null {
  const [info, setInfo] = useState<InfoSistema | null>(null);
  useEffect(() => {
    let vigente = true;
    puenteEscritorio()?.sistema.info().then(i => { if (vigente) setInfo(i); }).catch(() => {});
    return () => { vigente = false; };
  }, []);
  return info;
}

// Avanzado: reiniciar para aplicar el servidor y la carpeta de datos
function Avanzado() {
  const puente = puenteEscritorio();
  const info = useInfoSistema();
  const [elegido] = usePreferencia<string | null>('avanzado.apiUrl');
  if (!puente) return null;
  const pendiente = (elegido ?? null) !== (puente.apiUrl ?? null);
  return (
    <>
      {pendiente && (
        <FilaAjuste nombre="Reiniciá para usar el servidor nuevo" ayuda={`Ahora la app está conectada a ${API_URL}.`} testId="reinicio-pendiente">
          <button type="button" onClick={() => { puente.sistema.reiniciar().catch(avisarError); }} className={CLASE_BOTON_PRIMARIO}><RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Reiniciar MixxMatch</button>
        </FilaAjuste>
      )}
      <FilaAjuste nombre="Carpeta de datos" ayuda={<span className="font-mono break-all select-text">{info?.carpetaDatos ?? '…'}</span>} testId="carpeta-datos">
        <button type="button" onClick={() => { puente.sistema.abrirCarpeta('datos').catch(avisarError); }} className={CLASE_BOTON}><FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> Abrir la carpeta</button>
      </FilaAjuste>
    </>
  );
}

// Acerca de: versión y de dónde salen los datos
function Acerca() {
  const info = useInfoSistema();
  const puente = puenteEscritorio();
  return (
    <>
      <FilaAjuste
        nombre={puente ? `MixxMatch ${puente.version}` : 'MixxMatch'}
        ayuda={puente ? (info ? `App de escritorio · Electron ${info.electron} · Chromium ${info.chromium}` : 'App de escritorio') : 'Versión web'}
        testId="acerca-version"
      >
        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border border-[var(--c-border)] text-[var(--c-text-muted)]">{puente ? 'Escritorio' : 'Web'}</span>
      </FilaAjuste>
      <FilaAjuste nombre="Fuentes de los datos" ayuda="Las mediciones, las curvas objetivo y las fichas del catálogo vienen de proyectos abiertos, cada uno con su licencia.">
        <Link to="/dashboard?tab=sources" className={CLASE_BOTON}>Ver las fuentes</Link>
      </FilaAjuste>
    </>
  );
}

// Lo que cada sección agrega además de sus ajustes guardados
function Extras({ id, lugar, ...props }: Props & { id: string; lugar: 'antes' | 'despues' }) {
  if (lugar === 'antes') {
    if (id === 'general') return <ArrancarConWindows />;
    if (id === 'atajos' && PLATAFORMA === 'escritorio') {
      return <p className={cn(CLASE_PARRAFO, 'font-bold')}>Globales: funcionan desde cualquier programa, aunque MixxMatch esté en la bandeja.</p>;
    }
    return null;
  }
  switch (id) {
    case 'general': return <VolverAPrimerosPasos />;
    case 'audio': return <PerfilPorDefecto />;
    case 'atajos': return <AtajosLocales />;
    case 'cuenta': return <Cuenta {...props} />;
    case 'privacidad': return <Privacidad />;
    case 'avanzado': return <Avanzado />;
    case 'acerca': return <Acerca />;
    default: return null;
  }
}

// Pantalla de Configuración
export function Configuracion(props: Props) {
  const [params, setParams] = useSearchParams();
  const [busqueda, setBusqueda] = useState('');
  const estado = useEstadoApp();
  const pedida = params.get('seccion');
  const activa = VISIBLES.find(s => s.id === pedida) ?? VISIBLES[0];
  const buscando = busqueda.trim() !== '';
  const encontrados = buscando ? buscarAjustes(busqueda, PLATAFORMA).filter(a => a.definicion.tipo !== 'texto') : [];
  const atajosFallidos = estado?.atajosFallidos ?? [];

  const elegir = (id: string) => {
    setBusqueda('');
    setParams({ seccion: id }, { replace: true });
  };

  return (
    <div className="@container space-y-6" data-testid="configuracion">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
            <SlidersHorizontal className="w-7 h-7 text-[var(--c-primary)]" aria-hidden="true" /> Configuración
          </h1>
          <p className="text-[var(--c-text-muted)] text-sm">Cada cambio se guarda y se aplica al instante.</p>
        </div>
        <div className="relative w-full @2xl:w-72">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar un ajuste"
            aria-label="Buscar un ajuste"
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[var(--c-card-bg)] border border-[var(--c-border)] text-sm font-semibold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 @3xl:grid-cols-[13rem_minmax(0,1fr)] gap-6 items-start">
        <nav aria-label="Secciones de Configuración" className="flex @3xl:flex-col gap-1 overflow-x-auto hide-scrollbar @3xl:sticky @3xl:top-0 select-none">
          {VISIBLES.map(s => {
            const esActiva = !buscando && s.id === activa.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => elegir(s.id)}
                aria-current={esActiva ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)]',
                  esActiva ? 'bg-[var(--c-primary)] text-white shadow-md' : 'text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)] hover:text-[var(--c-text)]'
                )}
              >
                <s.icono className="w-4 h-4 shrink-0" aria-hidden="true" /> {s.nombre}
              </button>
            );
          })}
        </nav>

        {buscando ? (
          encontrados.length === 0 ? (
            <EstadoVacio icono={Search} titulo="No hay ajustes con ese nombre" detalle="Probá con otra palabra, o recorré las secciones de la izquierda." testId="sin-resultados" />
          ) : (
            <section className={CLASE_TARJETA} aria-label="Resultados de la búsqueda" data-testid="resultados">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--c-text-muted)]" role="status">
                {encontrados.length === 1 ? '1 ajuste encontrado' : `${encontrados.length} ajustes encontrados`}
              </p>
              {encontrados.map(a => (
                <div key={a.ruta} className="space-y-1.5">
                  <button type="button" onClick={() => elegir(a.seccion.id)} className="text-[10px] font-black uppercase tracking-widest text-[var(--c-primary)] hover:underline">{a.seccion.nombre}</button>
                  <Ajuste ruta={a.ruta} definicion={a.definicion} atajosFallidos={atajosFallidos} />
                </div>
              ))}
            </section>
          )
        ) : (
          <section className={CLASE_TARJETA} aria-labelledby="titulo-seccion" data-testid={`seccion-${activa.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--c-border)] pb-4">
              <div>
                <h2 id="titulo-seccion" className="text-lg font-bold text-[var(--c-text)] flex items-center gap-2">
                  <activa.icono className="w-5 h-5 text-[var(--c-primary)]" aria-hidden="true" /> {activa.nombre}
                </h2>
                <p className={CLASE_PARRAFO}>{activa.descripcion}</p>
              </div>
              {activa.conAjustes && ajustesDe(activa.conAjustes).length > 0 && (
                <button type="button" onClick={() => { restablecer(activa); }} className={CLASE_BOTON}>
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Restablecer esta sección
                </button>
              )}
            </div>
            <Extras id={activa.id} lugar="antes" {...props} />
            {activa.conAjustes && ajustesDe(activa.conAjustes).map(([clave, definicion]) => (
              <Ajuste key={clave} ruta={`${activa.id}.${clave}`} definicion={definicion} atajosFallidos={atajosFallidos} />
            ))}
            <Extras id={activa.id} lugar="despues" {...props} />
          </section>
        )}
      </div>
    </div>
  );
}
