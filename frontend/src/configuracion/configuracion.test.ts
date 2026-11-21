// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LA CONFIGURACIÓN
// La definición de los ajustes coincide con el esquema de la app de escritorio, la regla de los
// atajos es la misma en los dos lados, y el almacén valida, guarda, migra el tema viejo, restablece
// e importa respaldos. Correr con: npm test
// =========================================================================

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { atajoDeEvento, revisarAtajo } from './atajos';
import { CLAVE_AJUSTES, crearAlmacen, type Deposito } from './almacen';
import { SECCIONES, buscarAjustes, iniciales, limpiar, normalizar, normalizarUrl, opcionesDe } from './definicion';
import { seccionDeInicio } from '../app/pages/dashboard/secciones';

// Los módulos de la app de escritorio (CommonJS) se cargan tal cual
const requerir = createRequire(import.meta.url);
const escritorio = requerir('../../../escritorio/preferencias.js') as {
  ESQUEMA: Record<string, Record<string, { tipo: string; inicial: unknown; opciones?: unknown[]; min?: number; max?: number; paso?: number }>>;
  preferenciasIniciales(): unknown;
  normalizarPreferencias(crudo: unknown): unknown;
  normalizarUrl(valor: unknown): string | null;
};
const atajosDeEscritorio = requerir('../../../escritorio/atajos.js') as { revisarAtajo(texto: unknown): { atajo?: string; motivo?: string } };
const casos = requerir('../../../escritorio/atajos.casos.json') as { validos: [string, string][]; invalidos: [string, string][] };

// Depósito en memoria, como el almacenamiento local del navegador
function depositoDePrueba(inicial: Record<string, string> = {}): Deposito & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return {
    datos,
    getItem: clave => (Object.hasOwn(datos, clave) ? datos[clave] : null),
    setItem: (clave, valor) => { datos[clave] = valor; },
    removeItem: clave => { delete datos[clave]; }
  };
}

describe('definición de los ajustes', () => {
  it('coincide con el esquema de la app de escritorio: mismas claves, tipos, rangos, opciones e iniciales', () => {
    expect(SECCIONES.map(s => s.id)).toEqual(Object.keys(escritorio.ESQUEMA));
    for (const seccion of SECCIONES) {
      expect(Object.keys(seccion.ajustes), seccion.id).toEqual(Object.keys(escritorio.ESQUEMA[seccion.id]));
      for (const [clave, definicion] of Object.entries(seccion.ajustes)) {
        const otro = escritorio.ESQUEMA[seccion.id][clave];
        const ruta = `${seccion.id}.${clave}`;
        expect(definicion.tipo, ruta).toBe(otro.tipo);
        expect(definicion.inicial, ruta).toEqual(otro.inicial);
        expect(definicion.plataformas, ruta).toContain('escritorio');
        if (definicion.tipo === 'opcion') expect(definicion.opciones.map(o => o.valor), ruta).toEqual(otro.opciones);
        if (definicion.tipo === 'numero') expect([definicion.min, definicion.max, definicion.paso], ruta).toEqual([otro.min, otro.max, otro.paso]);
        if (definicion.tipo === 'texto') expect(definicion.max, ruta).toBe(otro.max);
      }
    }
    expect(iniciales('escritorio')).toEqual(escritorio.preferenciasIniciales());
  });

  it('valida igual que la app de escritorio', () => {
    const crudos = [
      null,
      { apariencia: { tema: 'dark', escala: 130, densidad: 'x' }, audio: { splObjetivo: 85, perfilPorDefecto: 'abc' } },
      { apariencia: { escala: 125 }, graficos: { suavizado: '6', rejilla: 0 }, avanzado: { apiUrl: 'https://a.test/' } },
      { atajos: { alternarEq: 'shift+ctrl+f9', perfilSiguiente: 'Ctrl+C', mostrarVentana: null }, inventada: { x: 1 } }
    ];
    for (const crudo of crudos) {
      const esperado = escritorio.normalizarPreferencias(crudo) as Record<string, Record<string, unknown>>;
      // La app, además, evita que dos acciones compartan atajo; acá no hay atajos repetidos
      expect(normalizar(crudo, 'escritorio')).toEqual(esperado);
    }
    for (const url of ['https://a.test', 'http://localhost:3000/', 'ftp://a.test', 'https://a.test/x', 'https://u:p@a.test', 'a', 7, "https://a.test; script-src *"]) {
      expect(normalizarUrl(url), String(url)).toBe(escritorio.normalizarUrl(url));
    }
  });

  it('en la web solo existen los ajustes y las opciones de la web', () => {
    const web = iniciales('web');
    expect(Object.keys(web)).toEqual(['general', 'apariencia', 'graficos', 'audio']);
    expect(web.general).toEqual({ seccionInicial: 'predeterminada' });
    expect(web.apariencia).not.toHaveProperty('barraPlegada');
    expect(web.audio).toEqual({ splObjetivo: 110, gananciaMaxAutoEq: 12, formatoExportacion: 'apo' });
    const inicio = SECCIONES[0].ajustes.seccionInicial;
    expect(opcionesDe(inicio, 'web').map(o => o.valor)).not.toContain('inicio');
    expect(opcionesDe(inicio, 'escritorio').map(o => o.valor)).toContain('sistema');
    // La misma opción cambia de nombre según la plataforma
    expect(opcionesDe(inicio, 'web').find(o => o.valor === 'desktop')?.etiqueta).toBe('Panel DAC');
    expect(opcionesDe(inicio, 'escritorio').find(o => o.valor === 'desktop')?.etiqueta).toBe('Dispositivos');
    // Lo que no es de la web se descarta al leer
    expect(normalizar({ atajos: { alternarEq: null }, apariencia: { barraPlegada: true, tema: 'lily' } }, 'web').apariencia).toEqual({ tema: 'lily', escala: 100, densidad: 'comoda', movimiento: 'sistema' });
  });

  it('cada ajuste tiene nombre y el buscador lo encuentra sin importar tildes ni mayúsculas', () => {
    for (const seccion of SECCIONES) {
      for (const definicion of Object.values(seccion.ajustes)) {
        expect(definicion.nombre.length).toBeGreaterThan(2);
        expect(limpiar(definicion, definicion.inicial)).toEqual(definicion.inicial);
      }
    }
    const rutas = (texto: string, plataforma: 'web' | 'escritorio' = 'escritorio') => buscarAjustes(texto, plataforma).map(a => a.ruta);
    expect(rutas('TEMA oscuro')).toEqual(['apariencia.tema']);
    expect(rutas('animacion')).toEqual(['apariencia.movimiento']);
    expect(rutas('zoom')).toEqual(['apariencia.escala']);
    expect(rutas('bandeja')).toEqual(expect.arrayContaining(['general.alCerrar', 'general.iniciarOculta']));
    expect(rutas('atajo', 'web')).toEqual([]);
    expect(rutas('wavelet', 'web')).toEqual(['audio.formatoExportacion']);
    expect(rutas('zzz')).toEqual([]);
    expect(buscarAjustes('', 'web').length).toBe(Object.values(iniciales('web')).reduce((n, s) => n + Object.keys(s).length, 0));
  });

  it('la sección de inicio elegida se respeta si existe en la plataforma', () => {
    // Los tests corren como web: Inicio y EQ del sistema no existen
    expect(seccionDeInicio('catalog')).toEqual({ tab: 'catalog' });
    expect(seccionDeInicio('comparar')).toEqual({ tab: 'ajustar', vista: 'comparar' });
    expect(seccionDeInicio('predeterminada')).toEqual({ tab: 'ajustar' });
    expect(seccionDeInicio('inicio')).toEqual({ tab: 'ajustar' });
    expect(seccionDeInicio('sistema')).toEqual({ tab: 'ajustar' });
  });
});

