// =========================================================================
// MIXXMATCH FRONTEND - ADMIN: EXPLORADOR DE LA API
// Ejecuta cualquier endpoint con la sesión del administrador y muestra la respuesta.
// =========================================================================

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Terminal, Play, Loader2 } from 'lucide-react';
import { adminService, type Metodo, type RespuestaCruda } from '../../../services/adminService';
import { cn } from '../../components/ui/utils';
import { BOTON_PRIMARIO, CLASE_INPUT, CLASE_LABEL, Tarjeta, Titulo } from './ui';

interface Endpoint {
  metodo: Metodo;
  ruta: string;
  descripcion: string;
  permiso: 'público' | 'sesión' | 'dueño' | 'admin';
  // Dónde se usa en la interfaz (vacío: solo se puede usar desde acá)
  usadoEn?: string;
  cuerpo?: unknown;
}

// Endpoints que se pueden probar, con el permiso que piden y dónde los usa la app
const ENDPOINTS: Endpoint[] = [
  { metodo: 'GET', ruta: '/health', descripcion: 'Estado de la API y de la base', permiso: 'público' },
  { metodo: 'GET', ruta: '/admin/resumen', descripcion: 'Conteos generales', permiso: 'admin', usadoEn: 'Panel de administración' },
  { metodo: 'GET', ruta: '/admin/equipos-propios-repetidos', descripcion: 'Equipos propios que cargaron varios usuarios', permiso: 'admin', usadoEn: 'Admin › Equipos propios' },
  { metodo: 'GET', ruta: '/fuentes-datos', descripcion: 'Fuentes de datos y licencias', permiso: 'público', usadoEn: 'Catálogo' },
  { metodo: 'GET', ruta: '/headphones', descripcion: 'Lista de auriculares (acepta ?form_factor=, ?acoustic_design=, ?con_medicion=true)', permiso: 'público', usadoEn: 'Catálogo' },
  { metodo: 'GET', ruta: '/headphones/:id', descripcion: 'Ficha completa de un auricular', permiso: 'público', usadoEn: 'Ficha del catálogo, admin' },
  { metodo: 'GET', ruta: '/headphones/:id/fr-measurements', descripcion: 'Mediciones FR de un auricular', permiso: 'público', usadoEn: 'Ajustar sonido' },
  { metodo: 'POST', ruta: '/headphones', descripcion: 'Crear auricular', permiso: 'admin', usadoEn: 'Admin › Auriculares', cuerpo: { brand: 'Marca', model: 'Modelo', impedance_ohms: 32, sensitivity_db_mw: 100 } },
  { metodo: 'PUT', ruta: '/headphones/:id', descripcion: 'Editar auricular', permiso: 'admin', usadoEn: 'Admin › Auriculares', cuerpo: { sound_signature: 'neutro' } },
  { metodo: 'DELETE', ruta: '/headphones/:id', descripcion: 'Borrar auricular', permiso: 'admin', usadoEn: 'Admin › Auriculares' },
  { metodo: 'GET', ruta: '/sources', descripcion: 'Lista de fuentes (acepta ?type=, ?form_factor=)', permiso: 'público', usadoEn: 'Catálogo' },
  { metodo: 'GET', ruta: '/sources/:id', descripcion: 'Ficha completa de una fuente', permiso: 'público', usadoEn: 'Ficha del catálogo, admin' },
  { metodo: 'POST', ruta: '/sources', descripcion: 'Crear fuente', permiso: 'admin', usadoEn: 'Admin › Fuentes', cuerpo: { brand: 'Marca', model: 'Modelo', type: 'DAC/Amp', form_factor: 'dongle', power_output_mw: { '32': 100 } } },
  { metodo: 'PUT', ruta: '/sources/:id', descripcion: 'Editar fuente', permiso: 'admin', usadoEn: 'Admin › Fuentes', cuerpo: { output_noise_uv: 1.5 } },
  { metodo: 'DELETE', ruta: '/sources/:id', descripcion: 'Borrar fuente', permiso: 'admin', usadoEn: 'Admin › Fuentes' },
  { metodo: 'GET', ruta: '/target-curves', descripcion: 'Curvas objetivo', permiso: 'público', usadoEn: 'Ajustar sonido' },
  { metodo: 'GET', ruta: '/target-curves/:id', descripcion: 'Curva objetivo con sus puntos', permiso: 'público', usadoEn: 'Ajustar sonido, admin' },
  { metodo: 'POST', ruta: '/target-curves', descripcion: 'Crear curva objetivo', permiso: 'admin', usadoEn: 'Admin › Curvas objetivo', cuerpo: { name: 'Mi target', applies_to: 'over_ear', curve_data: { freq: [20, 1000, 20000], db: [5, 0, -5] } } },
  { metodo: 'GET', ruta: '/headphones/:headphoneId/dsp-profiles', descripcion: 'Perfiles oficiales de un auricular', permiso: 'público', usadoEn: 'Ajustar sonido › Ecualizar' },
  { metodo: 'GET', ruta: '/headphones/:headphoneId/dsp-profiles/:id', descripcion: 'Un perfil oficial con sus bandas', permiso: 'público', usadoEn: 'Admin › Perfiles oficiales' },
  { metodo: 'POST', ruta: '/headphones/:headphoneId/dsp-profiles', descripcion: 'Crear perfil oficial', permiso: 'admin', usadoEn: 'Admin › Perfiles oficiales', cuerpo: { peq_parameters: [{ band: 1, type: 'Peak', frequency: 1000, gain: -2, q_factor: 1 }], is_official: true } },
  { metodo: 'PUT', ruta: '/headphones/:headphoneId/dsp-profiles/:id', descripcion: 'Editar perfil oficial', permiso: 'admin', usadoEn: 'Admin › Perfiles oficiales', cuerpo: { details: 'Revisado' } },
  { metodo: 'DELETE', ruta: '/headphones/:headphoneId/dsp-profiles/:id', descripcion: 'Borrar perfil oficial', permiso: 'admin', usadoEn: 'Admin › Perfiles oficiales' },
  { metodo: 'POST', ruta: '/headphones/:headphoneId/dsp-profiles/:id/clone', descripcion: 'Clonar un perfil oficial como propio', permiso: 'sesión', usadoEn: 'Ajustar sonido › Ecualizar' },
  { metodo: 'POST', ruta: '/usuarios/forgot-password', descripcion: 'Pedir el link de recuperación (responde igual exista o no la cuenta)', permiso: 'público', usadoEn: 'Acceso', cuerpo: { email: 'usuario@ejemplo.com' } },
  { metodo: 'POST', ruta: '/usuarios/reset-password', descripcion: 'Contraseña nueva con el token del email', permiso: 'público', usadoEn: 'Restablecer contraseña', cuerpo: { token: '…', password: 'nueva-contraseña' } },
  { metodo: 'GET', ruta: '/usuarios/profile/:id', descripcion: 'Perfil de un usuario', permiso: 'dueño', usadoEn: 'Mi cuenta, Recomendador' },
  { metodo: 'PUT', ruta: '/usuarios/update-preferences/:id', descripcion: 'Preferencias (parcial)', permiso: 'dueño', usadoEn: 'Mi cuenta, Recomendador', cuerpo: { environment: 'home_office' } },
  { metodo: 'GET', ruta: '/usuarios/setup/:id', descripcion: 'Setup activo de un usuario (resumen)', permiso: 'dueño' },
  { metodo: 'POST', ruta: '/usuarios/change-password', descripcion: 'Cambiar la contraseña propia (cierra las demás sesiones)', permiso: 'sesión', usadoEn: 'Mi cuenta' },
  { metodo: 'DELETE', ruta: '/usuarios/delete-account/:id', descripcion: 'Borrar una cuenta', permiso: 'dueño', usadoEn: 'Mi cuenta' },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/setups', descripcion: 'Setups de un usuario', permiso: 'dueño', usadoEn: 'Dashboard' },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/setups/:id', descripcion: 'Un setup', permiso: 'dueño' },
  { metodo: 'DELETE', ruta: '/usuarios/:usuarioId/setups/:id', descripcion: 'Borrar un setup', permiso: 'dueño' },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/custom-configs', descripcion: 'Perfiles de EQ de un usuario', permiso: 'dueño', usadoEn: 'Ajustar sonido › Ecualizar' },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/custom-configs/:id', descripcion: 'Un perfil de EQ de usuario', permiso: 'dueño' },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/equipos', descripcion: 'Equipos propios de un usuario', permiso: 'dueño', usadoEn: 'Catálogo' },
  { metodo: 'POST', ruta: '/usuarios/:usuarioId/equipos', descripcion: 'Cargar un equipo propio', permiso: 'dueño', usadoEn: 'Catálogo', cuerpo: { tipo: 'headphone', brand: 'Marca', model: 'Modelo', form_factor: 'over_ear', impedance_ohms: 32 } },
  { metodo: 'GET', ruta: '/usuarios/:usuarioId/inventario', descripcion: 'Inventario de un usuario', permiso: 'dueño', usadoEn: 'Dashboard' },
  { metodo: 'PUT', ruta: '/usuarios/:usuarioId/inventario/:id', descripcion: 'Notas de un equipo del inventario', permiso: 'dueño', cuerpo: { notas: 'Comprado usado' } }
];

