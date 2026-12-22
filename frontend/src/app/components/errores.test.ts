// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LOS TEXTOS DE ERROR DE PANTALLA
// Qué aviso ve el usuario según el error y qué resumen queda en el registro local.
// Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { describirError, esRutaInexistente, resumirError } from './errores';

describe('describirError', () => {
  it('reconoce cuando no se pudo descargar una sección', () => {
    const mensajes = [
      'Failed to fetch dynamically imported module: http://localhost:5173/src/app/pages/dashboard/SourcesTab.tsx',
      'error loading dynamically imported module',
      'Importing a module script failed.',
      'Unable to preload CSS for /assets/CatalogTab.css'
    ];
    for (const mensaje of mensajes) {
      const aviso = describirError(new TypeError(mensaje));
      expect(aviso.esDeCarga, mensaje).toBe(true);
      expect(aviso.titulo).toBe('No se pudo cargar esta sección');
    }
  });

  it('distingue una ruta que no existe', () => {
    const aviso = describirError({ status: 404, statusText: 'Not Found', data: '' });
    expect(aviso.titulo).toBe('Esa página no existe');
    expect(aviso.esDeCarga).toBe(false);
  });

  it('para cualquier otro error da un aviso general, sin detalles técnicos', () => {
    for (const error of [new Error("Cannot read properties of undefined (reading 'map')"), 'texto suelto', null, undefined, 42, { status: 500 }]) {
      const aviso = describirError(error);
      expect(aviso.titulo).toBe('Algo salió mal en esta pantalla');
      expect(aviso.esDeCarga).toBe(false);
      expect(aviso.detalle).not.toMatch(/undefined|map/);
    }
  });
});

describe('resumirError', () => {
  it('guarda el mensaje y la pila, acortados', () => {
    const error = new Error('m'.repeat(900));
    error.stack = `Error: x\n${'    at algo (archivo.js:1:1)\n'.repeat(400)}`;
    const resumen = resumirError(error);
    expect(resumen.mensaje).toHaveLength(500);
    expect(resumen.pila).toHaveLength(4000);
  });

  it('acepta cualquier valor lanzado', () => {
    expect(resumirError('se rompió')).toEqual({ mensaje: 'se rompió' });
    expect(resumirError({ status: 404, statusText: 'Not Found' })).toEqual({ mensaje: 'Not Found' });
    expect(resumirError(undefined)).toEqual({ mensaje: 'Error desconocido' });
    expect(resumirError(new Error(''))).toMatchObject({ mensaje: 'Error desconocido' });
  });
});

describe('esRutaInexistente', () => {
  it('solo el aviso de ruta inexistente del router; ese no se informa como falla', () => {
    expect(esRutaInexistente({ status: 404, statusText: 'Not Found' })).toBe(true);
    for (const error of [new Error('falló'), { status: 500 }, 'texto', null, undefined]) expect(esRutaInexistente(error)).toBe(false);
  });
});
