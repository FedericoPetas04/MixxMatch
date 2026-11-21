// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - TESTS DE LA NAVEGACIÓN
// Qué ítems tiene la barra lateral en cada plataforma, cuál queda marcado y qué título lleva
// cada pantalla. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { GRUPOS, destinoDe, itemActivo, itemsDeNavegacion, tituloDePantalla, tituloDeVentana } from './navegacion';

describe('itemsDeNavegacion', () => {
  it('en escritorio arranca por Inicio y lleva las vistas de Ajustar sonido como ítems sueltos', () => {
    const items = itemsDeNavegacion('escritorio');
    expect(items.map(i => i.label)).toEqual([
      'Inicio', 'Catálogo', 'Sinergia',
      'Ecualizar', 'Comparar curvas', 'Probá antes de comprar', 'EQ del sistema',
      'Fuentes Hi-Res', 'Dispositivos'
    ]);
    expect(items.find(i => i.label === 'EQ del sistema')).toMatchObject({ tab: 'ajustar', vista: 'sistema', grupo: 'ajustar' });
    // Los ids no se repiten y cada ítem cae en un grupo que existe
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    for (const item of items) expect(GRUPOS.map(g => g.id)).toContain(item.grupo);
  });

  it('lo exclusivo de escritorio no aparece para la web', () => {
    const etiquetas = itemsDeNavegacion('web').map(i => i.label);
    expect(etiquetas).not.toContain('Inicio');
    expect(etiquetas).not.toContain('EQ del sistema');
    expect(etiquetas).toContain('Ecualizar');
    // La misma sección es el Panel DAC en la web y Dispositivos en la app
    expect(etiquetas.at(-1)).toBe('Panel DAC');
    expect(etiquetas).not.toContain('Dispositivos');
  });
});

describe('itemActivo y destinoDe', () => {
  const items = itemsDeNavegacion('escritorio');

  it('marca el ítem de la sección y, en Ajustar sonido, el de la vista', () => {
    expect(itemActivo(items, 'inicio', 'ecualizar')?.label).toBe('Inicio');
    expect(itemActivo(items, 'ajustar', 'comparar')?.label).toBe('Comparar curvas');
    expect(itemActivo(items, 'catalog', 'sistema')?.label).toBe('Catálogo');
    expect(itemActivo([], 'catalog', 'ecualizar')).toBeNull();
  });

  it('arma la misma dirección que usa la web', () => {
    expect(destinoDe({ tab: 'catalog' })).toBe('/dashboard?tab=catalog');
    expect(destinoDe({ tab: 'ajustar', vista: 'sistema' })).toBe('/dashboard?tab=ajustar&vista=sistema');
  });
});

describe('títulos', () => {
  const items = itemsDeNavegacion('escritorio');

  it('cada pantalla tiene su título', () => {
    expect(tituloDePantalla('/dashboard', 'ajustar', 'probar', items)).toBe('Probá antes de comprar');
    expect(tituloDePantalla('/dashboard/', 'inicio', 'ecualizar', items)).toBe('Inicio');
    expect(tituloDePantalla('/auth', 'inicio', 'ecualizar', items)).toBe('Acceso');
    expect(tituloDePantalla('/admin', 'inicio', 'ecualizar', items)).toBe('Administración');
    expect(tituloDePantalla('/otra', 'inicio', 'ecualizar', items)).toBe('');
  });

  it('el título de la ventana lleva la pantalla y el nombre de la app', () => {
    expect(tituloDeVentana('Catálogo')).toBe('Catálogo · MixxMatch');
    expect(tituloDeVentana('')).toBe('MixxMatch');
  });
});