// Color de la etiqueta de cada método HTTP
const COLOR_METODO: Record<Metodo, string> = {
  GET: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  POST: 'bg-sky-50 text-sky-700 border-sky-200',
  PUT: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  DELETE: 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
};

// Lista de endpoints, editor del pedido y respuesta
export function ExploradorApi({ usuarioId }: { usuarioId: string }) {
  const [metodo, setMetodo] = useState<Metodo>('GET');
  const [ruta, setRuta] = useState('/health');
  const [cuerpo, setCuerpo] = useState('');
  const [conSesion, setConSesion] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [respuesta, setRespuesta] = useState<RespuestaCruda | null>(null);
  const [soloSinUso, setSoloSinUso] = useState(false);

  const usar = (e: Endpoint) => {
    setMetodo(e.metodo);
    // Los :usuarioId y :id de la cuenta propia se completan solos
    setRuta(e.ruta.replace(':usuarioId', usuarioId).replace('/usuarios/profile/:id', `/usuarios/profile/${usuarioId}`)
      .replace('/update-preferences/:id', `/update-preferences/${usuarioId}`).replace('/usuarios/setup/:id', `/usuarios/setup/${usuarioId}`));
    setCuerpo(e.cuerpo ? JSON.stringify(e.cuerpo, null, 2) : '');
    setRespuesta(null);
  };

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (/:\w+/.test(ruta)) { toast.error('Reemplazá los parámetros de la ruta (:id, :headphoneId…) por valores reales'); return; }
    let body: unknown;
    if (cuerpo.trim() && metodo !== 'GET') {
      try { body = JSON.parse(cuerpo); } catch { toast.error('El cuerpo no es un JSON válido'); return; }
    }
    if (metodo === 'DELETE' && ruta.includes('/delete-account/')) {
      toast.error('Para borrar cuentas usá "Mi cuenta": desde acá podrías borrar la tuya sin querer.');
      return;
    }
    setEnviando(true);
    try {
      setRespuesta(await adminService.pedirCrudo(metodo, ruta, body, conSesion));
    } catch {
      toast.error('No se pudo conectar con la API');
    } finally {
      setEnviando(false);
    }
  };

  const texto = respuesta ? (typeof respuesta.data === 'string' ? respuesta.data : JSON.stringify(respuesta.data, null, 2)) : '';
  const lista = ENDPOINTS.filter(e => !soloSinUso || !e.usadoEn);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.1fr] gap-6">
      <Tarjeta className="space-y-3">
        <Titulo icono={Terminal} extra={
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
            <input type="checkbox" checked={soloSinUso} onChange={(e) => setSoloSinUso(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
            Solo sin interfaz
          </label>
        }>
          Endpoints ({lista.length})
        </Titulo>
        <ul className="space-y-1 max-h-[60vh] overflow-y-auto pr-1">
          {lista.map(e => (
            <li key={`${e.metodo} ${e.ruta}`}>
              <button onClick={() => usar(e)} className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--c-card-bg-hover)] transition-colors space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-black border', COLOR_METODO[e.metodo])}>{e.metodo}</span>
                  <span className="text-xs font-mono font-bold truncate">{e.ruta}</span>
                </div>
                <p className="text-[10px] font-semibold text-[var(--c-text-muted)]">
                  {e.descripcion} • {e.permiso}{e.usadoEn ? ` • usado en: ${e.usadoEn}` : ' • sin interfaz'}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <div className="space-y-6">
        <Tarjeta>
          <form onSubmit={enviar} className="space-y-4">
            <Titulo icono={Play}>Probar un endpoint</Titulo>
            <div className="flex gap-2">
              <select aria-label="Método" value={metodo} onChange={(e) => setMetodo(e.target.value as Metodo)} className={cn(CLASE_INPUT, 'w-28 cursor-pointer font-bold')}>
                {(['GET', 'POST', 'PUT', 'DELETE'] as Metodo[]).map(m => <option key={m}>{m}</option>)}
              </select>
              <input aria-label="Ruta" value={ruta} onChange={(e) => setRuta(e.target.value)} className={cn(CLASE_INPUT, 'font-mono text-xs')} />
            </div>
            {metodo !== 'GET' && (
              <div>
                <label htmlFor="explorador-cuerpo" className={CLASE_LABEL}>Cuerpo (JSON)</label>
                <textarea id="explorador-cuerpo" rows={7} value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} className={cn(CLASE_INPUT, 'font-mono text-xs')} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                <input type="checkbox" checked={conSesion} onChange={(e) => setConSesion(e.target.checked)} className="accent-[var(--c-primary)] w-4 h-4" />
                Enviar con mi sesión de administrador
              </label>
              <button type="submit" disabled={enviando} className={BOTON_PRIMARIO}>
                {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Ejecutar
              </button>
            </div>
            {metodo !== 'GET' && (
              <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">Los POST, PUT y DELETE cambian datos reales de la base.</p>
            )}
          </form>
        </Tarjeta>

        {respuesta && (
          <Tarjeta className="space-y-3">
            <div className="flex items-center gap-3 text-xs font-bold">
              <span className={cn('px-2.5 py-1 rounded-full border', respuesta.ok ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30')}>
                {respuesta.status}
              </span>
              <span className="text-[var(--c-text-muted)]">{respuesta.ms} ms</span>
            </div>
            <pre className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] font-mono overflow-auto max-h-[50vh] whitespace-pre-wrap break-all">
              {texto.length > 20000 ? `${texto.slice(0, 20000)}\n… (respuesta recortada: ${texto.length} caracteres)` : texto}
            </pre>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
