// =========================================================================
// MIXXMATCH FRONTEND - MIS SETUPS
// Varias cadenas con nombre (Casa, Viaje, Oficina…): crear, renombrar, activar, actualizar y borrar.
// =========================================================================

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Layers, Check, Pencil, Trash2, Save, Plus, Loader2 } from 'lucide-react';
import { type CatalogItem } from '../../../services/catalogService';
import { type SetupUsuario } from '../../../services/setupsService';
import { ETIQUETA_AMBIENTE, type Ambiente } from '../../../services/cuentaService';
import { cn } from '../../components/ui/utils';
import { confirmar } from '../../components/Confirmar';

interface Props {
  setups: SetupUsuario[];
  catalog: CatalogItem[];
  cadenaActual: { hpId: string; srcId: string; ampId: string };
  onClose: () => void;
  onCrear: (nombre: string, ambiente: Ambiente | null) => Promise<void>;
  onActivar: (setup: SetupUsuario) => Promise<void>;
  onEditar: (setup: SetupUsuario, cambios: { setup_name?: string; ambiente?: Ambiente | null }) => Promise<void>;
  onGuardarCadena: (setup: SetupUsuario) => Promise<void>;
  onEliminar: (setup: SetupUsuario) => Promise<void>;
}

const inputCls = 'w-full px-3 py-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-semibold outline-none focus:border-[var(--c-primary)]';
const AMBIENTES = Object.keys(ETIQUETA_AMBIENTE) as Ambiente[];

// Nombre del equipo para mostrar a partir de su id
const nombreEquipo = (e: { brand: string; model: string } | null | undefined) => (e ? `${e.brand} ${e.model}` : '');

