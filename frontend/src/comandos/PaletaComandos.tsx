// =========================================================================
// MIXXMATCH FRONTEND - PALETA DE COMANDOS (Ctrl+K)
// Ventana de búsqueda para hacer cualquier cosa sin el mouse: ir a una sección o a un ajuste,
// cambiar el tema, ver un equipo en el catálogo y, en la app de escritorio, manejar el EQ del
// sistema. Qué comandos hay lo decide comandos.ts; acá se muestran y se ejecutan.
// Usa cmdk para la lista y el teclado (flechas y Enter); Escape la cierra y, mientras está abierta,
// el foco no sale de ella. Se descarga recién la primera vez que se abre, así no pesa en el arranque.
// =========================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { useLocation, useNavigate } from 'react-router';
import { CornerDownLeft, Search } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../app/components/ui/utils';
import { useFocoAtrapado } from '../app/components/teclado';
import { almacen } from '../configuracion/almacen';
import { plataformaActual, puenteEscritorio } from '../plataforma/plataforma';
import { useEstadoApp } from '../plataforma/useEstadoApp';
import { catalogService } from '../services/catalogService';
import { authService } from '../services/authService';
import { armarComandos, comandosDeEquipos, filtrarComandos, type Accion, type Comando, type EquipoParaComando } from './comandos';

// Evento con el que la paleta le pide al dashboard que abra el Recomendador (lo escucha useDashboard)
const EVENTO_RECOMENDADOR = 'mixxmatch:abrir-recomendador';
// Evento para elegir un archivo de EQ (lo escucha dashboard/AperturaEq.tsx)
const EVENTO_ARCHIVO_EQ = 'mixxmatch:abrir-archivo-eq';

// Orden de los grupos en la lista: los equipos al final, porque son muchos
const ORDEN_GRUPOS: Comando['grupo'][] = ['Ir a', 'EQ del sistema', 'Acciones', 'Configuración', 'Tema', 'Equipos'];

// Equipos del catálogo para buscar (se piden una vez por sesión; sin conexión salen de la copia local)
let equiposCargados: Promise<EquipoParaComando[]> | null = null;
function cargarEquipos(): Promise<EquipoParaComando[]> {
  equiposCargados ??= catalogService.getAllCatalog(authService.getUsuarioActual()?.id || undefined)
    .then(items => items.map(({ id, name, type }) => ({ id, name, type })))
    .catch(() => { equiposCargados = null; return []; });
  return equiposCargados;
}

// La paleta abierta
export default function PaletaComandos({ onCerrar }: { onCerrar: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const estado = useEstadoApp();
  const [texto, setTexto] = useState('');
  const [equipos, setEquipos] = useState<EquipoParaComando[]>([]);
  const caja = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  useFocoAtrapado(true, caja, onCerrar, entrada);
  const plataforma = plataformaActual();
  // El Recomendador vive en el dashboard (en la app, también en Configuración, que usa la misma disposición)
  const enDashboard = pathname.startsWith('/dashboard') || (plataforma === 'escritorio' && pathname.startsWith('/configuracion'));

  useEffect(() => {
    let vigente = true;
    cargarEquipos().then(lista => { if (vigente) setEquipos(lista); });
    return () => { vigente = false; };
  }, []);

  const comandos = useMemo(
    () => [...armarComandos({ plataforma, estado, enDashboard }), ...comandosDeEquipos(equipos)],
    [plataforma, estado, enDashboard, equipos]
  );
  const visibles = filtrarComandos(comandos, texto);
  const grupos = ORDEN_GRUPOS.map(g => ({ grupo: g, items: visibles.filter(c => c.grupo === g) })).filter(g => g.items.length > 0);

  // Ejecuta la acción del comando elegido y cierra la paleta
  const ejecutar = (accion: Accion) => {
    onCerrar();
    const puente = puenteEscritorio();
    const avisarError = (error: unknown) => toast.error(error instanceof Error ? error.message : 'No se pudo hacer');
    switch (accion.tipo) {
      case 'ir': navigate(accion.a); break;
      case 'tema': almacen.cambiar('apariencia.tema', accion.tema).catch(avisarError); break;
      case 'encender': puente?.encenderEq(accion.valor).catch(avisarError); break;
      case 'perfil': puente?.usarPerfilGuardado(accion.id).catch(avisarError); break;
      case 'mini': (estado?.miniAbierta ? puente?.ventana.cerrarMini() : puente?.ventana.abrirMini())?.catch(avisarError); break;
      case 'recomendador': window.dispatchEvent(new CustomEvent(EVENTO_RECOMENDADOR)); break;
      case 'archivoEq': window.dispatchEvent(new CustomEvent(EVENTO_ARCHIVO_EQ)); break;
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center p-4 pt-[12vh] bg-black/50 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <Command
        ref={caja}
        label="Paleta de comandos"
        shouldFilter={false}
        loop
        data-testid="paleta"
        className="w-full max-w-xl rounded-[2rem] bg-[var(--c-bg)] border border-[var(--c-border)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-5 border-b border-[var(--c-border)]">
          <Search className="w-4 h-4 text-[var(--c-text-muted)] shrink-0" aria-hidden="true" />
          <Command.Input
            ref={entrada}
            autoFocus
            value={texto}
            onValueChange={setTexto}
            placeholder="Buscá una sección, un ajuste, un equipo o una acción"
            className="flex-1 py-4 bg-transparent text-sm font-semibold text-[var(--c-text)] outline-none placeholder:text-[var(--c-text-muted)]"
          />
          <kbd className="text-[10px] font-bold text-[var(--c-text-muted)] border border-[var(--c-border)] rounded-md px-1.5 py-0.5">Esc</kbd>
        </div>
        <Command.List className="max-h-[50vh] overflow-y-auto p-2">
          <Command.Empty className="py-8 text-center text-sm font-medium text-[var(--c-text-muted)]">
            No hay nada con ese nombre.
          </Command.Empty>
          {grupos.map(({ grupo, items }) => (
            <Command.Group
              key={grupo}
              heading={grupo}
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-[var(--c-text-muted)]"
            >
              {items.map(comando => (
                <Command.Item
                  key={comando.id}
                  value={comando.id}
                  onSelect={() => ejecutar(comando.accion)}
                  className={cn(
                    'group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-[var(--c-text)] cursor-pointer',
                    'data-[selected=true]:bg-[var(--c-primary-solid)] data-[selected=true]:text-[var(--c-on-primary)]'
                  )}
                >
                  <span className="flex-1 min-w-0 truncate">{comando.titulo}</span>
                  {comando.detalle && (
                    <span className="text-[11px] font-semibold text-[var(--c-text-muted)] group-data-[selected=true]:text-[var(--c-on-primary)] shrink-0">{comando.detalle}</span>
                  )}
                  <CornerDownLeft className="w-3.5 h-3.5 opacity-0 group-data-[selected=true]:opacity-100 shrink-0" aria-hidden="true" />
                </Command.Item>
              ))}
            </Command.Group>
          ))}
        </Command.List>
      </Command>
    </div>
  );
}
