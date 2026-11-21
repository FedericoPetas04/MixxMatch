// =========================================================================
// MIXXMATCH FRONTEND - PALETA DE COMANDOS: QUÉ SE PUEDE HACER
// Arma la lista de comandos de la paleta (Ctrl+K) según la plataforma y el estado: ir a una sección,
// abrir un ajuste, cambiar el tema, ver un equipo en el catálogo y, en la app de escritorio, manejar
// el EQ del sistema y la mini ventana. También filtra la lista con lo que se escribe. Sin React, para poder testearlo: cada comando describe su
// acción y PaletaComandos.tsx la ejecuta.
// =========================================================================

import { type Plataforma, type EstadoAppEscritorio } from '../plataforma/plataforma';
import { funcionDisponible } from '../plataforma/funciones';
import { SECCIONES, SECCIONES_SIN_AJUSTES, TEMAS, buscarAjustes, enPlataforma, sinTildes } from '../configuracion/definicion';
import { PESTANAS, VISTAS_AJUSTE, pestanaEn } from '../app/pages/dashboard/secciones';

// Otras palabras con las que se encuentra una sección
const PALABRAS_DE_PESTANA: Partial<Record<string, string>> = {
  desktop: 'dac salida audio volumen formato frecuencia bits predeterminada sonido'
};

// Lo que hace un comando
export type Accion =
  | { tipo: 'ir'; a: string }
  | { tipo: 'tema'; tema: string }
  | { tipo: 'encender'; valor: boolean }
  | { tipo: 'perfil'; id: string | null }
  | { tipo: 'mini' }
  | { tipo: 'recomendador' }
  | { tipo: 'archivoEq' };

export type GrupoComando = 'Ir a' | 'EQ del sistema' | 'Acciones' | 'Equipos' | 'Configuración' | 'Tema';

export interface Comando {
  id: string;
  grupo: GrupoComando;
  titulo: string;
  // Texto chico a la derecha (por ejemplo, el atajo)
  detalle?: string;
  // Otras palabras con las que se encuentra
  palabras?: string;
  // Solo aparece cuando se escribe algo (para no llenar la lista inicial)
  soloAlBuscar?: boolean;
  accion: Accion;
}

// Un equipo del catálogo, lo mínimo para la paleta
export interface EquipoParaComando {
  id: string;
  name: string;
  type: 'headphone' | 'source';
}

interface Contexto {
  plataforma: Plataforma;
  // Estado del EQ del sistema (null en la web o mientras carga)
  estado: EstadoAppEscritorio | null;
  // Si la pantalla actual es el dashboard (ahí se abren el Recomendador y los archivos de EQ)
  enDashboard: boolean;
}

// Secciones de la app, en el orden de la navegación
export function destinosDeSecciones(plataforma: Plataforma): { titulo: string; a: string; palabras: string }[] {
  const destinos: { titulo: string; a: string; palabras: string }[] = [];
  for (const pestana of PESTANAS) {
    if (pestana.id === 'ajustar') {
      for (const vista of VISTAS_AJUSTE) {
        if (funcionDisponible(vista.funcion, plataforma)) destinos.push({ titulo: vista.label, a: `/dashboard?tab=ajustar&vista=${vista.id}`, palabras: 'ajustar sonido eq' });
      }
    } else if ((Array.isArray(pestana.funcion) ? pestana.funcion : [pestana.funcion]).some(f => funcionDisponible(f, plataforma))) {
      destinos.push({ titulo: pestanaEn(pestana, plataforma).label, a: `/dashboard?tab=${pestana.id}`, palabras: PALABRAS_DE_PESTANA[pestana.id] ?? '' });
    }
  }
  return destinos;
}

