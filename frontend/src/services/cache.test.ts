// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LA COPIA PARA LEER SIN CONEXIÓN
// Qué se copia, qué se devuelve sin conexión, de cuándo son los datos que se muestran y qué se
// borra al cerrar la sesión. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { crearCache, depositoEnMemoria, seCopia } from './cache';

describe('caché de lecturas', () => {
  it('copia las lecturas del catálogo y de la cuenta, nunca las de acceso, cuenta o administración', () => {
    for (const ruta of ['/headphones', '/headphones/abc/fr-measurements', '/target-curves/x', '/usuarios/u1/custom-configs', '/usuarios/u1/inventario']) expect(seCopia(ruta), ruta).toBe(true);
    for (const ruta of ['/usuarios/login', '/usuarios/logout', '/usuarios/u1', '/usuarios/u1/perfil', '/usuarios/u1/sesiones', '/admin/usuarios']) expect(seCopia(ruta), ruta).toBe(false);
  });

  it('sin conexión devuelve la última copia y avisa la fecha más vieja que se está mostrando', async () => {
    let reloj = 1000;
    const cache = crearCache({ deposito: depositoEnMemoria(), ahora: () => reloj });
    const avisos: (number | null)[] = [];
    cache.suscribir(() => avisos.push(cache.mostrandoDesde()));

    await cache.guardar('/headphones', { headphones: [1] });
    reloj = 2000;
    await cache.guardar('/sources', { sources: [2] });
    expect(cache.mostrandoDesde()).toBeNull();

    expect(await cache.leer('/sources')).toEqual({ datos: { sources: [2] }, guardado: 2000 });
    expect(await cache.leer('/headphones')).toEqual({ datos: { headphones: [1] }, guardado: 1000 });
    expect(await cache.leer('/target-curves')).toBeNull();
    expect(cache.mostrandoDesde()).toBe(1000);
    expect(avisos).toEqual([2000, 1000]);

    // Una lectura que sale bien significa que volvió la conexión
    await cache.guardar('/headphones', { headphones: [1, 3] });
    expect(cache.mostrandoDesde()).toBeNull();
    expect(avisos.at(-1)).toBeNull();
  });

  it('al cerrar la sesión se borran las copias de la cuenta y quedan las del catálogo', async () => {
    const cache = crearCache({ deposito: depositoEnMemoria() });
    await cache.guardar('/headphones', 1);
    await cache.guardar('/usuarios/u1/custom-configs', 2);
    await cache.borrarDeCuentas();
    expect(await cache.leer('/headphones')).not.toBeNull();
    expect(await cache.leer('/usuarios/u1/custom-configs')).toBeNull();
  });

  it('las rutas que no se copian no se guardan ni se leen', async () => {
    const cache = crearCache({ deposito: depositoEnMemoria() });
    await cache.guardar('/usuarios/login', { token: 'x' });
    expect(await cache.leer('/usuarios/login')).toBeNull();
  });

  it('si el depósito falla, la lectura sigue sin copia y nada se rompe', async () => {
    const roto = { leer: async () => { throw new Error('x'); }, guardar: async () => { throw new Error('x'); }, borrar: async () => { throw new Error('x'); } };
    const cache = crearCache({ deposito: roto });
    await cache.guardar('/headphones', 1);
    expect(await cache.leer('/headphones')).toBeNull();
    await cache.borrarDeCuentas();
  });
});
