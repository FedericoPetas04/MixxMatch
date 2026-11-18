// =========================================================================
// MIXXMATCH FRONTEND - TESTS DEL MONITOR DE CONEXIÓN
// Cuándo pregunta por el servidor, cuándo deja de hacerlo y qué estado informa.
// Correr con: npm test
// =========================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearMonitorConexion } from './conexion';

// Deja correr las promesas pendientes
const asentar = () => vi.advanceTimersByTimeAsync(0);

describe('crearMonitorConexion', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('no pregunta hasta que alguien lo mira y deja de preguntar cuando no queda nadie', async () => {
    const comprobar = vi.fn(async () => true);
    const monitor = crearMonitorConexion({ comprobar, intervaloMs: 1000 });
    expect(monitor.estado()).toBe('comprobando');
    await vi.advanceTimersByTimeAsync(5000);
    expect(comprobar).not.toHaveBeenCalled();

    const avisos: string[] = [];
    const dejarUno = monitor.suscribir(() => avisos.push(monitor.estado()));
    const dejarOtro = monitor.suscribir(() => {});
    await asentar();
    expect(comprobar).toHaveBeenCalledTimes(1);
    expect(monitor.estado()).toBe('conectado');
    expect(avisos).toEqual(['conectado']);

    await vi.advanceTimersByTimeAsync(3000);
    expect(comprobar).toHaveBeenCalledTimes(4);
    // Sin cambios no avisa de nuevo
    expect(avisos).toEqual(['conectado']);

    dejarUno();
    await vi.advanceTimersByTimeAsync(1000);
    expect(comprobar).toHaveBeenCalledTimes(5);
    dejarOtro();
    await vi.advanceTimersByTimeAsync(5000);
    expect(comprobar).toHaveBeenCalledTimes(5);
  });

  it('informa cuando el servidor deja de responder y cuando vuelve', async () => {
    let responde = false;
    const monitor = crearMonitorConexion({ comprobar: async () => responde, intervaloMs: 1000 });
    const avisos: string[] = [];
    monitor.suscribir(() => avisos.push(monitor.estado()));
    await asentar();
    expect(monitor.estado()).toBe('sin-conexion');

    responde = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(avisos).toEqual(['sin-conexion', 'conectado']);
  });

  it('un error al preguntar cuenta como sin conexión', async () => {
    const monitor = crearMonitorConexion({ comprobar: async () => { throw new Error('sin red'); } });
    monitor.suscribir(() => {});
    await asentar();
    expect(monitor.estado()).toBe('sin-conexion');
  });

  it('vuelve a preguntar cuando el entorno avisa y deja de escucharlo al final', async () => {
    const comprobar = vi.fn(async () => true);
    let avisarEntorno = () => {};
    const dejarEntorno = vi.fn();
    const monitor = crearMonitorConexion({
      comprobar,
      intervaloMs: 60_000,
      alCambiarEntorno: avisar => { avisarEntorno = avisar; return dejarEntorno; }
    });
    const dejar = monitor.suscribir(() => {});
    await asentar();
    avisarEntorno();
    await asentar();
    expect(comprobar).toHaveBeenCalledTimes(2);
    dejar();
    expect(dejarEntorno).toHaveBeenCalledTimes(1);
  });

  it('una respuesta vieja no pisa una más nueva', async () => {
    const resolver: ((valor: boolean) => void)[] = [];
    const monitor = crearMonitorConexion({ comprobar: () => new Promise<boolean>(r => resolver.push(r)), intervaloMs: 60_000 });
    monitor.suscribir(() => {});
    monitor.comprobar();
    // Llega primero la respuesta del segundo pedido y después la del primero
    resolver[1](true);
    await asentar();
    resolver[0](false);
    await asentar();
    expect(monitor.estado()).toBe('conectado');
  });
});
