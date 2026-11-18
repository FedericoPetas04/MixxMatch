// =========================================================================
// MIXXMATCH FRONTEND - CONFIGURACIÓN: ALMACÉN DE LOS AJUSTES
// Guarda y avisa los ajustes de la app, con la misma interfaz en las dos plataformas:
//  - Web: viven en el almacenamiento local del navegador y se validan acá (definicion.ts).
//  - App de escritorio: viven en el archivo de ajustes de la app; cada cambio pasa por el puente
//    nativo, que lo valida y lo aplica. En el almacenamiento local queda una copia para abrir ya con
//    el tema correcto, sin esperar a la app.
// Los cambios se aplican al instante: quien usa usePreferencia se vuelve a dibujar solo.
// =========================================================================

import { plataformaActual, puenteEscritorio, type Plataforma, type PuenteEscritorio } from '../plataforma/plataforma';
import { SECCIONES, definicionDe, enPlataforma, limpiar, normalizar, type Preferencias, type Valor } from './definicion';
import { revisarAtajo } from './atajos';

// Dónde se guardan en el navegador, y la clave del tema de versiones anteriores
export const CLAVE_AJUSTES = 'mixxmatch_preferencias';
const CLAVE_TEMA_VIEJA = 'mixxmatch_tema';
// Tope del archivo de ajustes que se puede importar
const MAXIMO_IMPORTAR_BYTES = 256 * 1024;

