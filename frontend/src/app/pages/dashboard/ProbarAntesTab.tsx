// =========================================================================
// MIXXMATCH FRONTEND - DASHBOARD: PROBÁ ANTES DE COMPRAR
// Ecualiza el auricular del usuario hacia la medición de otro y lo deja escuchar con su música:
// una aproximación de cómo sonaría el otro, sin comprarlo.
// =========================================================================

import React, { useMemo, useState } from 'react';
import { ShoppingBag, ArrowRight, AlertTriangle, Info, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { type Usuario } from '../../../services/authService';
import { type CatalogItem } from '../../../services/catalogService';
import { peqService } from '../../../services/peqService';
import { enGrilla, familiaRig, useMediciones, desvioRms } from './curvas';
import { calcularAutoEq, curvaConEq, OPCIONES_AUTOEQ } from './autoeq';
import { calcularPreamp } from './peq';
import { GraficoResultado } from './ControlesCurvas';
import { EscuchaEq } from './EscuchaEq';
import { ExportPeqPanel } from './PeqComponents';
import { funcionDisponible } from '../../../plataforma/funciones';

interface Props {
  usuario: Usuario | null;
  catalog: CatalogItem[];
  inventory: string[];
  selectedHpId: string;
  selectedSrcId: string;
  onIrAEcualizar: () => void;
}

const selectCls = 'w-full p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-sm font-bold text-[var(--c-text)] outline-none focus:border-[var(--c-primary)] transition-colors cursor-pointer';

// Elegir "el que tenés" y "el que querés probar", ver el EQ y escucharlo
export function ProbarAntesTab({ usuario, catalog, inventory, selectedHpId, selectedSrcId, onIrAEcualizar }: Props) {
  const conMedicion = useMemo(() => catalog.filter(c => c.type === 'headphone' && c.hasMeasurement), [catalog]);
  // Primero los auriculares del inventario: son los que el usuario tiene para escuchar
  const propios = conMedicion.filter(h => inventory.includes(h.id));
  const inicial = conMedicion.some(h => h.id === selectedHpId) ? selectedHpId : propios[0]?.id || '';

  // "El que tenés" es el de la cadena (que llega después que el catálogo) hasta que se elija otro acá
  const [tuyoElegidoId, setTuyoElegidoId] = useState('');
  const tuyoId = tuyoElegidoId || inicial;
  const [otroId, setOtroId] = useState('');
  const [bandasMax, setBandasMax] = useState(10);
  const [guardando, setGuardando] = useState(false);

  const tuyo = catalog.find(c => c.id === tuyoId);
  const otro = catalog.find(c => c.id === otroId);
  const { mediciones: medTuyo, cargando: cargandoTuyo } = useMediciones(tuyoId);
  const { mediciones: medOtro, cargando: cargandoOtro } = useMediciones(otroId);

  const curvaTuyo = useMemo(() => (medTuyo[0] ? enGrilla(medTuyo[0].data) : null), [medTuyo]);
  const curvaOtro = useMemo(() => (medOtro[0] ? enGrilla(medOtro[0].data) : null), [medOtro]);
  const bandas = useMemo(
    () => (curvaTuyo && curvaOtro ? calcularAutoEq(curvaTuyo, curvaOtro, { ...OPCIONES_AUTOEQ, bandas: bandasMax }) : []),
    [curvaTuyo, curvaOtro, bandasMax]
  );
  const conEq = useMemo(() => (curvaTuyo && bandas.length > 0 ? curvaConEq(curvaTuyo, bandas) : curvaTuyo), [curvaTuyo, bandas]);
  const antes = curvaTuyo && curvaOtro ? desvioRms(curvaTuyo, curvaOtro) : null;
  const despues = conEq && curvaOtro ? desvioRms(conEq, curvaOtro) : null;
  const rigsDistintos = !!medTuyo[0] && !!medOtro[0] && familiaRig(medTuyo[0].rig) !== familiaRig(medOtro[0].rig);
  const formasDistintas = !!tuyo && !!otro && (tuyo.headphoneForm === 'in_ear') !== (otro.headphoneForm === 'in_ear');

  const nombrePerfil = `Sonar como ${otro?.name || ''}`.slice(0, 100);

  const guardarPerfil = async () => {
    if (!usuario?.id) { toast.error('Iniciá sesión para guardar el perfil'); return; }
    if (!tuyo || bandas.length === 0) return;
    setGuardando(true);
    try {
      await peqService.crearConfig(String(usuario.id), {
        headphone_id: tuyo.id,
        source_id: selectedSrcId || null,
        config_name: nombrePerfil,
        peq_settings: bandas,
        is_active: false
      });
      toast.success(`Perfil «${nombrePerfil}» guardado en tus perfiles`, { action: { label: 'Abrir', onClick: onIrAEcualizar } });
    } catch (e) {
      toast.error((e as Error).message || 'No se pudo guardar el perfil');
    } finally {
      setGuardando(false);
    }
  };

  if (conMedicion.length < 2) {
    return (
      <div className="p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] text-sm text-[var(--c-text-muted)]">
        Hacen falta al menos dos auriculares con medición para usar esta función.
      </div>
    );
  }

  const opcion = (h: CatalogItem) => <option key={h.id} value={h.id}>{h.name}</option>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[var(--c-text)] mb-1 flex items-center gap-2">
          <ShoppingBag className="w-7 h-7 text-[var(--c-primary)]" /> Probá antes de comprar
        </h1>
        <p className="text-[var(--c-text-muted)] text-sm">
          Ecualizamos tu auricular para que su respuesta en frecuencia se parezca a la de otro y lo escuchás con tu música.
        </p>
      </div>

      <div className="p-6 md:p-8 rounded-[2rem] bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
          <label className="space-y-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
            El auricular que tenés
            <select value={tuyoId} onChange={(e) => setTuyoElegidoId(e.target.value)} className={selectCls}>
              <option value="">Elegí tu auricular...</option>
              {propios.length > 0 && <optgroup label="Mi inventario">{propios.map(opcion)}</optgroup>}
              <optgroup label="Catálogo">{conMedicion.filter(h => !inventory.includes(h.id)).map(opcion)}</optgroup>
            </select>
          </label>
          <ArrowRight className="hidden md:block w-6 h-6 mb-4 text-[var(--c-primary)]" aria-hidden="true" />
          <label className="space-y-2 text-xs font-bold text-[var(--c-text-muted)] uppercase tracking-wider">
            El que querés probar
            <select value={otroId} onChange={(e) => setOtroId(e.target.value)} className={selectCls}>
              <option value="">Elegí un auricular...</option>
              {conMedicion.filter(h => h.id !== tuyoId).map(opcion)}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--c-text-muted)]">
            Filtros del EQ
            <select
              value={bandasMax}
              onChange={(e) => setBandasMax(Number(e.target.value))}
              className="p-2 rounded-xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-primary)] cursor-pointer"
            >
              {[5, 8, 10, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {(cargandoTuyo || cargandoOtro) && <Loader2 className="w-4 h-4 animate-spin text-[var(--c-primary)]" />}
        </div>

        {curvaTuyo && curvaOtro ? (
          <>
            <GraficoResultado
              original={curvaTuyo}
              conEq={conEq}
              referencia={curvaOtro}
              etiquetaOriginal={`Tu ${tuyo?.name}`}
              etiquetaConEq={`Tu ${tuyo?.name} con EQ`}
              etiquetaReferencia={otro?.name || 'Referencia'}
              alto="h-72"
            />
            {antes !== null && despues !== null && (
              <p className="text-xs font-bold text-[var(--c-text-muted)]">
                Diferencia con {otro?.name} (20 Hz–10 kHz): {antes.toFixed(1)} dB →{' '}
                <span className="text-emerald-600 dark:text-emerald-400">{despues.toFixed(1)} dB con el EQ</span>
                {' '}• {bandas.length} filtros • preamp {calcularPreamp(bandas).toFixed(1)} dB.
              </p>
            )}
          </>
        ) : (
          <p className="text-xs font-semibold text-[var(--c-text-muted)] p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
            Elegí los dos auriculares para calcular el EQ.
          </p>
        )}

        {(rigsDistintos || formasDistintas) && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 font-semibold flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {formasDistintas ? 'Uno es IEM y el otro no: el aislamiento, la escena y la forma de calzar son muy distintos. ' : ''}
              {rigsDistintos ? `Las mediciones son de equipos distintos (${medTuyo[0]?.rig || 's/d'} y ${medOtro[0]?.rig || 's/d'}): los agudos pueden no ser comparables.` : ''}
            </span>
          </div>
        )}

        <div className="p-3 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)] text-[11px] text-[var(--c-text-muted)] font-semibold flex gap-2">
          <Info className="w-4 h-4 shrink-0 text-[var(--c-primary)]" />
          Es una aproximación: el EQ iguala la respuesta en frecuencia medida, no la escena, la distorsión, el aislamiento ni cómo calza en tu oreja.
          Cuanto más bajo el desvío final, más fiel la imitación.
        </div>
      </div>

      {bandas.length > 0 && (
        <>
          {funcionDisponible('escuchaEq') && (
            <EscuchaEq
              bandas={bandas}
              titulo={`Escuchá tu ${tuyo?.name} como ${otro?.name}`}
              descripcion="Usá tu auricular y elegí un tema que conozcas bien."
            />
          )}
          <div className="flex flex-col md:flex-row gap-3">
            <button
              onClick={guardarPerfil}
              disabled={guardando}
              className="flex-1 py-3 rounded-2xl text-xs font-extrabold bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:bg-[var(--c-primary-solid)] hover:text-[var(--c-on-primary)] transition-all shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" /> Guardar como perfil «{nombrePerfil}»
            </button>
          </div>
          <ExportPeqPanel nombre={nombrePerfil} bandas={bandas} />
        </>
      )}
    </div>
  );
}
