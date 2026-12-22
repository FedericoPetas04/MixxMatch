// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - INICIO: QUÉ MOSTRAR
// A partir del estado que manda la app de escritorio, arma lo que muestra la pantalla de Inicio:
// los chequeos de Equalizer APO, los pasos que faltan para que el EQ suene, los últimos perfiles
// aplicados y el texto del preamp. Sin React, para poder testearlo.
// =========================================================================

import { type EstadoAppEscritorio, type PerfilGuardado } from '../plataforma/plataforma';
import { type EstadoConexion } from '../services/conexion';

// Un chequeo de Equalizer APO: bien (true), falta (false) o no se sabe (null)
export interface ChequeoApo {
  id: 'instalado' | 'salida' | 'incluido' | 'solo';
  texto: string;
  ok: boolean | null;
}

// Si en la configuración de Equalizer APO hay algo más que se sume al perfil de MixxMatch
function chequeoSolo(apo: EstadoAppEscritorio['apo']): ChequeoApo {
  const otras = apo.otrasLineas?.length ?? 0;
  if (otras > 0) {
    return { id: 'solo', ok: false, texto: `Su configuración tiene ${otras === 1 ? 'otra instrucción activa que se suma' : `${otras} instrucciones activas más que se suman`} a tu perfil: revisalas en EQ del sistema` };
  }
  if (apo.ejemploDeFabrica) {
    return { id: 'solo', ok: null, texto: 'Trae un ejemplo activo que baja 6 dB y realza los graves: MixxMatch lo desactiva al aplicar el primer EQ' };
  }
  if (apo.ejemploDesactivado) return { id: 'solo', ok: true, texto: 'El ejemplo que trae quedó desactivado: suena solo tu perfil' };
  return { id: 'solo', ok: true, texto: 'No tiene otros filtros que se sumen a tu perfil' };
}

// Los chequeos de Equalizer APO: instalado en la PC, puesto en la salida actual, incluido en su
// configuración y, si está instalado, que nada más se sume al perfil
export function chequeosApo(estado: EstadoAppEscritorio): ChequeoApo[] {
  const instalado = estado.apo.disponible;
  const salida = estado.salidaActual;

  let enSalida: ChequeoApo;
  if (!instalado) enSalida = { id: 'salida', ok: false, texto: 'Sin Equalizer APO no se puede saber si está en tu salida de audio' };
  else if (!salida) enSalida = { id: 'salida', ok: null, texto: 'Todavía no se detectó la salida de audio' };
  else if (salida.apo === true) enSalida = { id: 'salida', ok: true, texto: `Está puesto en «${salida.nombre}»` };
  else if (salida.apo === false) enSalida = { id: 'salida', ok: false, texto: `No está puesto en «${salida.nombre}»: el EQ no se escucha en esa salida` };
  else enSalida = { id: 'salida', ok: null, texto: `No se puede saber si está puesto en «${salida.nombre}»` };

  let incluido: ChequeoApo;
  if (!instalado) incluido = { id: 'incluido', ok: false, texto: 'MixxMatch todavía no está en su configuración' };
  else if (estado.apo.incluido) incluido = { id: 'incluido', ok: true, texto: 'MixxMatch está incluido en su configuración' };
  else incluido = { id: 'incluido', ok: null, texto: 'MixxMatch se agrega a su configuración al aplicar el primer EQ' };

  return [
    { id: 'instalado', ok: instalado, texto: instalado ? 'Instalado en esta PC' : 'No está instalado en esta PC' },
    enSalida,
    incluido,
    ...(instalado ? [chequeoSolo(estado.apo)] : [])
  ];
}

// A dónde lleva la acción de un paso pendiente
export type DestinoPaso = 'descargar-apo' | 'ecualizar' | 'acceso';

// Un paso que falta para terminar de dejar la app andando
export interface PasoPendiente {
  id: 'instalar-apo' | 'apo-en-salida' | 'primer-perfil' | 'cuenta';
  titulo: string;
  detalle: string;
  accion?: { texto: string; destino: DestinoPaso };
}

/**
 * Pasos que faltan, en el orden en que conviene hacerlos.
 *  estado:     estado del EQ del sistema
 *  conSesion:  si hay una cuenta iniciada
 *  conexion:   si el servidor responde (sin conexión no se propone iniciar sesión)
 */
export function pasosPendientes(estado: EstadoAppEscritorio, conSesion: boolean, conexion: EstadoConexion): PasoPendiente[] {
  const pasos: PasoPendiente[] = [];

  if (!estado.apo.disponible) {
    pasos.push({
      id: 'instalar-apo',
      titulo: 'Instalá Equalizer APO',
      detalle: 'Es el programa gratuito que aplica el EQ a todo el audio de Windows. Al instalarlo, elegí tu salida de audio en su Configurator y reiniciá la PC.',
      accion: { texto: 'Ir a la descarga', destino: 'descargar-apo' }
    });
  } else if (estado.salidaActual?.apo === false) {
    pasos.push({
      id: 'apo-en-salida',
      titulo: 'Agregá tu salida en Equalizer APO',
      detalle: `Abrí el Configurator de Equalizer APO, tildá «${estado.salidaActual.nombre}» y reiniciá la PC. Hasta entonces el EQ no se escucha en esa salida.`
    });
  }

  if (estado.perfiles.length === 0) {
    pasos.push({
      id: 'primer-perfil',
      titulo: 'Aplicá tu primer EQ',
      detalle: 'Elegí tu auricular en Ecualizar, armá o calculá un perfil y tocá «Aplicar al sistema». Queda guardado en la app.',
      accion: { texto: 'Ir a Ecualizar', destino: 'ecualizar' }
    });
  }

  if (!conSesion && conexion !== 'sin-conexion') {
    pasos.push({
      id: 'cuenta',
      titulo: 'Iniciá sesión (opcional)',
      detalle: 'Con una cuenta guardás tu inventario, tus setups y tus perfiles propios. El EQ del sistema funciona igual sin cuenta.',
      accion: { texto: 'Iniciar sesión', destino: 'acceso' }
    });
  }

  return pasos;
}

// Los perfiles aplicados más recientemente, con el que suena siempre primero
export function ultimosPerfiles(estado: EstadoAppEscritorio, cantidad = 4): PerfilGuardado[] {
  const fecha = (p: PerfilGuardado) => Date.parse(p.actualizado) || 0;
  return [...estado.perfiles]
    .sort((a, b) => Number(b.id === estado.perfilActivo) - Number(a.id === estado.perfilActivo) || fecha(b) - fecha(a))
    .slice(0, Math.max(0, cantidad));
}

// Preamp para mostrar: "-6,2 dB", "0 dB" o "+1,5 dB"
export function textoPreamp(db: number): string {
  const redondeado = Math.round(db * 10) / 10;
  const numero = Math.abs(redondeado).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  return `${redondeado > 0 ? '+' : redondeado < 0 ? '-' : ''}${numero} dB`;
}

// Página oficial de Equalizer APO (se abre en el navegador del sistema)
export const DESCARGA_APO = 'https://equalizerapo.com/';
