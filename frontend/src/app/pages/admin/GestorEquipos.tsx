// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: ALTA, EDICIÓN Y BAJA DE AURICULARES Y FUENTES
// Usa: GET /headphones|/sources, GET /:id, POST, PUT /:id y DELETE /:id
// =========================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Headphones, Zap, Plus, Save, Search, Loader2 } from 'lucide-react';
import { adminService } from '../../../services/adminService';
import { normalizarTexto } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { aFormulario, aValorApi, CAMPOS_AURICULAR, CAMPOS_FUENTE, type Campo, type ValorFormulario } from './campos';
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, BotonBorrar, CLASE_INPUT, CLASE_LABEL, Tarjeta, Titulo } from './ui';

type Tipo = 'headphones' | 'sources';
interface FilaLista { id: string; brand: string; model: string }

// Buscador de equipos y formulario de alta / edición / baja
export function GestorEquipos({ tipo }: { tipo: Tipo }) {
  const esAuricular = tipo === 'headphones';
  const campos: Campo[] = esAuricular ? CAMPOS_AURICULAR : CAMPOS_FUENTE;
  const nombreTipo = esAuricular ? 'auricular' : 'fuente';

  const [lista, setLista] = useState<FilaLista[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [seleccionado, setSeleccionado] = useState<string | 'nuevo' | null>(null);
  const [original, setOriginal] = useState<Record<string, ValorFormulario>>(aFormulario(campos, null));
  const [valores, setValores] = useState<Record<string, ValorFormulario>>(aFormulario(campos, null));
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargarLista = useCallback(async () => {
    try {
      const data = await adminService.enviar<{ headphones?: FilaLista[]; sources?: FilaLista[] }>('GET', `/${tipo}`);
      setLista((esAuricular ? data.headphones : data.sources) || []);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [tipo, esAuricular]);

  useEffect(() => { cargarLista(); setSeleccionado(null); }, [cargarLista]);

  const filtrada = useMemo(() => {
    const t = normalizarTexto(busqueda.trim());
    return lista.filter(f => !t || normalizarTexto(`${f.brand} ${f.model}`).includes(t)).slice(0, 200);
  }, [lista, busqueda]);

  const seleccionar = async (id: string) => {
    setSeleccionado(id);
    setCargando(true);
    try {
      const fila = await adminService.enviar<Record<string, unknown>>('GET', `/${tipo}/${id}`);
      const form = aFormulario(campos, fila);
      setOriginal(form);
      setValores(form);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  const nuevo = () => {
    const vacio = aFormulario(campos, null);
    setSeleccionado('nuevo');
    setOriginal(vacio);
    setValores(vacio);
  };

  const cambios = campos.filter(c => valores[c.id] !== original[c.id]);

  const guardar = async () => {
    let payload: Record<string, unknown>;
    try {
      // Al crear se mandan los campos con valor; al editar, solo los que cambiaron
      const aEnviar = seleccionado === 'nuevo' ? campos.filter(c => c.tipo === 'bool' || String(valores[c.id]).trim() !== '') : cambios;
      payload = Object.fromEntries(aEnviar.map(c => [c.id, aValorApi(c, valores[c.id])]));
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
    const faltan = seleccionado === 'nuevo' ? campos.filter(c => c.requerido && (payload[c.id] === null || payload[c.id] === undefined)) : [];
    if (faltan.length > 0) { toast.error(`Falta: ${faltan.map(c => c.label).join(', ')}`); return; }
    if (Object.keys(payload).length === 0) { toast.info('No hay cambios para guardar'); return; }

    setGuardando(true);
    try {
      if (seleccionado === 'nuevo') {
        const r = await adminService.enviar<{ auricular_creado?: { id: string }; source_creado?: { id: string } }>('POST', `/${tipo}`, payload);
        const creado = esAuricular ? r.auricular_creado : r.source_creado;
        toast.success(`${esAuricular ? 'Auricular creado' : 'Fuente creada'}`);
        await cargarLista();
        if (creado?.id) await seleccionar(creado.id); else setSeleccionado(null);
      } else if (seleccionado) {
        await adminService.enviar('PUT', `/${tipo}/${seleccionado}`, payload);
        toast.success('Cambios guardados');
        await cargarLista();
        await seleccionar(seleccionado);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!seleccionado || seleccionado === 'nuevo') return;
    setGuardando(true);
    try {
      await adminService.enviar('DELETE', `/${tipo}/${seleccionado}`);
      toast.success(`${esAuricular ? 'Auricular borrado' : 'Fuente borrada'}`);
      setSeleccionado(null);
      await cargarLista();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const Icono = esAuricular ? Headphones : Zap;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
      <Tarjeta className="space-y-3 lg:max-h-[75vh] lg:flex lg:flex-col">
        <Titulo icono={Icono} extra={<button onClick={nuevo} className={BOTON_SECUNDARIO}><Plus className="w-4 h-4" /> Nuevo</button>}>
          {esAuricular ? 'Auriculares' : 'Fuentes'} ({lista.length})
        </Titulo>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
          <input
            type="search"
            aria-label={`Buscar ${nombreTipo}`}
            placeholder="Buscar por marca o modelo..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-medium outline-none focus:border-[var(--c-primary)]"
          />
        </div>
        <ul className="space-y-1 overflow-y-auto max-h-80 lg:max-h-none lg:flex-1 pr-1">
          {filtrada.map(f => (
            <li key={f.id}>
              <button
                onClick={() => seleccionar(f.id)}
                aria-current={seleccionado === f.id}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors",
                  seleccionado === f.id ? "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]" : "hover:bg-[var(--c-card-bg-hover)]"
                )}
              >
                {f.brand} {f.model}
              </button>
            </li>
          ))}
          {filtrada.length === 0 && <li className="text-xs text-[var(--c-text-muted)] text-center py-4">Sin resultados</li>}
        </ul>
      </Tarjeta>

      <Tarjeta>
        {seleccionado === null ? (
          <p className="text-sm font-semibold text-[var(--c-text-muted)] text-center py-16">
            Elegí un {nombreTipo} de la lista para editarlo, o tocá "Nuevo".
          </p>
        ) : cargando ? (
          <p className="text-sm font-semibold text-[var(--c-text-muted)] flex items-center justify-center gap-2 py-16"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); guardar(); }} className="space-y-5">
            <Titulo icono={Icono}>
              {seleccionado === 'nuevo' ? `Nuevo ${nombreTipo}` : `${valores.brand} ${valores.model}`}
            </Titulo>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {campos.map(c => (
                <div key={c.id} className={c.completo ? 'md:col-span-2' : undefined}>
                  {c.tipo === 'bool' ? (
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none pt-5">
                      <input
                        type="checkbox"
                        checked={valores[c.id] === true}
                        onChange={(e) => setValores(v => ({ ...v, [c.id]: e.target.checked }))}
                        className="accent-[var(--c-primary)] w-4 h-4"
                      />
                      {c.label}
                    </label>
                  ) : (
                    <>
                      <label htmlFor={`campo-${c.id}`} className={CLASE_LABEL}>
                        {c.label}{c.requerido ? ' *' : ''}{valores[c.id] !== original[c.id] ? ' • modificado' : ''}
                      </label>
                      {c.tipo === 'select' ? (
                        <select
                          id={`campo-${c.id}`}
                          value={String(valores[c.id])}
                          onChange={(e) => setValores(v => ({ ...v, [c.id]: e.target.value }))}
                          className={cn(CLASE_INPUT, 'cursor-pointer')}
                        >
                          <option value="">(sin dato)</option>
                          {c.opciones?.map(o => <option key={o} value={String(o)}>{o}</option>)}
                        </select>
                      ) : c.tipo === 'json' ? (
                        <textarea
                          id={`campo-${c.id}`}
                          rows={4}
                          value={String(valores[c.id])}
                          onChange={(e) => setValores(v => ({ ...v, [c.id]: e.target.value }))}
                          className={cn(CLASE_INPUT, 'font-mono text-xs')}
                        />
                      ) : (
                        <input
                          id={`campo-${c.id}`}
                          inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
                          value={String(valores[c.id])}
                          onChange={(e) => setValores(v => ({ ...v, [c.id]: e.target.value }))}
                          className={CLASE_INPUT}
                        />
                      )}
                      {c.ayuda && <p className="text-[10px] font-medium text-[var(--c-text-muted)] mt-1">{c.ayuda}</p>}
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--c-border)]">
              <p className="text-[11px] font-semibold text-[var(--c-text-muted)]">
                {seleccionado === 'nuevo' ? 'POST' : 'PUT'} /{tipo}{seleccionado !== 'nuevo' ? '/:id' : ''}
                {seleccionado !== 'nuevo' ? ` • ${cambios.length} campo(s) modificado(s)` : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                {seleccionado !== 'nuevo' && <BotonBorrar onConfirmar={borrar} disabled={guardando} />}
                <button type="submit" disabled={guardando} className={BOTON_PRIMARIO}>
                  {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : seleccionado === 'nuevo' ? <Plus className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {seleccionado === 'nuevo' ? 'Crear' : 'Guardar cambios'}
                </button>
              </div>
            </div>
            {seleccionado !== 'nuevo' && (
              <p className="text-[10px] font-medium text-[var(--c-text-muted)]">
                Un equipo que algún usuario tiene en su setup, perfil o inventario no se puede borrar (la base responde 409).
              </p>
            )}
          </form>
        )}
      </Tarjeta>
    </div>
  );
}
