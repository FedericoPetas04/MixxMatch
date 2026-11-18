// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: CURVAS OBJETIVO
// Usa: GET /target-curves, GET /target-curves/:id y POST /target-curves
// =========================================================================

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Target, Plus, Loader2 } from 'lucide-react';
import { adminService } from '../../../services/adminService';
import { cn } from '../../components/ui/utils';
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, CLASE_INPUT, CLASE_LABEL, Tarjeta, Titulo } from './ui';

interface Curva { id: string; name: string; description: string | null; applies_to: string | null; rig: string | null }
interface CurvaDetalle extends Curva { curve_data: { freq: number[]; db: number[] } | null }

// Acepta JSON {freq, db} o líneas "frecuencia,dB" (también con ; o tabulación), como exportan REW o AutoEq
export function parsearCurva(texto: string): { freq: number[]; db: number[] } {
  const t = texto.trim();
  if (t.startsWith('{')) {
    const j = JSON.parse(t);
    if (!Array.isArray(j.freq) || !Array.isArray(j.db)) throw new Error('El JSON tiene que tener "freq" y "db".');
    return { freq: j.freq.map(Number), db: j.db.map(Number) };
  }
  const freq: number[] = [];
  const db: number[] = [];
  for (const linea of t.split(/\r?\n/)) {
    const partes = linea.trim().split(/[,;\t ]+/);
    if (partes.length < 2) continue;
    const f = Number(partes[0]);
    const d = Number(partes[1]);
    if (Number.isFinite(f) && Number.isFinite(d)) { freq.push(f); db.push(d); }
  }
  if (freq.length < 2) throw new Error('No se encontraron al menos 2 puntos "frecuencia,dB".');
  return { freq, db };
}

// Lista de curvas y formulario de alta
export function GestorCurvas() {
  const [curvas, setCurvas] = useState<Curva[]>([]);
  const [detalle, setDetalle] = useState<CurvaDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [aplicaA, setAplicaA] = useState('');
  const [rig, setRig] = useState('');
  const [datos, setDatos] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = () => adminService.enviar<{ targets: Curva[] }>('GET', '/target-curves')
    .then(r => setCurvas(r.targets || []))
    .catch((e: Error) => toast.error(e.message));

  useEffect(() => { cargar(); }, []);

  const ver = async (id: string) => {
    setCargandoDetalle(true);
    try {
      setDetalle(await adminService.enviar<CurvaDetalle>('GET', `/target-curves/${id}`));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCargandoDetalle(false);
    }
  };

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    let curve_data: { freq: number[]; db: number[] } | undefined;
    try {
      curve_data = datos.trim() ? parsearCurva(datos) : undefined;
    } catch (err) {
      toast.error((err as Error).message);
      return;
    }
    setGuardando(true);
    try {
      await adminService.enviar('POST', '/target-curves', {
        name: nombre.trim(),
        description: descripcion.trim() || undefined,
        applies_to: aplicaA || undefined,
        rig: rig.trim() || undefined,
        curve_data
      });
      toast.success('Curva objetivo creada');
      setNombre(''); setDescripcion(''); setAplicaA(''); setRig(''); setDatos('');
      await cargar();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Tarjeta className="space-y-3">
        <Titulo icono={Target}>Curvas objetivo ({curvas.length})</Titulo>
        <ul className="space-y-1">
          {curvas.map(c => (
            <li key={c.id}>
              <button
                onClick={() => ver(c.id)}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors flex justify-between gap-3",
                  detalle?.id === c.id ? "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)]" : "hover:bg-[var(--c-card-bg-hover)]"
                )}
              >
                <span>{c.name}</span>
                <span className="text-[var(--c-text-muted)] font-semibold">{c.applies_to || 'general'}{c.rig ? ` • ${c.rig}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>

        {cargandoDetalle && <p className="text-xs text-[var(--c-text-muted)] flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Cargando…</p>}
        {detalle && !cargandoDetalle && (
          <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs space-y-1">
            <p className="font-extrabold">{detalle.name}</p>
            {detalle.description && <p className="text-[var(--c-text-muted)] font-medium">{detalle.description}</p>}
            <p className="font-semibold">
              {detalle.curve_data
                ? `${detalle.curve_data.freq.length} puntos entre ${Math.round(detalle.curve_data.freq[0])} Hz y ${Math.round(detalle.curve_data.freq[detalle.curve_data.freq.length - 1])} Hz`
                : 'Sin puntos cargados'}
            </p>
            <p className="text-[10px] text-[var(--c-text-muted)]">GET /target-curves/{detalle.id}</p>
          </div>
        )}
        <p className="text-[10px] font-medium text-[var(--c-text-muted)]">La API no tiene edición ni borrado de curvas: solo alta.</p>
      </Tarjeta>

      <Tarjeta>
        <form onSubmit={crear} className="space-y-4">
          <Titulo icono={Plus}>Nueva curva objetivo</Titulo>
          <div>
            <label htmlFor="curva-nombre" className={CLASE_LABEL}>Nombre *</label>
            <input id="curva-nombre" required maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} className={CLASE_INPUT} />
          </div>
          <div>
            <label htmlFor="curva-desc" className={CLASE_LABEL}>Descripción</label>
            <input id="curva-desc" maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className={CLASE_INPUT} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="curva-aplica" className={CLASE_LABEL}>Para</label>
              <select id="curva-aplica" value={aplicaA} onChange={(e) => setAplicaA(e.target.value)} className={cn(CLASE_INPUT, 'cursor-pointer')}>
                <option value="">General</option>
                <option value="over_ear">Over-ear</option>
                <option value="on_ear">On-ear</option>
                <option value="in_ear">In-ear</option>
                <option value="earbud">Earbud</option>
              </select>
            </div>
            <div>
              <label htmlFor="curva-rig" className={CLASE_LABEL}>Rig</label>
              <input id="curva-rig" maxLength={60} value={rig} onChange={(e) => setRig(e.target.value)} placeholder="GRAS 45CA" className={CLASE_INPUT} />
            </div>
          </div>
          <div>
            <label htmlFor="curva-datos" className={CLASE_LABEL}>Puntos de la curva</label>
            <textarea
              id="curva-datos"
              rows={7}
              value={datos}
              onChange={(e) => setDatos(e.target.value)}
              placeholder={'20,6.2\n100,5.1\n1000,0\n10000,-3.5\n\no JSON: {"freq": [...], "db": [...]}'}
              className={cn(CLASE_INPUT, 'font-mono text-xs')}
            />
            <p className="text-[10px] font-medium text-[var(--c-text-muted)] mt-1">Una línea por punto: frecuencia en Hz y nivel en dB (formato de REW y AutoEq).</p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setNombre(''); setDescripcion(''); setAplicaA(''); setRig(''); setDatos(''); }} className={BOTON_SECUNDARIO}>Limpiar</button>
            <button type="submit" disabled={guardando} className={BOTON_PRIMARIO}>
              {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Crear curva
            </button>
          </div>
        </form>
      </Tarjeta>
    </div>
  );
}
