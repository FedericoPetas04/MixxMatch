// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LA PALETA DE COMANDOS Y LOS ATAJOS DE LA APP
// Qué comandos hay en cada plataforma y estado, cómo se filtran y qué tecla hace qué.
// Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { type EstadoAppEscritorio } from '../plataforma/plataforma';
import { armarComandos, comandosDeEquipos, destinosDeSecciones, filtrarComandos } from './comandos';
import { atajoLocal } from './atajosLocales';

// Estado de la app con dos perfiles y uno sonando
function estado(cambios: Partial<EstadoAppEscritorio> = {}): EstadoAppEscritorio {
  return {
    apo: { disponible: true, incluido: true, activo: true },
    perfiles: [{ id: 'a', nombre: 'HD 600 · Harman', actualizado: '' }, { id: 'b', nombre: 'IEM de viaje', actualizado: '' }],
    perfilActivo: 'a', encendido: true, preampDb: -6, eqAutomatico: true, asignaciones: [],
    salidaActual: null, salidas: [], deteccion: 'prueba', atajo: 'Ctrl+Alt+F9', atajoRegistrado: true, atajosFallidos: [],
    arranqueDisponible: false, arrancarConSistema: false, bandeja: false, miniAbierta: false, primerArranquePendiente: false, ultimoError: null,
    audio: { control: false, cambios: false, motivoCambios: null, formatoPendiente: null, ultimoError: null },
    actualizaciones: null,
    ...cambios
  };
}
const ids = (lista: { id: string }[]) => lista.map(c => c.id);

describe('armarComandos', () => {
  it('en la web: secciones, Configuración, ajustes y temas; nada del EQ del sistema', () => {
    const comandos = armarComandos({ plataforma: 'web', estado: null, enDashboard: true });
    expect(ids(comandos)).toEqual(expect.arrayContaining(['ir:/dashboard?tab=catalog', 'ir:configuracion', 'recomendador', 'archivo-eq', 'tema:dark', 'config:apariencia', 'ajuste:apariencia.escala']));
    expect(ids(comandos).some(id => id.startsWith('eq:') || id === 'mini' || id === 'ir:/dashboard?tab=inicio')).toBe(false);
    expect(ids(comandos)).not.toContain('ajuste:atajos.alternarEq');
    // En la web las secciones no llevan los atajos Ctrl+número (son del navegador)
    expect(comandos.filter(c => c.grupo === 'Ir a' && c.detalle?.startsWith('Ctrl+') && c.id !== 'ir:configuracion')).toEqual([]);
  });

  it('en la app: Inicio con Ctrl+1, el EQ del sistema según el estado y la mini ventana', () => {
    const comandos = armarComandos({ plataforma: 'escritorio', estado: estado(), enDashboard: false });
    expect(comandos.find(c => c.id === 'ir:/dashboard?tab=inicio')?.detalle).toBe('Ctrl+1');
    expect(comandos.find(c => c.id === 'eq:alternar')).toMatchObject({ titulo: 'Apagar el EQ (para comparar)', detalle: 'Ctrl+Alt+F9', accion: { tipo: 'encender', valor: false } });
    // El perfil que suena no se ofrece; los demás sí
    expect(ids(comandos)).toContain('eq:perfil:b');
    expect(ids(comandos)).not.toContain('eq:perfil:a');
    expect(comandos.find(c => c.id === 'mini')?.titulo).toBe('Abrir la mini ventana');
    expect(ids(comandos)).not.toContain('recomendador');
    // Fuera del dashboard no hay dónde abrir un archivo de EQ
    expect(ids(comandos)).not.toContain('archivo-eq');

    const apagado = armarComandos({ plataforma: 'escritorio', estado: estado({ encendido: false, miniAbierta: true }), enDashboard: true });
    expect(apagado.find(c => c.id === 'eq:alternar')?.accion).toEqual({ tipo: 'encender', valor: true });
    expect(apagado.find(c => c.id === 'mini')?.titulo).toBe('Cerrar la mini ventana');

    // Sin Equalizer APO no se ofrece cambiar lo que suena
    const sinApo = armarComandos({ plataforma: 'escritorio', estado: estado({ apo: { disponible: false } }), enDashboard: false });
    expect(ids(sinApo).some(id => id.startsWith('eq:'))).toBe(false);
  });

  it('las secciones salen del mismo registro que la navegación', () => {
    expect(destinosDeSecciones('escritorio').map(d => d.titulo)).toEqual([
      'Inicio', 'Catálogo', 'Sinergia', 'Ecualizar', 'Comparar curvas', 'Probá antes de comprar', 'EQ del sistema', 'Fuentes Hi-Res', 'Dispositivos'
    ]);
    expect(destinosDeSecciones('web').map(d => d.titulo)).not.toContain('EQ del sistema');
    expect(destinosDeSecciones('web').map(d => d.titulo).at(-1)).toBe('Panel DAC');
    // Se encuentra buscando lo que hace
    const comandos = armarComandos({ plataforma: 'escritorio', estado: estado(), enDashboard: false });
    expect(filtrarComandos(comandos, 'volumen').map(c => c.titulo)).toContain('Dispositivos');
    expect(ids(comandos)).toContain('config:dispositivos');
    expect(ids(armarComandos({ plataforma: 'web', estado: null, enDashboard: false }))).not.toContain('config:dispositivos');
  });
});

