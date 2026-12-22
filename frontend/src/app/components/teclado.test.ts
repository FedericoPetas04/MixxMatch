// =========================================================================
// MIXXMATCH FRONTEND - TESTS DEL TECLADO EN LISTAS
// Adónde lleva cada tecla en las pestañas (en fila) y en los menús (en columna), y qué panel
// abierto atiende el teclado cuando hay varios.
// Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { anotarPanel, indiceConTecla } from './teclado';
import { idDePanel, idDePestana, propsDePanel } from './Pestanas';

describe('indiceConTecla', () => {
  it('en fila, las flechas izquierda y derecha avanzan y retroceden dando la vuelta', () => {
    expect(indiceConTecla(0, 'ArrowRight', 5, 'horizontal')).toBe(1);
    expect(indiceConTecla(4, 'ArrowRight', 5, 'horizontal')).toBe(0);
    expect(indiceConTecla(0, 'ArrowLeft', 5, 'horizontal')).toBe(4);
    expect(indiceConTecla(3, 'ArrowLeft', 5, 'horizontal')).toBe(2);
  });

  it('en columna, las flechas arriba y abajo avanzan y retroceden', () => {
    expect(indiceConTecla(1, 'ArrowDown', 3, 'vertical')).toBe(2);
    expect(indiceConTecla(2, 'ArrowDown', 3, 'vertical')).toBe(0);
    expect(indiceConTecla(0, 'ArrowUp', 3, 'vertical')).toBe(2);
  });

  it('las flechas del otro sentido no mueven nada', () => {
    expect(indiceConTecla(1, 'ArrowDown', 5, 'horizontal')).toBeNull();
    expect(indiceConTecla(1, 'ArrowRight', 5, 'vertical')).toBeNull();
    expect(indiceConTecla(1, 'Enter', 5, 'vertical')).toBeNull();
  });

  it('Inicio y Fin van al primero y al último', () => {
    expect(indiceConTecla(3, 'Home', 5, 'horizontal')).toBe(0);
    expect(indiceConTecla(1, 'End', 5, 'vertical')).toBe(4);
  });

  it('sin elemento con foco, avanzar va al primero y retroceder al último', () => {
    expect(indiceConTecla(-1, 'ArrowDown', 4, 'vertical')).toBe(0);
    expect(indiceConTecla(-1, 'ArrowUp', 4, 'vertical')).toBe(3);
  });

  it('una lista vacía no tiene adónde ir', () => {
    expect(indiceConTecla(0, 'ArrowRight', 0, 'horizontal')).toBeNull();
    expect(indiceConTecla(0, 'Home', 0, 'horizontal')).toBeNull();
  });
});

describe('identificadores de las pestañas', () => {
  it('el panel apunta a la pestaña elegida y cada pestaña al panel', () => {
    expect(idDePestana('dashboard', 'catalog')).toBe('dashboard-pestana-catalog');
    expect(idDePanel('dashboard')).toBe('dashboard-panel');
    expect(propsDePanel('admin', 'curvas')).toEqual({ id: 'admin-panel', role: 'tabpanel', 'aria-labelledby': 'admin-pestana-curvas' });
  });
});

describe('paneles abiertos', () => {
  it('solo el último que se abrió atiende el teclado', () => {
    const modal = anotarPanel();
    expect(modal.arriba()).toBe(true);
    const confirmacion = anotarPanel();
    expect(confirmacion.arriba()).toBe(true);
    expect(modal.arriba()).toBe(false);
    confirmacion.cerrar();
    expect(modal.arriba()).toBe(true);
    modal.cerrar();
  });

  it('cerrar uno del medio deja arriba al último', () => {
    const a = anotarPanel();
    const b = anotarPanel();
    const c = anotarPanel();
    b.cerrar();
    expect(c.arriba()).toBe(true);
    c.cerrar();
    expect(a.arriba()).toBe(true);
    // Cerrar dos veces no rompe nada
    c.cerrar();
    a.cerrar();
    const d = anotarPanel();
    expect(d.arriba()).toBe(true);
    d.cerrar();
  });
});
