// =========================================================================
// MIXXMATCH FRONTEND - VISTA PREVIA DE UN EQ ABIERTO DESDE UN ARCHIVO
// Muestra el perfil leído (nombre, auricular, bandas, preamp y curva) antes de hacer nada con él:
//  - En la app de escritorio con Equalizer APO listo: "Aplicar al sistema" (queda guardado en la
//    app); si falta, se explica por qué.
//  - Con sesión: "Guardar en mi cuenta", eligiendo el auricular (el del archivo, si está en el
//    catálogo) y el nombre; después se abre en Ecualizar.
// Nada se aplica ni se guarda sin uno de esos botones. Se descarga recién al abrir un archivo.
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CloudUpload, FileInput, Loader2, MonitorSpeaker, X } from 'lucide-react';
import { toast } from 'sonner';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { peqService } from '../../../services/peqService';
import { puenteEscritorio } from '../../../plataforma/plataforma';
import { useEstadoApp } from '../../../plataforma/useEstadoApp';
import { DynamicPEQGraph } from './PeqComponents';
import { auricularesParaElegir } from './SubirPerfilACuenta';
import { calcularPreamp, exportarEqualizerAPO } from './peq';
import { auricularPropuesto, type PerfilDeArchivo } from './mixxeq';

const LARGO_NOMBRE = 100;
const CLASE_CAMPO = 'w-full px-4 py-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-semibold outline-none focus:border-[var(--c-primary)]';

interface Props {
  perfil: PerfilDeArchivo;
  // De dónde salió (por ejemplo, «Archivo «HD 600.mixxeq»»)
  origen: string;
  usuario: Usuario | null;
  catalogo: CatalogItem[];
  inventario: string[];
  cadena: string;
  onClose: () => void;
  // Se guardó en la cuenta con ese ID
  onGuardado: (id: string) => void;
}