describe('filtrarComandos', () => {
  const comandos = [
    ...armarComandos({ plataforma: 'escritorio', estado: estado(), enDashboard: true }),
    ...comandosDeEquipos(Array.from({ length: 20 }, (_, i) => ({ id: `h${i}`, name: `Sennheiser HD ${600 + i}`, type: 'headphone' as const })))
  ];

  it('sin texto muestra solo lo principal (sin temas, ajustes ni equipos)', () => {
    const grupos = new Set(filtrarComandos(comandos, '').map(c => c.grupo));
    expect([...grupos]).toEqual(['Ir a', 'EQ del sistema', 'Acciones']);
  });

  it('busca sin tildes y con todas las palabras', () => {
    expect(ids(filtrarComandos(comandos, 'catalogo'))).toContain('ir:/dashboard?tab=catalog');
    // Aparecen el tema y el ajuste de Tema de Configuración
    expect(ids(filtrarComandos(comandos, 'tema oscuro'))).toEqual(['ajuste:apariencia.tema', 'tema:dark']);
    expect(ids(filtrarComandos(comandos, 'iem viaje'))).toEqual(['eq:perfil:b']);
    expect(ids(filtrarComandos(comandos, 'zoom'))).toEqual(['ajuste:apariencia.escala']);
    expect(filtrarComandos(comandos, 'zzz-nada')).toEqual([]);
  });

  it('muestra pocos equipos y los lleva al catálogo con la búsqueda', () => {
    const equipos = filtrarComandos(comandos, 'sennheiser').filter(c => c.grupo === 'Equipos');
    expect(equipos).toHaveLength(8);
    expect(equipos[0].accion).toEqual({ tipo: 'ir', a: '/dashboard?tab=catalog&buscar=Sennheiser%20HD%20600' });
  });
});

describe('atajoLocal', () => {
  const tecla = (code: string, key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = { ctrlKey: true }) =>
    ({ code, key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

  it('Ctrl+K y Ctrl+, en las dos plataformas (Cmd en macOS)', () => {
    for (const plataforma of ['web', 'escritorio'] as const) {
      expect(atajoLocal(tecla('KeyK', 'k'), plataforma)).toEqual({ tipo: 'paleta' });
      expect(atajoLocal(tecla('KeyK', 'k', { metaKey: true }), plataforma)).toEqual({ tipo: 'paleta' });
      expect(atajoLocal(tecla('Comma', ','), plataforma)).toEqual({ tipo: 'configuracion' });
    }
  });

  it('Ctrl+B y Ctrl+número solo en la app: en la web son del navegador', () => {
    expect(atajoLocal(tecla('KeyB', 'b'), 'escritorio')).toEqual({ tipo: 'plegar' });
    expect(atajoLocal(tecla('Digit3', '3'), 'escritorio')).toEqual({ tipo: 'seccion', indice: 2 });
    expect(atajoLocal(tecla('KeyB', 'b'), 'web')).toBeNull();
    expect(atajoLocal(tecla('Digit3', '3'), 'web')).toBeNull();
  });

  it('sin Ctrl, o con Alt o Shift, no hace nada', () => {
    expect(atajoLocal(tecla('KeyK', 'k', {}), 'escritorio')).toBeNull();
    expect(atajoLocal(tecla('KeyK', 'k', { ctrlKey: true, shiftKey: true }), 'escritorio')).toBeNull();
    expect(atajoLocal(tecla('KeyK', 'k', { ctrlKey: true, altKey: true }), 'escritorio')).toBeNull();
    expect(atajoLocal(tecla('Digit0', '0'), 'escritorio')).toBeNull();
  });
});