// Todos los comandos que tienen sentido en este momento
export function armarComandos({ plataforma, estado, enDashboard }: Contexto): Comando[] {
  const comandos: Comando[] = [];

  // Ir a cada sección; los primeros nueve llevan su atajo en la app de escritorio
  destinosDeSecciones(plataforma).forEach((destino, i) => {
    comandos.push({
      id: `ir:${destino.a}`,
      grupo: 'Ir a',
      titulo: destino.titulo,
      palabras: `ir sección ${destino.palabras}`,
      detalle: plataforma === 'escritorio' && i < 9 ? `Ctrl+${i + 1}` : undefined,
      accion: { tipo: 'ir', a: destino.a }
    });
  });
  comandos.push({ id: 'ir:configuracion', grupo: 'Ir a', titulo: 'Configuración', palabras: 'ajustes opciones preferencias', detalle: 'Ctrl+,', accion: { tipo: 'ir', a: '/configuracion' } });

  // EQ del sistema (app de escritorio con un motor de EQ)
  if (plataforma === 'escritorio' && estado) {
    const activo = estado.perfiles.find(p => p.id === estado.perfilActivo) ?? null;
    if (activo && estado.apo.disponible) {
      comandos.push({
        id: 'eq:alternar',
        grupo: 'EQ del sistema',
        titulo: estado.encendido ? 'Apagar el EQ (para comparar)' : 'Encender el EQ',
        palabras: 'comparar bypass on off',
        detalle: estado.atajo && estado.atajoRegistrado ? estado.atajo : undefined,
        accion: { tipo: 'encender', valor: !estado.encendido }
      });
      comandos.push({ id: 'eq:quitar', grupo: 'EQ del sistema', titulo: 'Dejar el sistema sin EQ', palabras: 'quitar ninguno', accion: { tipo: 'perfil', id: null } });
    }
    if (estado.apo.disponible) {
      for (const perfil of estado.perfiles) {
        if (perfil.id === estado.perfilActivo) continue;
        comandos.push({ id: `eq:perfil:${perfil.id}`, grupo: 'EQ del sistema', titulo: `Usar «${perfil.nombre}»`, palabras: 'perfil cambiar sonar', accion: { tipo: 'perfil', id: perfil.id } });
      }
    }
    comandos.push({
      id: 'mini',
      grupo: 'Acciones',
      titulo: estado.miniAbierta ? 'Cerrar la mini ventana' : 'Abrir la mini ventana',
      palabras: 'flotante compacta siempre visible',
      accion: { tipo: 'mini' }
    });
  }
  if (enDashboard && funcionDisponible('recomendador', plataforma)) {
    comandos.push({ id: 'recomendador', grupo: 'Acciones', titulo: 'Abrir el Recomendador', palabras: 'recomendar sugerir cadena wizard', accion: { tipo: 'recomendador' } });
  }
  if (enDashboard && funcionDisponible('archivosEq', plataforma)) {
    comandos.push({ id: 'archivo-eq', grupo: 'Acciones', titulo: 'Abrir un archivo de EQ…', palabras: 'importar mixxeq txt equalizer apo autoeq squig', accion: { tipo: 'archivoEq' } });
  }

  // Configuración: cada sección y cada ajuste de la plataforma (Actualizaciones, solo si esta copia de
  // la app las busca)
  const seccionVisible = (id: string) => id !== 'actualizaciones' || estado?.actualizaciones?.disponible === true;
  for (const seccion of [...SECCIONES.filter(s => seccionVisible(s.id) && Object.values(s.ajustes).some(d => enPlataforma(d, plataforma))), ...SECCIONES_SIN_AJUSTES.filter(s => enPlataforma(s, plataforma))]) {
    comandos.push({ id: `config:${seccion.id}`, grupo: 'Configuración', titulo: `Configuración › ${seccion.nombre}`, palabras: 'ajustes', soloAlBuscar: true, accion: { tipo: 'ir', a: `/configuracion?seccion=${seccion.id}` } });
  }
  for (const ajuste of buscarAjustes('', plataforma)) {
    if (ajuste.definicion.tipo === 'texto' || !seccionVisible(ajuste.seccion.id)) continue;
    comandos.push({
      id: `ajuste:${ajuste.ruta}`,
      grupo: 'Configuración',
      titulo: ajuste.definicion.nombre,
      detalle: ajuste.seccion.nombre,
      palabras: `ajuste ${ajuste.definicion.palabras ?? ''}`,
      soloAlBuscar: true,
      accion: { tipo: 'ir', a: `/configuracion?seccion=${ajuste.seccion.id}` }
    });
  }

  // Temas
  for (const tema of TEMAS) {
    comandos.push({ id: `tema:${tema.valor}`, grupo: 'Tema', titulo: `Tema: ${tema.etiqueta}`, palabras: 'color apariencia modo', soloAlBuscar: true, accion: { tipo: 'tema', tema: String(tema.valor) } });
  }

  return comandos;
}

// Comandos para ver equipos en el catálogo (se agregan aparte porque el catálogo se carga al abrir)
export function comandosDeEquipos(equipos: EquipoParaComando[]): Comando[] {
  return equipos.map(e => ({
    id: `equipo:${e.id}`,
    grupo: 'Equipos' as const,
    titulo: e.name,
    detalle: e.type === 'headphone' ? 'Auricular' : 'Fuente',
    palabras: 'catálogo equipo ver',
    soloAlBuscar: true,
    accion: { tipo: 'ir' as const, a: `/dashboard?tab=catalog&buscar=${encodeURIComponent(e.name)}` }
  }));
}

// Máximo de equipos en los resultados, para que la lista siga siendo útil
const MAXIMO_EQUIPOS = 8;

// Comandos que coinciden con lo escrito: todas las palabras tienen que aparecer en el título, el
// detalle, el grupo o las palabras clave. Sin texto, solo los que no son "soloAlBuscar".
export function filtrarComandos(comandos: Comando[], texto: string): Comando[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return comandos.filter(c => !c.soloAlBuscar);
  let equipos = 0;
  return comandos.filter(c => {
    const pajar = sinTildes(`${c.titulo} ${c.detalle ?? ''} ${c.grupo} ${c.palabras ?? ''}`);
    if (!palabras.every(p => pajar.includes(p))) return false;
    if (c.grupo === 'Equipos') return ++equipos <= MAXIMO_EQUIPOS;
    return true;
  });
}
