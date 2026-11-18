// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: PERFILES DSP OFICIALES
// Usa: GET /headphones/:id/dsp-profiles, GET /:id, POST, PUT /:id y DELETE /:id
// =========================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { FolderHeart, Plus, Save, Loader2, Search } from 'lucide-react';
import { adminService } from '../../../services/adminService';
import { normalizarTexto } from '../../../services/catalogService';
import { cn } from '../../components/ui/utils';
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, BotonBorrar, CLASE_INPUT, CLASE_LABEL, Tarjeta, Titulo } from './ui';

interface Auricular { id: string; brand: string; model: string; perfiles_oficiales?: number }
interface PerfilLista { id: string; author: string | null; details: string | null; target_name?: string | null; preamp_db?: number | string | null }
interface PerfilDetalle {
  id: string;
  peq_parameters: unknown[];
  preamp_db: number | string | null;
  author: string | null;
  details: string | null;
  target_id: string | null;
}
interface Curva { id: string; name: string }

const EJEMPLO_BANDAS = JSON.stringify([
  { band: 1, type: 'LowShelf', frequency: 105, gain: 3, q_factor: 0.71 },
  { band: 2, type: 'Peak', frequency: 3000, gain: -2, q_factor: 1.4 }
], null, 2);

// Perfiles oficiales del auricular elegido y su editor
export function GestorPerfiles() {
  const [auriculares, setAuriculares] = useState<Auricular[]>([]);
  const [curvas, setCurvas] = useState<Curva[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [hpId, setHpId] = useState('');
  const [perfiles, setPerfiles] = useState<PerfilLista[]>([]);
  const [perfilId, setPerfilId] = useState<string | 'nuevo' | null>(null);
  const [bandas, setBandas] = useState('');
  const [preamp, setPreamp] = useState('');
  const [autor, setAutor] = useState('');
  const [detalles, setDetalles] = useState('');
  const [targetId, setTargetId] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    adminService.enviar<{ headphones: Auricular[] }>('GET', '/headphones').then(r => setAuriculares(r.headphones || [])).catch((e: Error) => toast.error(e.message));
    adminService.enviar<{ targets: Curva[] }>('GET', '/target-curves').then(r => setCurvas(r.targets || [])).catch(() => setCurvas([]));
  }, []);

  const filtrados = useMemo(() => {
    const t = normalizarTexto(busqueda.trim());
    return auriculares.filter(a => !t || normalizarTexto(`${a.brand} ${a.model}`).includes(t)).slice(0, 150);
  }, [auriculares, busqueda]);

  const cargarPerfiles = async (id: string) => {
    try {
      const r = await adminService.enviar<{ profiles: PerfilLista[] }>('GET', `/headphones/${id}/dsp-profiles`);
      setPerfiles(r.profiles || []);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const elegirAuricular = (id: string) => {
    setHpId(id);
    setPerfilId(null);
    cargarPerfiles(id);
  };

  const elegirPerfil = async (id: string) => {
    setPerfilId(id);
    try {
      const p = await adminService.enviar<PerfilDetalle>('GET', `/headphones/${hpId}/dsp-profiles/${id}`);
      setBandas(JSON.stringify(p.peq_parameters, null, 2));
      setPreamp(p.preamp_db === null || p.preamp_db === undefined ? '' : String(Number(p.preamp_db)));
      setAutor(p.author || '');
      setDetalles(p.details || '');
      setTargetId(p.target_id || '');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const nuevo = () => {
    setPerfilId('nuevo');
    setBandas(EJEMPLO_BANDAS);
    setPreamp('');
    setAutor('');
    setDetalles('');
    setTargetId('');
  };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    let peq_parameters: unknown;
    try {
      peq_parameters = JSON.parse(bandas);
    } catch {
      toast.error('Las bandas no son un JSON válido');
      return;
    }
    const body = {
      peq_parameters,
      preamp_db: preamp.trim() === '' ? null : Number(preamp.replace(',', '.')),
      author: autor.trim() || null,
      details: detalles.trim() || null,
      target_id: targetId || null,
      is_official: true
    };
    setGuardando(true);
    try {
      if (perfilId === 'nuevo') {
        await adminService.enviar('POST', `/headphones/${hpId}/dsp-profiles`, body);
        toast.success('Perfil oficial creado');
        setPerfilId(null);
      } else {
        await adminService.enviar('PUT', `/headphones/${hpId}/dsp-profiles/${perfilId}`, body);
        toast.success('Perfil actualizado');
      }
      await cargarPerfiles(hpId);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!perfilId || perfilId === 'nuevo') return;
    try {
      await adminService.enviar('DELETE', `/headphones/${hpId}/dsp-profiles/${perfilId}`);
      toast.success('Perfil borrado');
      setPerfilId(null);
      await cargarPerfiles(hpId);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const hp = auriculares.find(a => a.id === hpId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
      <Tarjeta className="space-y-3">
        <Titulo icono={FolderHeart}>Auricular</Titulo>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-text-muted)]" />
          <input
            type="search"
            aria-label="Buscar auricular"
            placeholder="Buscar auricular..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-medium outline-none focus:border-[var(--c-primary)]"
          />
        </div>
        <ul className="space-y-1 max-h-96 overflow-y-auto pr-1">
          {filtrados.map(a => (
            <li key={a.id}>
              <button
                onClick={() => elegirAuricular(a.id)}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors flex justify-between gap-2",
                  hpId === a.id ? "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]" : "hover:bg-[var(--c-card-bg-hover)]"
                )}
              >
                <span className="truncate">{a.brand} {a.model}</span>
                <span className="text-[var(--c-text-muted)]">{a.perfiles_oficiales ?? 0}</span>
              </button>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <div className="space-y-6">
        {!hp ? (
          <Tarjeta><p className="text-sm font-semibold text-[var(--c-text-muted)] text-center py-12">Elegí un auricular para ver sus perfiles oficiales.</p></Tarjeta>
        ) : (
          <>
            <Tarjeta>
              <Titulo icono={FolderHeart} extra={<button onClick={nuevo} className={BOTON_SECUNDARIO}><Plus className="w-4 h-4" /> Nuevo perfil</button>}>
                {hp.brand} {hp.model} • {perfiles.length} {perfiles.length === 1 ? 'perfil' : 'perfiles'}
              </Titulo>
              <ul className="space-y-1 max-h-56 overflow-y-auto pr-1">
                {perfiles.map(p => (
                  <li key={p.id}>
                    <button
                      onClick={() => elegirPerfil(p.id)}
                      className={cn(
                        "w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors",
                        perfilId === p.id ? "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]" : "hover:bg-[var(--c-card-bg-hover)]"
                      )}
                    >
                      {p.author || 'Sin autor'}{p.details ? ` • ${p.details}` : ''}{p.target_name ? ` → ${p.target_name}` : ''}
                    </button>
                  </li>
                ))}
                {perfiles.length === 0 && <li className="text-xs text-[var(--c-text-muted)] text-center py-3">Sin perfiles oficiales.</li>}
              </ul>
            </Tarjeta>

            {perfilId && (
              <Tarjeta>
                <form onSubmit={guardar} className="space-y-4">
                  <Titulo icono={perfilId === 'nuevo' ? Plus : Save}>{perfilId === 'nuevo' ? 'Nuevo perfil oficial' : 'Editar perfil'}</Titulo>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="perfil-autor" className={CLASE_LABEL}>Autor</label>
                      <input id="perfil-autor" maxLength={100} value={autor} onChange={(e) => setAutor(e.target.value)} className={CLASE_INPUT} />
                    </div>
                    <div>
                      <label htmlFor="perfil-preamp" className={CLASE_LABEL}>Preamp (dB)</label>
                      <input id="perfil-preamp" inputMode="decimal" value={preamp} onChange={(e) => setPreamp(e.target.value)} className={CLASE_INPUT} />
                    </div>
                    <div>
                      <label htmlFor="perfil-detalles" className={CLASE_LABEL}>Detalles</label>
                      <input id="perfil-detalles" value={detalles} onChange={(e) => setDetalles(e.target.value)} className={CLASE_INPUT} />
                    </div>
                    <div>
                      <label htmlFor="perfil-target" className={CLASE_LABEL}>Curva objetivo</label>
                      <select id="perfil-target" value={targetId} onChange={(e) => setTargetId(e.target.value)} className={cn(CLASE_INPUT, 'cursor-pointer')}>
                        <option value="">(sin dato)</option>
                        {curvas.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="perfil-bandas" className={CLASE_LABEL}>Bandas (JSON)</label>
                    <textarea id="perfil-bandas" rows={10} value={bandas} onChange={(e) => setBandas(e.target.value)} className={cn(CLASE_INPUT, 'font-mono text-xs')} />
                    <p className="text-[10px] font-medium text-[var(--c-text-muted)] mt-1">
                      Hasta 20 bandas: type Peak, LowShelf o HighShelf; frecuencia 20–20000 Hz; ganancia ±24 dB; 0 &lt; Q ≤ 20.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {perfilId !== 'nuevo' && <BotonBorrar onConfirmar={borrar} disabled={guardando} />}
                    <button type="submit" disabled={guardando} className={BOTON_PRIMARIO}>
                      {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {perfilId === 'nuevo' ? 'Crear perfil' : 'Guardar cambios'}
                    </button>
                  </div>
                </form>
              </Tarjeta>
            )}
          </>
        )}
      </div>
    </div>
  );
}
