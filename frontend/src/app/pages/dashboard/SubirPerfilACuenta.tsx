// =========================================================================
// MIXXMATCH FRONTEND - SUBIR A LA CUENTA UN PERFIL GUARDADO EN LA APP (APP DE ESCRITORIO)
// Los perfiles que se aplican al sistema quedan guardados en la PC. Desde EQ del sistema se pueden
// pasar a la cuenta, para tenerlos en la web o en otra PC: se elige el auricular al que pertenecen y
// el nombre (en la cuenta no puede haber dos perfiles con el mismo), se leen las bandas del texto del
// perfil y se crea un perfil propio. Los perfiles GraphicEQ no se pueden pasar a bandas y se avisa.
// =========================================================================

import React, { useMemo, useState } from 'react';
import { CloudUpload, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { peqService } from '../../../services/peqService';
import { puenteEscritorio } from '../../../plataforma/plataforma';
import { importarTextoEq } from './peq';

// Largo máximo del nombre de un perfil en la cuenta
const LARGO_NOMBRE = 100;

/**
 * Bandas de un perfil guardado en la app, listas para la cuenta. Lanza un error con el motivo si no
 * se puede (por ejemplo, un GraphicEQ, que no tiene bandas).
 */
export function bandasParaCuenta(textoApo: string) {
  const { bandas } = importarTextoEq(textoApo);
  if (bandas.length === 0) {
    throw new Error(/^\s*GraphicEQ:/im.test(textoApo)
      ? 'Este perfil es un GraphicEQ: no tiene bandas que se puedan pasar a la cuenta.'
      : 'Este perfil no tiene bandas que se puedan pasar a la cuenta.');
  }
  return bandas;
}

// Auriculares para elegir: los del inventario y el de la cadena primero; si no hay, todos
export function auricularesParaElegir(catalogo: CatalogItem[], inventario: string[], cadena: string): CatalogItem[] {
  const auriculares = catalogo.filter(c => c.type === 'headphone');
  const propios = auriculares.filter(c => inventario.includes(c.id) || c.id === cadena);
  return (propios.length > 0 ? propios : auriculares).slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

interface Props {
  perfil: { id: string; nombre: string };
  usuario: Usuario;
  catalogo: CatalogItem[];
  inventario: string[];
  cadena: string;
}

// Botón "Subir a mi cuenta" y el formulario para elegir el auricular
export function SubirPerfilACuenta({ perfil, usuario, catalogo, inventario, cadena }: Props) {
  const opciones = useMemo(() => auricularesParaElegir(catalogo, inventario, cadena), [catalogo, inventario, cadena]);
  const [abierto, setAbierto] = useState(false);
  const [auricular, setAuricular] = useState('');
  const [nombre, setNombre] = useState('');
  const [motivo, setMotivo] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);

  const abrir = () => {
    setAuricular(opciones.some(o => o.id === cadena) ? cadena : opciones[0]?.id ?? '');
    setNombre(perfil.nombre.slice(0, LARGO_NOMBRE));
    setMotivo(null);
    setAbierto(true);
  };

  const subir = async () => {
    const puente = puenteEscritorio();
    const nombreLimpio = nombre.trim();
    if (!puente || !auricular || !nombreLimpio) return;
    setSubiendo(true);
    setMotivo(null);
    try {
      const { textoApo } = await puente.textoPerfilGuardado(perfil.id);
      await peqService.crearConfig(String(usuario.id), {
        headphone_id: auricular,
        config_name: nombreLimpio,
        peq_settings: bandasParaCuenta(textoApo),
        is_active: false
      });
      toast.success(`«${nombreLimpio}» quedó en los perfiles de tu cuenta`);
      setAbierto(false);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo subir el perfil';
      // El nombre ya existe en la cuenta: se explica al lado del campo, para cambiarlo ahí mismo
      setMotivo(/mismo nombre/.test(mensaje) ? 'Ya tenés un perfil con ese nombre en tu cuenta: cambiale el nombre para subirlo.' : mensaje);
    } finally {
      setSubiendo(false);
    }
  };

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={abrir}
        aria-label={`Subir ${perfil.nombre} a mi cuenta`}
        title="Subir a mi cuenta"
        className="p-2 rounded-xl text-[var(--c-text-muted)] hover:text-[var(--c-primary)] hover:bg-[var(--c-card-bg-hover)] transition-colors"
      >
        <CloudUpload className="w-4 h-4" aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      className="basis-full grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 pt-2"
      data-testid="subir-a-cuenta"
      onSubmit={e => { e.preventDefault(); subir(); }}
    >
      <label htmlFor={`auricular-${perfil.id}`} className="text-xs font-bold text-[var(--c-text-muted)]">¿De qué auricular es?</label>
      <select
        id={`auricular-${perfil.id}`}
        value={auricular}
        onChange={e => setAuricular(e.target.value)}
        className="min-w-0 p-2 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)]"
      >
        {opciones.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <label htmlFor={`nombre-${perfil.id}`} className="text-xs font-bold text-[var(--c-text-muted)]">Nombre en la cuenta</label>
      <input
        id={`nombre-${perfil.id}`}
        value={nombre}
        maxLength={LARGO_NOMBRE}
        onChange={e => { setNombre(e.target.value); setMotivo(null); }}
        aria-invalid={Boolean(motivo)}
        aria-describedby={motivo ? `motivo-${perfil.id}` : undefined}
        className="min-w-0 p-2 rounded-xl bg-[var(--c-card-bg)] border border-[var(--c-border)] font-bold text-xs text-[var(--c-text)] outline-none focus:border-[var(--c-primary)]"
      />
      {motivo && <p id={`motivo-${perfil.id}`} role="alert" className="sm:col-span-2 text-xs font-semibold text-rose-600 dark:text-rose-300">{motivo}</p>}
      <div className="sm:col-span-2 flex justify-end gap-2">
      <button
        type="submit"
        disabled={!auricular || !nombre.trim() || subiendo}
        className="px-3 py-2 rounded-xl text-xs font-extrabold bg-[var(--c-primary-solid)] text-[var(--c-on-primary)] shadow-md hover:opacity-90 transition-opacity disabled:opacity-50 inline-flex items-center gap-1.5"
      >
        {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />} Subir
      </button>
      <button type="button" onClick={() => setAbierto(false)} aria-label="Cancelar" className="p-2 rounded-xl text-[var(--c-text-muted)] hover:bg-[var(--c-card-bg-hover)]">
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      </div>
    </form>
  );
}
