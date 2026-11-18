// =========================================================================
// MIXXMATCH FRONTEND - PANEL DE ADMINISTRACIÓN (/admin)
// Solo administradores: resumen del sistema, alta y edición de equipos, perfiles de EQ oficiales,
// curvas objetivo, equipos propios repetidos y un explorador para probar cualquier endpoint.
// =========================================================================

import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { Activity, ArrowLeft, Headphones, Zap, Target, FolderHeart, Terminal, Shield, Users, Database, PackagePlus } from 'lucide-react';
import { authService } from '../../services/authService';
import { adminService, type ResumenAdmin } from '../../services/adminService';
import { cn } from '../components/ui/utils';
import { GestorEquipos } from './admin/GestorEquipos';
import { GestorCurvas } from './admin/GestorCurvas';
import { GestorPerfiles } from './admin/GestorPerfiles';
import { ExploradorApi } from './admin/ExploradorApi';
import { EquiposPropiosAdmin } from './admin/EquiposPropiosAdmin';

type Seccion = 'auriculares' | 'fuentes' | 'curvas' | 'perfiles' | 'propios' | 'api';

const SECCIONES: { id: Seccion; label: string; icon: typeof Headphones }[] = [
  { id: 'auriculares', label: 'Auriculares', icon: Headphones },
  { id: 'fuentes', label: 'Fuentes', icon: Zap },
  { id: 'curvas', label: 'Curvas objetivo', icon: Target },
  { id: 'perfiles', label: 'Perfiles oficiales', icon: FolderHeart },
  { id: 'propios', label: 'Equipos propios', icon: PackagePlus },
  { id: 'api', label: 'Explorador de API', icon: Terminal }
];

// Pestañas del panel y el resumen con conteos
export function Admin() {
  const usuario = authService.getUsuarioActual();
  const [searchParams, setSearchParams] = useSearchParams();
  const pedida = searchParams.get('seccion') as Seccion | null;
  const seccion: Seccion = SECCIONES.some(s => s.id === pedida) ? pedida! : 'auriculares';
  const [resumen, setResumen] = useState<ResumenAdmin | null>(null);

  useEffect(() => {
    adminService.resumen().then(setResumen).catch((e: Error) => toast.error(e.message));
  }, [seccion]);

  const tarjetas = resumen ? [
    { label: 'Usuarios', valor: resumen.usuarios, detalle: `${resumen.administradores} admin`, icon: Users },
    { label: 'Auriculares', valor: resumen.auriculares, detalle: `${resumen.mediciones} mediciones`, icon: Headphones },
    { label: 'Fuentes', valor: resumen.fuentes, detalle: `${resumen.curvas_objetivo} curvas objetivo`, icon: Zap },
    { label: 'Perfiles oficiales', valor: resumen.perfiles_oficiales, detalle: `${resumen.perfiles_de_usuarios} de usuarios`, icon: FolderHeart },
    { label: 'Uso', valor: resumen.setups, detalle: `setups • ${resumen.equipos_en_inventarios} en inventarios • ${resumen.equipos_propios ?? 0} propios`, icon: Database }
  ] : [];

  return (
    <div className="min-h-screen bg-[var(--c-bg)]">
      <Toaster position="bottom-right" richColors />

      <header className="px-4 md:px-8 py-4 border-b border-[var(--c-border)] bg-[var(--c-header-bg)] backdrop-blur-md sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <Activity className="w-6 h-6 text-[var(--c-primary)]" />
            <span className="font-extrabold text-xl tracking-tight text-[var(--c-primary)]">MixxMatch</span>
          </Link>
          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[var(--c-secondary-light)] text-[var(--c-secondary-dark)] flex items-center gap-1">
            <Shield className="w-3 h-3" /> Administración
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs font-bold text-[var(--c-text-muted)]">{usuario?.username}</span>
          <Link to="/dashboard" className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-[var(--c-card-bg)] border border-[var(--c-border)] hover:border-[var(--c-primary)] shadow-sm transition-all">
            <ArrowLeft className="w-4 h-4" /> Volver al dashboard
          </Link>
        </div>
      </header>

      <main className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold mb-1">Panel de administración</h1>
          <p className="text-sm text-[var(--c-text-muted)]">
            Catálogo, curvas y perfiles oficiales, más un explorador para usar cualquier endpoint de la API.
            {resumen?.ultima_importacion ? ` Última importación de datos: ${new Date(resumen.ultima_importacion).toLocaleDateString('es-AR')}.` : ''}
          </p>
        </div>

        {tarjetas.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {tarjetas.map(t => (
              <div key={t.label} className="p-4 rounded-[1.5rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--c-text-muted)] flex items-center gap-1.5"><t.icon className="w-3.5 h-3.5" /> {t.label}</p>
                <p className="text-2xl font-black text-[var(--c-text)]">{t.valor}</p>
                <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">{t.detalle}</p>
              </div>
            ))}
          </div>
        )}

        <nav role="tablist" aria-label="Secciones de administración" className="flex gap-2 overflow-x-auto hide-scrollbar py-1">
          {SECCIONES.map(s => (
            <button
              key={s.id}
              role="tab"
              aria-selected={seccion === s.id}
              onClick={() => setSearchParams({ seccion: s.id })}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs transition-all whitespace-nowrap",
                seccion === s.id ? "bg-[var(--c-primary)] text-white shadow-md" : "bg-[var(--c-card-bg)] border border-[var(--c-border)] text-[var(--c-text-muted)] hover:text-[var(--c-text)]"
              )}
            >
              <s.icon className="w-4 h-4" aria-hidden="true" /> {s.label}
            </button>
          ))}
        </nav>

        <motion.div key={seccion} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} role="tabpanel">
          {seccion === 'auriculares' && <GestorEquipos tipo="headphones" />}
          {seccion === 'fuentes' && <GestorEquipos tipo="sources" />}
          {seccion === 'curvas' && <GestorCurvas />}
          {seccion === 'perfiles' && <GestorPerfiles />}
          {seccion === 'propios' && <EquiposPropiosAdmin total={resumen?.equipos_propios ?? 0} />}
          {seccion === 'api' && usuario && <ExploradorApi usuarioId={usuario.id} />}
        </motion.div>
      </main>
    </div>
  );
}