// Ventana con la vista previa y las acciones
export function VistaPreviaEq({ perfil, origen, usuario, catalogo, inventario, cadena, onClose, onGuardado }: Props) {
  const puente = puenteEscritorio();
  const estado = useEstadoApp();
  // "Aplicar al sistema" solo con Equalizer APO listo; si falta, se dice por qué (como en EQ del sistema)
  const conMotor = Boolean(puente?.capacidades.motorEq) && Boolean(estado?.apo.disponible);
  const motivoSinMotor = puente?.capacidades.motorEq && estado && !estado.apo.disponible ? estado.apo.motivo ?? 'Equalizer APO no está disponible.' : null;
  const opciones = useMemo(() => auricularesParaElegir(catalogo, inventario, cadena), [catalogo, inventario, cadena]);
  const preamp = useMemo(() => calcularPreamp(perfil.bandas), [perfil.bandas]);
  const [nombre, setNombre] = useState(perfil.nombre.slice(0, LARGO_NOMBRE));
  const [auricular, setAuricular] = useState(() => auricularPropuesto(perfil, opciones, cadena));
  const [ocupado, setOcupado] = useState<'aplicar' | 'guardar' | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const nombreLimpio = nombre.trim();

  // Escape cierra sin hacer nada
  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [onClose]);

  const aplicar = async () => {
    if (!puente || !nombreLimpio) return;
    setOcupado('aplicar');
    setMotivo(null);
    try {
      await puente.aplicarEqSistema(exportarEqualizerAPO(perfil.bandas), nombreLimpio);
      toast.success(`«${nombreLimpio}» suena en todo el sistema`);
      onClose();
    } catch (error) {
      setMotivo(error instanceof Error ? error.message : 'No se pudo aplicar el EQ');
    } finally {
      setOcupado(null);
    }
  };

  const guardar = async () => {
    if (!usuario || !auricular || !nombreLimpio) return;
    setOcupado('guardar');
    setMotivo(null);
    try {
      const creado = await peqService.crearConfig(String(usuario.id), {
        headphone_id: auricular,
        config_name: nombreLimpio,
        peq_settings: perfil.bandas,
        is_active: false
      });
      toast.success(`«${nombreLimpio}» quedó en los perfiles de tu cuenta`);
      onGuardado(creado.id);
    } catch (error) {
      setMotivo(error instanceof Error ? error.message : 'No se pudo guardar en tu cuenta');
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        role="dialog"
        aria-modal="true"
        aria-label="Vista previa del EQ"
        data-testid="vista-previa-eq"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-5"
      >
        <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <div className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] flex items-center justify-center text-[var(--c-primary-dark)] shrink-0">
            <FileInput className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)] truncate">{origen}</p>
            <h2 className="text-lg font-black leading-tight truncate">{perfil.nombre}</h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="px-3 py-1.5 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]" data-testid="vista-previa-bandas">{perfil.bandas.length} {perfil.bandas.length === 1 ? 'banda' : 'bandas'}</span>
          <span className="px-3 py-1.5 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">Preamp {preamp.toFixed(1)} dB</span>
          {perfil.auricular && <span className="px-3 py-1.5 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">Para {perfil.auricular.nombre}</span>}
        </div>
        {perfil.descartadas > 0 && (
          <p className="text-xs font-bold text-[var(--c-text-muted)]">Se dejaron de lado {perfil.descartadas} {perfil.descartadas === 1 ? 'filtro' : 'filtros'} que MixxMatch no usa (tipo no soportado o fuera de rango).</p>
        )}

        <DynamicPEQGraph peqSettings={perfil.bandas} isBypass={false} sinEstado />

        <div className="space-y-1.5">
          <label htmlFor="vista-previa-nombre" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">Nombre</label>
          <input id="vista-previa-nombre" type="text" maxLength={LARGO_NOMBRE} value={nombre} onChange={e => setNombre(e.target.value)} className={CLASE_CAMPO} />
        </div>

        {usuario && opciones.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="vista-previa-auricular" className="text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider block">Auricular (para tu cuenta)</label>
            <select id="vista-previa-auricular" value={auricular} onChange={e => setAuricular(e.target.value)} className={`${CLASE_CAMPO} cursor-pointer`}>
              {opciones.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}

        {motivo && <p role="alert" className="text-xs font-bold text-rose-600">{motivo}</p>}
        {motivoSinMotor && (
          <p className="text-xs font-semibold text-[var(--c-text-muted)]" data-testid="vista-previa-sin-apo">Para aplicarlo a todo el sistema: {motivoSinMotor}</p>
        )}
        {!usuario && (
          <p className="text-xs font-semibold text-[var(--c-text-muted)]">Iniciá sesión para guardarlo en tu cuenta.</p>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          {conMotor && (
            <button
              type="button"
              onClick={aplicar}
              disabled={ocupado !== null || !nombreLimpio}
              className="flex-1 py-3.5 rounded-2xl font-extrabold text-sm text-white bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)] shadow-md hover:scale-[1.02] transition-all disabled:opacity-50 disabled:hover:scale-100 flex items-center justify-center gap-2"
            >
              {ocupado === 'aplicar' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <MonitorSpeaker className="w-4 h-4" aria-hidden="true" />} Aplicar al sistema
            </button>
          )}
          {usuario && (
            <button
              type="button"
              onClick={guardar}
              disabled={ocupado !== null || !nombreLimpio || !auricular}
              className="flex-1 py-3.5 rounded-2xl font-extrabold text-sm border border-[var(--c-border)] bg-[var(--c-bg)] hover:bg-[var(--c-card-bg-hover)] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {ocupado === 'guardar' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CloudUpload className="w-4 h-4" aria-hidden="true" />} Guardar en mi cuenta
            </button>
          )}
          <button type="button" onClick={onClose} className="sm:flex-none px-6 py-3.5 rounded-2xl font-extrabold text-sm text-[var(--c-text-muted)] hover:text-[var(--c-text)] transition-colors">
            Cancelar
          </button>
        </div>
      </motion.div>
    </div>
  );
}
