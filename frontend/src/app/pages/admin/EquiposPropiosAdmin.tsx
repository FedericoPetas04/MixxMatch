// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: EQUIPOS PROPIOS REPETIDOS
// Equipos propios que cargaron varios usuarios: candidatos a sumarse al catálogo.
// Solo muestra marca, modelo y cuántos usuarios (no quiénes).
// =========================================================================

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PackagePlus, Headphones, Zap, Loader2 } from 'lucide-react';
import { adminService, type EquipoPropioRepetido } from '../../../services/adminService';
import { Tarjeta, Titulo, BOTON_SECUNDARIO } from './ui';

// Lista de candidatos con acceso para darlos de alta
export function EquiposPropiosAdmin({ total }: { total: number }) {
  const [lista, setLista] = useState<EquipoPropioRepetido[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminService.equiposPropiosRepetidos().then(setLista).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <Tarjeta className="space-y-4">
      <Titulo icono={PackagePlus}>Equipos propios de los usuarios</Titulo>
      <p className="text-xs text-[var(--c-text-muted)] font-medium">
        Los usuarios cargaron {total} {total === 1 ? 'equipo propio' : 'equipos propios'} que no están en el catálogo. Son privados de cada cuenta:
        acá solo aparecen los que cargaron dos o más usuarios, como candidatos para sumar al catálogo desde las secciones Auriculares o Fuentes.
      </p>

      {error ? (
        <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{error}</p>
      ) : lista === null ? (
        <p className="text-xs font-semibold text-[var(--c-text-muted)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</p>
      ) : lista.length === 0 ? (
        <p className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-xs font-semibold text-[var(--c-text-muted)]">
          Ningún equipo propio se repite entre usuarios por ahora.
        </p>
      ) : (
        <div className="space-y-2">
          {lista.map(e => (
            <div key={`${e.tipo}-${e.marca}-${e.modelo}`} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
              <span className="flex items-center gap-2 text-sm font-extrabold">
                {e.tipo === 'headphone' ? <Headphones className="w-4 h-4 text-[var(--c-primary)]" /> : <Zap className="w-4 h-4 text-[var(--c-primary)]" />}
                {e.marca} {e.modelo}
              </span>
              <span className="flex items-center gap-3">
                <span className="text-[11px] font-bold text-[var(--c-text-muted)]">{e.usuarios} usuarios</span>
                <Link to={`/admin?seccion=${e.tipo === 'headphone' ? 'auriculares' : 'fuentes'}`} className={BOTON_SECUNDARIO}>Sumar al catálogo</Link>
              </span>
            </div>
          ))}
        </div>
      )}
    </Tarjeta>
  );
}