describe('atajos', () => {
  it('la regla del frontend da lo mismo que la de la app con todos los casos', () => {
    for (const [entrada, esperado] of casos.validos) expect(revisarAtajo(entrada), entrada).toEqual({ atajo: esperado });
    for (const [entrada] of casos.invalidos) expect(revisarAtajo(entrada), entrada).toEqual(atajosDeEscritorio.revisarAtajo(entrada));
    for (const [entrada] of casos.invalidos) expect(revisarAtajo(entrada).atajo, entrada).toBeUndefined();
  });

  it('lee el atajo de las teclas apretadas por su tecla física', () => {
    const tecla = (code: string, key: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
      atajoDeEvento({ code, key, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
    expect(tecla('F9', 'F9', { ctrlKey: true, altKey: true })).toBe('Ctrl+Alt+F9');
    // Con Shift la tecla "escribe" otra cosa (M mayúscula, ! en vez de 1): vale la tecla física
    expect(tecla('KeyM', 'M', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+M');
    expect(tecla('Digit1', '!', { altKey: true, shiftKey: true })).toBe('Alt+Shift+1');
    expect(tecla('ArrowUp', 'ArrowUp', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+Up');
    expect(tecla('KeyA', 'a')).toBe('A');
    // Mientras solo hay modificadores apretados todavía no hay atajo
    expect(tecla('ControlLeft', 'Control', { ctrlKey: true })).toBeNull();
    expect(tecla('ShiftRight', 'Shift', { ctrlKey: true, shiftKey: true })).toBeNull();
    // Una tecla que no sirve llega con su nombre y la regla la rechaza
    expect(revisarAtajo(tecla('Tab', 'Tab', { ctrlKey: true, shiftKey: true })!).atajo).toBeUndefined();
  });
});

describe('almacén de los ajustes (web)', () => {
  const web = (deposito: Deposito | null) => crearAlmacen({ plataforma: 'web', deposito, puente: null });

  it('guarda cada cambio, avisa y lo vuelve a leer al abrir', async () => {
    const deposito = depositoDePrueba();
    const almacen = web(deposito);
    let avisos = 0;
    const dejar = almacen.suscribir(() => { avisos++; });
    expect(almacen.valor('apariencia.tema')).toBe('sistema');

    const antes = almacen.leer();
    await almacen.cambiar('apariencia.tema', 'dark');
    await almacen.cambiar('apariencia.escala', 120);
    await almacen.cambiar('apariencia.escala', 120);
    expect(avisos).toBe(2);
    expect(almacen.leer()).not.toBe(antes);
    expect(JSON.parse(deposito.datos[CLAVE_AJUSTES]).apariencia).toMatchObject({ tema: 'dark', escala: 120 });
    dejar();

    const reabierto = web(deposito);
    expect(reabierto.valor('apariencia.tema')).toBe('dark');
    expect(reabierto.valor('apariencia.escala')).toBe(120);
  });

  it('rechaza lo que no existe, lo que no es de la web y los valores que no sirven', async () => {
    const almacen = web(depositoDePrueba());
    await expect(almacen.cambiar('inventada.clave', true)).rejects.toThrow('Ese ajuste no existe.');
    await expect(almacen.cambiar('__proto__.x', true)).rejects.toThrow('Ese ajuste no existe.');
    await expect(almacen.cambiar('atajos.alternarEq', 'Ctrl+Alt+F9')).rejects.toThrow('Ese ajuste no existe.');
    await expect(almacen.cambiar('apariencia.escala', 125)).rejects.toThrow('no sirve');
    await expect(almacen.cambiar('apariencia.tema', 'inventado')).rejects.toThrow('no sirve');
    await expect(almacen.restablecer('inventada')).rejects.toThrow('no existe');
    expect(almacen.leer()).toEqual(iniciales('web'));
  });

  it('el tema elegido en versiones anteriores pasa a los ajustes una sola vez', () => {
    const deposito = depositoDePrueba({ mixxmatch_tema: 'jiwoo' });
    expect(web(deposito).valor('apariencia.tema')).toBe('jiwoo');
    expect(deposito.datos).not.toHaveProperty('mixxmatch_tema');
    expect(JSON.parse(deposito.datos[CLAVE_AJUSTES]).apariencia.tema).toBe('jiwoo');
    // Un valor que no es un tema se descarta; con ajustes ya guardados, mandan los ajustes
    expect(web(depositoDePrueba({ mixxmatch_tema: 'inventado' })).valor('apariencia.tema')).toBe('sistema');
    const conAjustes = depositoDePrueba({ mixxmatch_tema: 'dark', [CLAVE_AJUSTES]: JSON.stringify({ apariencia: { tema: 'lily' } }) });
    expect(web(conAjustes).valor('apariencia.tema')).toBe('lily');
  });

  it('restablece una sección o todo', async () => {
    const almacen = web(depositoDePrueba());
    await almacen.cambiar('apariencia.tema', 'dark');
    await almacen.cambiar('graficos.rejilla', false);
    await almacen.restablecer('apariencia');
    expect(almacen.valor('apariencia.tema')).toBe('sistema');
    expect(almacen.valor('graficos.rejilla')).toBe(false);
    await almacen.restablecer();
    expect(almacen.leer()).toEqual(iniciales('web'));
  });

  it('el respaldo se vuelve a importar; lo que no sirve o no trae queda como está', async () => {
    const origen = web(depositoDePrueba());
    await origen.cambiar('apariencia.densidad', 'compacta');
    await origen.cambiar('audio.splObjetivo', 85);
    const respaldo = JSON.parse(JSON.stringify(origen.respaldo()));
    expect(respaldo).toMatchObject({ app: 'MixxMatch', tipo: 'preferencias', version: 1 });

    const destino = web(depositoDePrueba());
    await destino.cambiar('graficos.grosor', 'grueso');
    // Un respaldo de la app de escritorio trae secciones que la web no tiene: se ignoran
    respaldo.preferencias.atajos = { alternarEq: 'Ctrl+Alt+F10' };
    respaldo.preferencias.apariencia.escala = 999;
    delete respaldo.preferencias.graficos;
    await destino.importar(respaldo);
    expect(destino.valor('apariencia.densidad')).toBe('compacta');
    expect(destino.valor('audio.splObjetivo')).toBe(85);
    expect(destino.valor('apariencia.escala')).toBe(100);
    expect(destino.valor('graficos.grosor')).toBe('grueso');
    expect(destino.leer()).not.toHaveProperty('atajos');

    for (const malo of [null, 'texto', [], { app: 'Otra', tipo: 'preferencias', preferencias: {} }, { app: 'MixxMatch', tipo: 'preferencias' }, { app: 'MixxMatch', tipo: 'preferencias', preferencias: [] }]) {
      await expect(destino.importar(malo)).rejects.toThrow('no es un respaldo de ajustes');
    }
  });

  it('sin almacenamiento del navegador funciona igual, mientras dure la pestaña', async () => {
    const almacen = web(null);
    await almacen.cambiar('apariencia.tema', 'dark');
    expect(almacen.valor('apariencia.tema')).toBe('dark');
    const roto: Deposito = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); }, removeItem: () => {} };
    const conRoto = web(roto);
    await conRoto.cambiar('apariencia.tema', 'lily');
    expect(conRoto.valor('apariencia.tema')).toBe('lily');
  });
});
