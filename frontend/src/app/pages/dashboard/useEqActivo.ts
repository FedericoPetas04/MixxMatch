// =========================================================================
// MIXXMATCH FRONTEND - EQ ACTIVO DE LA CUENTA
// El perfil de EQ que el usuario tiene activo para un auricular, con su preamp. Un preamp negativo
// pide más potencia: por eso lo cuentan el diagnóstico de la cadena (barra lateral) y la calculadora
// de Sinergia. Se vuelve a leer cuando se crea, cambia o borra un perfil en cualquier sección.
// =========================================================================

import { useEffect, useMemo, useState } from 'react';
import { EVENTO_PERFILES, peqService, type CustomConfigDB } from '../../../services/peqService';
import { calcularPreamp } from './peq';

// Nombre del perfil activo y su preamp en dB (negativo o 0)
export interface EqActivo {
  nombre: string;
  preampDb: number;
}

// EQ activo para el auricular, o null si no hay (o si no hay sesión)
export function useEqActivo(usuarioId: string, hpId: string): EqActivo | null {
  const [activos, setActivos] = useState<CustomConfigDB[]>([]);

  useEffect(() => {
    setActivos([]);
    if (!usuarioId) return;
    let vigente = true;
    const leer = () => {
      peqService.getCustomConfigs(usuarioId)
        .then(perfiles => { if (vigente) setActivos(perfiles.filter(p => p.is_active)); })
        .catch(() => { /* sin perfiles: se calcula sin preamp */ });
    };
    leer();
    window.addEventListener(EVENTO_PERFILES, leer);
    return () => { vigente = false; window.removeEventListener(EVENTO_PERFILES, leer); };
  }, [usuarioId]);

  return useMemo(() => {
    const perfil = activos.find(p => p.headphone_id === hpId);
    return perfil ? { nombre: perfil.config_name, preampDb: calcularPreamp(perfil.peq_settings) } : null;
  }, [activos, hpId]);
}
