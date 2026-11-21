// =========================================================================
// MIXXMATCH FRONTEND - ABRIR ENLACES Y ARCHIVOS DE EQ
// Va montado con los modales del dashboard (web y app de escritorio):
//  - Arrastrar un archivo .mixxeq o .txt a la ventana lo abre en la vista previa (VistaPreviaEq).
//    La paleta de comandos también puede pedir elegir un archivo (evento EVENTO_ABRIR_ARCHIVO).
//  - En la app de escritorio, recoge lo que llegó por el sistema: un enlace mixxmatch:// lleva a la
//    sección, a la ficha del auricular o al perfil de la cuenta, y un archivo abierto con la app va
//    a la vista previa. Nada se aplica sin que el usuario lo confirme.
// =========================================================================

import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileInput } from 'lucide-react';
import { toast } from 'sonner';
import { puenteEscritorio, type PedidoApertura } from '../../../plataforma/plataforma';
import { type DatosDashboard } from './useDashboard';
import { rutaDeSeccion } from './secciones';
import { EXTENSIONES_EQ, MAXIMO_BYTES_EQ, extensionDe, leerArchivoDeEq, type PerfilDeArchivo } from './mixxeq';

const VistaPreviaEq = lazy(() => import('./VistaPreviaEq').then(m => ({ default: m.VistaPreviaEq })));

// Evento con el que la paleta de comandos pide elegir un archivo de EQ
const EVENTO_ABRIR_ARCHIVO = 'mixxmatch:abrir-archivo-eq';

// ¿Lo que se arrastra trae archivos? (arrastrar texto o elementos de la página no cuenta)
const traeArchivos = (evento: DragEvent) => Boolean(evento.dataTransfer && Array.from(evento.dataTransfer.types).includes('Files'));

// Perfil en vista previa y de dónde salió
interface Vista {
  perfil: PerfilDeArchivo;
  origen: string;
}

// Escucha arrastres, pedidos de la paleta y (en la app) enlaces y archivos del sistema
export function AperturaEq({ d }: { d: DatosDashboard }) {
  const [vista, setVista] = useState<Vista | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const elegir = useRef<HTMLInputElement>(null);
  const { navigate } = d;

  // Lee un archivo de EQ y lo deja en la vista previa (o explica por qué no se puede)
  const abrirTexto = useCallback((nombreArchivo: string, texto: string) => {
    try {
      setVista({ perfil: leerArchivoDeEq(nombreArchivo, texto), origen: `Archivo «${nombreArchivo}»` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo abrir el archivo');
    }
  }, []);

  const abrirArchivo = useCallback(async (archivo: File) => {
    if (!EXTENSIONES_EQ.includes(extensionDe(archivo.name))) {
      toast.error('MixxMatch abre perfiles .mixxeq y textos de EQ .txt.');
      return;
    }
    if (archivo.size > MAXIMO_BYTES_EQ) {
      toast.error(`«${archivo.name}» es demasiado grande para ser un EQ.`);
      return;
    }
    abrirTexto(archivo.name, await archivo.text());
  }, [abrirTexto]);

  // Arrastrar un archivo a la ventana
  useEffect(() => {
    const alPasar = (e: DragEvent) => {
      if (!traeArchivos(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setArrastrando(true);
    };
    const alSalir = (e: DragEvent) => { if (!e.relatedTarget) setArrastrando(false); };
    const alSoltar = (e: DragEvent) => {
      setArrastrando(false);
      if (!traeArchivos(e) || e.defaultPrevented) return;
      e.preventDefault();
      const archivo = e.dataTransfer?.files[0];
      if (archivo) abrirArchivo(archivo).catch(() => toast.error('No se pudo leer el archivo'));
    };
    window.addEventListener('dragover', alPasar);
    window.addEventListener('dragleave', alSalir);
    window.addEventListener('drop', alSoltar);
    return () => {
      window.removeEventListener('dragover', alPasar);
      window.removeEventListener('dragleave', alSalir);
      window.removeEventListener('drop', alSoltar);
    };
  }, [abrirArchivo]);

  // La paleta de comandos pide elegir un archivo
  useEffect(() => {
    const alPedir = () => elegir.current?.click();
    window.addEventListener(EVENTO_ABRIR_ARCHIVO, alPedir);
    return () => window.removeEventListener(EVENTO_ABRIR_ARCHIVO, alPedir);
  }, []);

  // App de escritorio: enlaces y archivos que llegaron por el sistema
  useEffect(() => {
    const puente = puenteEscritorio();
    if (!puente?.abrir) return;
    let vigente = true;
    const atender = (pedido: PedidoApertura) => {
      if (pedido.tipo === 'seccion') navigate(rutaDeSeccion(pedido.valor));
      else if (pedido.tipo === 'auricular') navigate(`/dashboard?tab=catalog&equipo=${encodeURIComponent(pedido.valor)}`);
      else if (pedido.tipo === 'perfil') navigate(`/dashboard?tab=ajustar&vista=ecualizar&perfil=${encodeURIComponent(pedido.valor)}`);
      else if (pedido.tipo === 'archivo') abrirTexto(`${pedido.nombre}${pedido.extension}`, pedido.texto);
      else toast.error(pedido.mensaje);
    };
    const recoger = () => {
      puente.abrir.pendientes()
        .then(lista => { if (vigente) lista.forEach(atender); })
        .catch(() => {});
    };
    recoger();
    const dejar = puente.abrir.alHaberPedidos(recoger);
    return () => { vigente = false; dejar(); };
  }, [navigate, abrirTexto]);

  return (
    <>
      <input
        ref={elegir}
        type="file"
        accept={EXTENSIONES_EQ.join(',')}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="elegir-archivo-eq"
        onChange={e => {
          const archivo = e.target.files?.[0];
          e.target.value = '';
          if (archivo) abrirArchivo(archivo).catch(() => toast.error('No se pudo leer el archivo'));
        }}
      />

      <AnimatePresence>
        {arrastrando && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm pointer-events-none"
            data-testid="soltar-archivo"
          >
            <div className="max-w-sm w-full p-10 rounded-[2.5rem] border-2 border-dashed border-[var(--c-primary)] bg-[var(--c-card-bg)] text-center space-y-3 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] flex items-center justify-center">
                <FileInput className="w-7 h-7" aria-hidden="true" />
              </div>
              <p className="text-lg font-extrabold">Soltá el archivo para ver el EQ</p>
              <p className="text-xs font-medium text-[var(--c-text-muted)]">Perfiles .mixxeq y textos de Equalizer APO, AutoEQ o squig.link (.txt). Antes de usarlo vas a ver una vista previa.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {vista && (
          <Suspense fallback={null}>
            <VistaPreviaEq
              perfil={vista.perfil}
              origen={vista.origen}
              usuario={d.usuario}
              catalogo={d.catalog}
              inventario={d.inventory}
              cadena={d.selectedHpId}
              onClose={() => setVista(null)}
              onGuardado={id => { setVista(null); navigate(`/dashboard?tab=ajustar&vista=ecualizar&perfil=${encodeURIComponent(id)}`); }}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  );
}