// Lista de setups y formulario para crear uno nuevo
export function SetupsModal({ setups, catalog, cadenaActual, onClose, onCrear, onActivar, onEditar, onGuardarCadena, onEliminar }: Props) {
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoAmbiente, setNuevoAmbiente] = useState<Ambiente | ''>('');
  const [editandoId, setEditandoId] = useState('');
  const [edicion, setEdicion] = useState<{ nombre: string; ambiente: Ambiente | '' }>({ nombre: '', ambiente: '' });
  const [ocupado, setOcupado] = useState('');

  const nombreDe = (id: string) => catalog.find(c => c.id === id)?.name;
  const resumenActual = [nombreDe(cadenaActual.srcId), nombreDe(cadenaActual.ampId), nombreDe(cadenaActual.hpId)].filter(Boolean).join(' → ');
  const cadenaCompleta = !!cadenaActual.hpId && !!cadenaActual.srcId;

  // Ejecuta una acción marcando qué fila está ocupada (los errores los avisa el Dashboard)
  const con = (id: string, accion: () => Promise<void>) => async () => {
    setOcupado(id);
    try { await accion(); } catch { /* el Dashboard ya mostró el error */ } finally { setOcupado(''); }
  };

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoNombre.trim()) return;
    await con('nuevo', async () => {
      await onCrear(nuevoNombre.trim(), nuevoAmbiente || null);
      setNuevoNombre('');
      setNuevoAmbiente('');
    })();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        role="dialog"
        aria-modal="true"
        aria-label="Mis setups"
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 md:p-8 rounded-[2.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl relative space-y-6"
      >
        <button onClick={onClose} aria-label="Cerrar" className="absolute top-6 right-6 p-2 rounded-full bg-[var(--c-bg)] border border-[var(--c-border)]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <div className="w-10 h-10 rounded-2xl bg-[var(--c-primary-light)] flex items-center justify-center text-[var(--c-primary-dark)]">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black">Mis setups</h2>
            <p className="text-xs text-[var(--c-text-muted)] font-medium">Guardá una cadena por lugar o uso y cambiá entre ellas con un clic.</p>
          </div>
        </div>

        <div className="space-y-3">
          {setups.length === 0 && (
            <p className="text-xs text-[var(--c-text-muted)] text-center py-4">Todavía no tenés setups guardados.</p>
          )}
          {setups.map(s => {
            const editando = editandoId === s.id;
            return (
              <div
                key={s.id}
                className={cn('p-4 rounded-2xl border space-y-3', s.is_active ? 'border-[var(--c-primary)] bg-[var(--c-primary-light)]/30' : 'border-[var(--c-border)] bg-[var(--c-bg)]')}
              >
                {editando ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input aria-label="Nombre del setup" maxLength={100} value={edicion.nombre} onChange={(e) => setEdicion(v => ({ ...v, nombre: e.target.value }))} className={inputCls} />
                    <select aria-label="Ambiente" value={edicion.ambiente} onChange={(e) => setEdicion(v => ({ ...v, ambiente: e.target.value as Ambiente | '' }))} className={cn(inputCls, 'sm:w-40 cursor-pointer')}>
                      <option value="">Sin ambiente</option>
                      {AMBIENTES.map(a => <option key={a} value={a}>{ETIQUETA_AMBIENTE[a]}</option>)}
                    </select>
                    <button
                      onClick={con(s.id, async () => {
                        if (!edicion.nombre.trim()) return;
                        await onEditar(s, { setup_name: edicion.nombre.trim(), ambiente: edicion.ambiente || null });
                        setEditandoId('');
                      })}
                      className="px-3 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-primary)] text-white flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Listo
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate flex items-center gap-2">
                        {s.setup_name}
                        {s.is_active && <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[var(--c-primary)] text-white">Activo</span>}
                      </p>
                      <p className="text-[11px] font-semibold text-[var(--c-text-muted)]">
                        {s.ambiente ? `${ETIQUETA_AMBIENTE[s.ambiente]} • ` : ''}
                        {[nombreEquipo(s.source), nombreEquipo(s.amp), nombreEquipo(s.headphone)].filter(Boolean).join(' → ')}
                      </p>
                    </div>
                    {ocupado === s.id && <Loader2 className="w-4 h-4 animate-spin text-[var(--c-primary)] shrink-0" />}
                  </div>
                )}

                {!editando && (
                  <div className="flex flex-wrap gap-2">
                    {!s.is_active && (
                      <button onClick={con(s.id, () => onActivar(s))} className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary)] hover:text-white transition-all">
                        Usar este setup
                      </button>
                    )}
                    <button
                      onClick={con(s.id, () => onGuardarCadena(s))}
                      disabled={!cadenaCompleta}
                      title={resumenActual ? `Guardar: ${resumenActual}` : undefined}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors flex items-center gap-1 disabled:opacity-50"
                    >
                      <Save className="w-3 h-3" /> Guardar la cadena actual acá
                    </button>
                    <button
                      onClick={() => { setEditandoId(s.id); setEdicion({ nombre: s.setup_name, ambiente: s.ambiente || '' }); }}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] transition-colors flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Renombrar
                    </button>
                    <button
                      onClick={con(s.id, async () => {
                        const acepto = await confirmar({
                          titulo: `¿Borrar el setup «${s.setup_name}»?`,
                          detalle: 'Los equipos siguen en tu inventario.',
                          confirmar: 'Borrar',
                          peligro: true
                        });
                        if (!acepto) return;
                        await onEliminar(s);
                      })}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] text-rose-600 hover:border-rose-400 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Borrar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={crear} className="p-4 rounded-2xl border border-dashed border-[var(--c-border)] space-y-3">
          <p className="text-xs font-black uppercase tracking-wider text-[var(--c-text-muted)]">Nuevo setup con la cadena actual</p>
          <p className="text-[11px] font-semibold text-[var(--c-text-muted)]">{resumenActual || 'Elegí un auricular y una fuente primero.'}</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input aria-label="Nombre del setup nuevo" placeholder="Ej. Casa, Viaje, Oficina" maxLength={100} value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} className={inputCls} />
            <select aria-label="Ambiente del setup nuevo" value={nuevoAmbiente} onChange={(e) => setNuevoAmbiente(e.target.value as Ambiente | '')} className={cn(inputCls, 'sm:w-40 cursor-pointer')}>
              <option value="">Sin ambiente</option>
              {AMBIENTES.map(a => <option key={a} value={a}>{ETIQUETA_AMBIENTE[a]}</option>)}
            </select>
            <button
              type="submit"
              disabled={!cadenaCompleta || !nuevoNombre.trim() || ocupado === 'nuevo'}
              className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-primary)] text-white flex items-center justify-center gap-1 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Crear
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