// Lo mínimo del almacenamiento del navegador que se usa (para poder testear)
export interface Deposito {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

// Archivo de respaldo de los ajustes (el mismo formato en la web y en la app)
export interface RespaldoAjustes {
  app: 'MixxMatch';
  tipo: 'preferencias';
  version: 1;
  exportado: string;
  preferencias: Preferencias;
}

export interface AlmacenAjustes {
  // Todos los ajustes (la misma referencia mientras no cambien)
  leer(): Preferencias;
  // Valor de un ajuste ("seccion.clave"); undefined si no existe en esta plataforma
  valor(ruta: string): Valor | undefined;
  suscribir(avisar: () => void): () => void;
  // Cambia un ajuste; si el valor no sirve, la promesa falla con el motivo
  cambiar(ruta: string, valor: Valor): Promise<void>;
  // Vuelve una sección (o todas) a los valores iniciales
  restablecer(seccion?: string): Promise<void>;
  // Contenido del archivo de respaldo
  respaldo(): RespaldoAjustes;
  // Trae los ajustes de un respaldo: cambia los que vienen con un valor válido y deja los demás
  importar(contenido: unknown): Promise<void>;
}

// Lee un JSON del depósito sin fallar
function leerJson(deposito: Deposito | null, clave: string): unknown {
  try {
    const texto = deposito?.getItem(clave);
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

// Revisa que un archivo importado sea un respaldo de ajustes y devuelve sus preferencias
export function preferenciasDeRespaldo(contenido: unknown): Record<string, unknown> {
  const c = contenido as Partial<RespaldoAjustes> | null;
  if (!c || typeof c !== 'object' || c.app !== 'MixxMatch' || c.tipo !== 'preferencias' || !c.preferencias || typeof c.preferencias !== 'object' || Array.isArray(c.preferencias)) {
    throw new Error('Ese archivo no es un respaldo de ajustes de MixxMatch.');
  }
  return c.preferencias as Record<string, unknown>;
}

/**
 * Crea el almacén.
 *  plataforma: 'web' o 'escritorio'
 *  deposito:   almacenamiento local del navegador (null si no se puede usar)
 *  puente:     puente nativo de la app de escritorio (null en la web)
 */
export function crearAlmacen({ plataforma, deposito, puente }: { plataforma: Plataforma; deposito: Deposito | null; puente: PuenteEscritorio | null }): AlmacenAjustes {
  const guardado = leerJson(deposito, CLAVE_AJUSTES);
  let actuales = normalizar(guardado, plataforma);
  const oyentes = new Set<() => void>();

  // Guarda la copia en el navegador (en la web es el único lugar donde están)
  const persistir = () => {
    try {
      deposito?.setItem(CLAVE_AJUSTES, JSON.stringify(actuales));
    } catch {
      // Sin almacenamiento: los ajustes duran lo que la pestaña
    }
  };

  // Pasa a los ajustes nuevos y avisa, si algo cambió
  const fijar = (nuevos: Preferencias) => {
    if (JSON.stringify(nuevos) === JSON.stringify(actuales)) return;
    actuales = nuevos;
    persistir();
    for (const avisar of oyentes) avisar();
  };

  // Ajustes actuales con los cambios de un respaldo (solo lo que trae un valor válido)
  const conRespaldo = (traidas: Record<string, unknown>): Preferencias => {
    const mezcla: Preferencias = structuredClone(actuales);
    for (const seccion of SECCIONES) {
      const deSeccion = Object.hasOwn(traidas, seccion.id) ? traidas[seccion.id] : null;
      if (!deSeccion || typeof deSeccion !== 'object') continue;
      for (const [clave, definicion] of Object.entries(seccion.ajustes)) {
        if (!enPlataforma(definicion, plataforma) || !Object.hasOwn(deSeccion, clave)) continue;
        const limpio = limpiar(definicion, (deSeccion as Record<string, unknown>)[clave]);
        if (limpio !== undefined) mezcla[seccion.id][clave] = limpio;
      }
    }
    return mezcla;
  };

  // El tema elegido en versiones anteriores pasa a los ajustes una sola vez
  const temaViejo = (() => {
    try {
      const tema = deposito?.getItem(CLAVE_TEMA_VIEJA) ?? null;
      if (tema !== null) deposito?.removeItem(CLAVE_TEMA_VIEJA);
      return tema;
    } catch {
      return null;
    }
  })();
  const definicionTema = definicionDe('apariencia.tema');
  const migrarTema = temaViejo !== null && definicionTema !== null && limpiar(definicionTema, temaViejo) !== undefined;
  if (migrarTema && guardado === null) {
    actuales = { ...actuales, apariencia: { ...actuales.apariencia, tema: temaViejo } };
    persistir();
  }

  if (puente) {
    // En la app manda lo que tiene guardado el proceso principal
    const sincronizar = (deLaApp: unknown) => fijar(normalizar(deLaApp, plataforma));
    puente.preferencias.alCambiar(sincronizar);
    puente.preferencias.leer()
      .then(async deLaApp => {
        const enLaApp = normalizar(deLaApp, plataforma);
        if (migrarTema && enLaApp.apariencia.tema === definicionTema.inicial) {
          await puente.preferencias.cambiar('apariencia.tema', temaViejo).catch(() => {});
          return sincronizar(await puente.preferencias.leer());
        }
        sincronizar(deLaApp);
      })
      .catch(() => {});
  }

  return {
    leer: () => actuales,

    valor(ruta) {
      const [seccion, clave] = ruta.split('.');
      return actuales[seccion]?.[clave];
    },

    suscribir(avisar) {
      oyentes.add(avisar);
      return () => { oyentes.delete(avisar); };
    },

    async cambiar(ruta, valor) {
      const definicion = definicionDe(ruta);
      if (!definicion || !enPlataforma(definicion, plataforma)) throw new Error('Ese ajuste no existe.');
      if (puente) {
        await puente.preferencias.cambiar(ruta, valor);
        fijar(normalizar(await puente.preferencias.leer(), plataforma));
        return;
      }
      const limpio = limpiar(definicion, valor);
      if (limpio === undefined) {
        throw new Error((definicion.tipo === 'atajo' && revisarAtajo(valor).motivo) || 'Ese valor no sirve para este ajuste.');
      }
      const [seccion, clave] = ruta.split('.');
      fijar({ ...actuales, [seccion]: { ...actuales[seccion], [clave]: limpio } });
    },

    async restablecer(seccion) {
      if (seccion !== undefined && !SECCIONES.some(s => s.id === seccion)) throw new Error('Esa sección no existe.');
      if (puente) {
        await puente.preferencias.restablecer(seccion);
        fijar(normalizar(await puente.preferencias.leer(), plataforma));
        return;
      }
      const deFabrica = normalizar(null, plataforma);
      fijar(seccion ? { ...actuales, ...(deFabrica[seccion] ? { [seccion]: deFabrica[seccion] } : {}) } : deFabrica);
    },

    respaldo: () => ({ app: 'MixxMatch', tipo: 'preferencias', version: 1, exportado: new Date().toISOString(), preferencias: structuredClone(actuales) }),

    async importar(contenido) {
      fijar(conRespaldo(preferenciasDeRespaldo(contenido)));
    }
  };
}

// Almacenamiento local del navegador, o null si no se puede usar (modo privado, bloqueado, tests)
function depositoDelNavegador(): Deposito | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// El almacén de la app
export const almacen = crearAlmacen({ plataforma: plataformaActual(), deposito: depositoDelNavegador(), puente: puenteEscritorio() });

// Lee un archivo de respaldo elegido por el usuario (con tope de tamaño) y trae sus ajustes
export async function importarArchivo(archivo: File): Promise<void> {
  if (archivo.size > MAXIMO_IMPORTAR_BYTES) throw new Error('Ese archivo no es un respaldo de ajustes de MixxMatch.');
  let contenido: unknown;
  try {
    contenido = JSON.parse(await archivo.text());
  } catch {
    throw new Error('Ese archivo no es un respaldo de ajustes de MixxMatch.');
  }
  await almacen.importar(contenido);
}
