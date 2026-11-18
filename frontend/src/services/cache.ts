// =========================================================================
// MIXXMATCH FRONTEND - COPIA LOCAL PARA LEER SIN CONEXIÓN
// Cada lectura a la API que sale bien (catálogo, curvas, mediciones, perfiles…) queda copiada en el
// navegador. Si después el servidor no responde, apiFetch devuelve la última copia en lugar de fallar,
// y se avisa de qué fecha son los datos que se están mostrando (useDatosGuardados).
// Solo lectura: lo que se quiere guardar sin conexión falla con un mensaje claro (no hay cola de
// cambios pendientes). Las copias de una cuenta se borran al cerrar la sesión.
// Las copias viven en IndexedDB (sin dependencias); si no se puede usar, en memoria.
// =========================================================================

import { useSyncExternalStore } from 'react';

// Una copia guardada: los datos y cuándo se leyeron (milisegundos)
export interface Copia {
  datos: unknown;
  guardado: number;
}

// Dónde se guardan las copias (IndexedDB en el navegador; en memoria en los tests)
export interface DepositoCopias {
  leer(clave: string): Promise<Copia | null>;
  guardar(clave: string, copia: Copia): Promise<void>;
  // Borra las copias cuya clave empieza con el prefijo
  borrar(prefijo: string): Promise<void>;
}

// Prefijo de las rutas con datos de una cuenta
const PREFIJO_CUENTA = '/usuarios/';
// Rutas que nunca se copian (sesión, cuenta y administración)
const NO_SE_COPIAN = [/^\/usuarios\/(login|register|logout|forgot-password|reset-password)/, /^\/usuarios\/[^/]+$/, /^\/usuarios\/[^/]+\/(perfil|cuenta|sesiones)/, /^\/admin/];

// ¿La lectura de esta ruta se copia?
export const seCopia = (ruta: string) => !NO_SE_COPIAN.some(re => re.test(ruta));

// Depósito en memoria
export function depositoEnMemoria(): DepositoCopias {
  const copias = new Map<string, Copia>();
  return {
    leer: async clave => copias.get(clave) ?? null,
    guardar: async (clave, copia) => { copias.set(clave, copia); },
    borrar: async prefijo => { for (const clave of [...copias.keys()]) if (clave.startsWith(prefijo)) copias.delete(clave); }
  };
}

const BASE = 'mixxmatch-copias';
const ALMACEN = 'lecturas';

// Depósito en IndexedDB; si no se puede abrir (modo privado, bloqueado), en memoria
function depositoIndexedDb(): DepositoCopias {
  const respaldo = depositoEnMemoria();
  let base: Promise<IDBDatabase | null> | null = null;

  const abrir = () => {
    base ??= new Promise(resolver => {
      try {
        const pedido = indexedDB.open(BASE, 1);
        pedido.onupgradeneeded = () => { pedido.result.createObjectStore(ALMACEN); };
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => resolver(null);
        pedido.onblocked = () => resolver(null);
      } catch {
        resolver(null);
      }
    });
    return base;
  };

  // Corre una operación sobre el almacén; si falla, usa el respaldo en memoria
  const conAlmacen = async <T,>(modo: IDBTransactionMode, operacion: (almacen: IDBObjectStore) => IDBRequest | null, siFalla: () => Promise<T>, leerResultado: (r: unknown) => T): Promise<T> => {
    const db = await abrir();
    if (!db) return siFalla();
    return new Promise<T>(resolver => {
      try {
        const transaccion = db.transaction(ALMACEN, modo);
        const pedido = operacion(transaccion.objectStore(ALMACEN));
        transaccion.oncomplete = () => resolver(leerResultado(pedido?.result));
        transaccion.onerror = () => { siFalla().then(resolver); };
        transaccion.onabort = () => { siFalla().then(resolver); };
      } catch {
        siFalla().then(resolver);
      }
    });
  };

  return {
    leer: clave => conAlmacen('readonly', a => a.get(clave), () => respaldo.leer(clave), r => (r as Copia | undefined) ?? null),
    guardar: (clave, copia) => conAlmacen('readwrite', a => a.put(copia, clave), () => respaldo.guardar(clave, copia), () => undefined),
    borrar: prefijo => conAlmacen('readwrite', a => {
      const rango = IDBKeyRange.bound(prefijo, `${prefijo}￿`);
      a.delete(rango);
      return null;
    }, () => respaldo.borrar(prefijo), () => undefined)
  };
}

/**
 * Crea la caché de lecturas.
 *  deposito: dónde se guardan las copias
 *  ahora:    reloj (para los tests)
 */
export function crearCache({ deposito, ahora = () => Date.now() }: { deposito: DepositoCopias; ahora?: () => number }) {
  // Fecha de la copia más vieja que se mostró desde la última lectura que salió bien (null = ninguna)
  let mostrandoDesde: number | null = null;
  const oyentes = new Set<() => void>();
  const avisar = () => { for (const oyente of oyentes) oyente(); };

  return {
    // Anota una lectura que salió bien; si se estaban mostrando copias, deja de avisarlo
    async guardar(ruta: string, datos: unknown) {
      if (mostrandoDesde !== null) {
        mostrandoDesde = null;
        avisar();
      }
      if (!seCopia(ruta)) return;
      await deposito.guardar(ruta, { datos, guardado: ahora() }).catch(() => {});
    },

    // Última copia de una ruta (null si no hay). Anota que se está mostrando una copia.
    async leer(ruta: string): Promise<Copia | null> {
      if (!seCopia(ruta)) return null;
      const copia = await deposito.leer(ruta).catch(() => null);
      if (!copia) return null;
      if (mostrandoDesde === null || copia.guardado < mostrandoDesde) {
        mostrandoDesde = copia.guardado;
        avisar();
      }
      return copia;
    },

    // Borra las copias de las cuentas (al cerrar la sesión)
    borrarDeCuentas: () => deposito.borrar(PREFIJO_CUENTA).catch(() => {}),

    // Fecha de los datos guardados que se están mostrando (null = todo está al día)
    mostrandoDesde: () => mostrandoDesde,
    suscribir(oyente: () => void) {
      oyentes.add(oyente);
      return () => { oyentes.delete(oyente); };
    }
  };
}

export type CacheLecturas = ReturnType<typeof crearCache>;

// La caché de la app
export const cache = crearCache({ deposito: typeof indexedDB !== 'undefined' ? depositoIndexedDb() : depositoEnMemoria() });

// Fecha de los datos guardados que se están mostrando por falta de conexión (null = todo al día)
export function useDatosGuardados(): number | null {
  return useSyncExternalStore(cache.suscribir, cache.mostrandoDesde, cache.mostrandoDesde);
}

// Fecha y hora legibles de una copia: "17 nov, 18:30"
export function textoFechaCopia(ms: number): string {
  return new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
