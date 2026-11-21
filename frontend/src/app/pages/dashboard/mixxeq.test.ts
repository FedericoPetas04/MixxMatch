// =========================================================================
// MIXXMATCH FRONTEND - TESTS DE LOS ARCHIVOS DE EQ Y LOS ENLACES A LA APP
// El .mixxeq va y vuelve sin perder nada, lo que no sirve se descarta con un motivo claro, los .txt
// de AutoEQ se leen con su nombre, el auricular propuesto al guardar, y los enlaces mixxmatch://
// que arma la web son los que acepta la app de escritorio. Correr con: npm test
// =========================================================================

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { type CatalogItem } from '../../../services/catalogService';
import { type PEQBand } from '../../../services/peqService';
import { SECCIONES_DE_ENLACE, enlaceApp } from '../../../plataforma/enlaces';
import { armarMixxeq, auricularPropuesto, extensionDe, leerArchivoDeEq, leerMixxeq, nombreDeArchivo, type PerfilDeArchivo } from './mixxeq';
import { calcularPreamp } from './peq';
import { rutaDeSeccion } from './secciones';

const requerir = createRequire(import.meta.url);
const enlacesDeEscritorio = requerir('../../../../../escritorio/enlaces.js') as {
  SECCIONES: string[];
  leerEnlace(texto: string): { tipo: string; valor: string } | null;
};

const BANDAS: PEQBand[] = [
  { band: 1, type: 'LowShelf', frequency: 105, gain: 5.5, q_factor: 0.71 },
  { band: 2, type: 'Peak', frequency: 2800.5, gain: -3.25, q_factor: 1.4 },
  { band: 3, type: 'HighShelf', frequency: 10000, gain: 2, q_factor: 0.7 }
];
const ID_HD600 = '3f2b6c1e-8d4a-4b7e-9c2f-1a2b3c4d5e6f';

describe('perfil .mixxeq', () => {
  it('va y vuelve sin perder el nombre, el auricular ni las bandas', () => {
    const texto = armarMixxeq({ nombre: 'HD 600 Harman', auricular: { id: ID_HD600, nombre: 'Sennheiser HD 600' }, bandas: BANDAS });
    const crudo = JSON.parse(texto);
    expect(crudo).toMatchObject({ formato: 'mixxeq', version: 1, app: 'MixxMatch', preampDb: calcularPreamp(BANDAS) });
    expect(crudo.bandas[0]).toEqual({ tipo: 'LowShelf', frecuencia: 105, ganancia: 5.5, q: 0.71 });

    const leido = leerMixxeq(texto);
    expect(leido).toEqual({
      nombre: 'HD 600 Harman',
      auricular: { id: ID_HD600, nombre: 'Sennheiser HD 600' },
      bandas: BANDAS,
      preampDb: calcularPreamp(BANDAS),
      descartadas: 0
    });
  });

  it('descarta las bandas que no sirven y cuenta cuántas', () => {
    const texto = JSON.stringify({
      formato: 'mixxeq', version: 1, nombre: '  Con\nbasura  ', auricular: { id: 'no-es-uuid', nombre: 'Algún auricular' },
      bandas: [
        { tipo: 'Peak', frecuencia: 1000, ganancia: 3, q: 1 },
        { tipo: 'LowPass', frecuencia: 1000, ganancia: 3, q: 1 },
        { tipo: 'Peak', frecuencia: 5, ganancia: 3, q: 1 },
        { tipo: 'Peak', frecuencia: 1000, ganancia: 40, q: 1 },
        { tipo: 'Peak', frecuencia: '1000', ganancia: 3, q: 1 },
        { tipo: 'Peak', frecuencia: 1000, ganancia: 3, q: 0 },
        null,
        ...Array.from({ length: 22 }, (_, i) => ({ tipo: 'Peak', frecuencia: 100 + i, ganancia: 1, q: 1 }))
      ]
    });
    const leido = leerMixxeq(texto);
    expect(leido.nombre).toBe('Con basura');
    expect(leido.auricular).toEqual({ id: null, nombre: 'Algún auricular' });
    expect(leido.bandas).toHaveLength(20);
    expect(leido.descartadas).toBe(6 + 3);
    expect(leido.bandas.map(b => b.band)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('explica por qué no se puede abrir', () => {
    const motivo = (texto: string) => { try { leerMixxeq(texto); return null; } catch (e) { return (e as Error).message; } };
    expect(motivo('{')).toMatch(/dañado/);
    expect(motivo('[]')).toMatch(/no es un perfil de MixxMatch/);
    expect(motivo(JSON.stringify({ formato: 'otro', version: 1, bandas: [] }))).toMatch(/no es un perfil de MixxMatch/);
    expect(motivo(JSON.stringify({ formato: 'mixxeq', version: 2, bandas: [] }))).toMatch(/versión más nueva/);
    expect(motivo(JSON.stringify({ formato: 'mixxeq', version: 1, bandas: [{ tipo: 'Notch' }] }))).toMatch(/ninguna banda/);
  });
});

describe('archivos de EQ', () => {
  it('lee un .txt de AutoEQ con el nombre del archivo, sin el sufijo', () => {
    const texto = 'Preamp: -6.2 dB\r\nFilter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.71\r\nFilter 2: ON LPQ Fc 15000 Hz Q 0.7\r\n';
    const leido = leerArchivoDeEq('Sennheiser HD 600 ParametricEQ.txt', texto);
    expect(leido).toMatchObject({ nombre: 'Sennheiser HD 600', auricular: null, preampDb: -6.2, descartadas: 1 });
    expect(leido.bandas).toHaveLength(1);
  });

  it('un .mixxeq sin nombre usa el del archivo', () => {
    const texto = JSON.stringify({ formato: 'mixxeq', version: 1, bandas: [{ tipo: 'Peak', frecuencia: 1000, ganancia: 3, q: 1 }] });
    expect(leerArchivoDeEq('Mi perfil.MIXXEQ', texto).nombre).toBe('Mi perfil');
  });

  it('un GraphicEQ, un texto sin filtros u otra extensión no se abren', () => {
    expect(() => leerArchivoDeEq('Wavelet GraphicEQ.txt', 'GraphicEQ: 20 -6.1; 21 -6.0')).toThrow(/GraphicEQ/);
    expect(() => leerArchivoDeEq('notas.txt', 'hola')).toThrow(/No encontramos filtros/);
    expect(() => leerArchivoDeEq('perfil.json', '{}')).toThrow(/\.mixxeq y textos de EQ \.txt/);
  });

  it('extensión y nombre de archivo para descargar', () => {
    expect(extensionDe('a.b.TXT')).toBe('.txt');
    expect(extensionDe('.mixxeq')).toBe('');
    expect(nombreDeArchivo('EQ: "graves" / voces?', '.mixxeq')).toBe('EQ graves voces.mixxeq');
    expect(nombreDeArchivo('***', '.txt')).toBe('mixxmatch.txt');
  });

  it('propone guardar en el auricular del archivo; si no está, el de la cadena', () => {
    const auricular = (id: string, name: string) => ({ id, name, type: 'headphone' }) as CatalogItem;
    const opciones = [auricular(ID_HD600, 'Sennheiser HD 600'), auricular('b', 'Sony MDR-7506')];
    const perfil = (a: PerfilDeArchivo['auricular']): PerfilDeArchivo => ({ nombre: 'x', auricular: a, bandas: BANDAS, preampDb: null, descartadas: 0 });
    expect(auricularPropuesto(perfil({ id: ID_HD600, nombre: 'Otro nombre' }), opciones, 'b')).toBe(ID_HD600);
    expect(auricularPropuesto(perfil({ id: null, nombre: 'sony mdr-7506' }), opciones, '')).toBe('b');
    expect(auricularPropuesto(perfil({ id: null, nombre: 'No está' }), opciones, 'b')).toBe('b');
    expect(auricularPropuesto(perfil(null), opciones, 'z')).toBe(ID_HD600);
    expect(auricularPropuesto(perfil(null), [], 'z')).toBe('');
  });
});

describe('enlaces a la app de escritorio', () => {
  it('la web y la app usan la misma lista de secciones', () => {
    expect([...SECCIONES_DE_ENLACE]).toEqual(enlacesDeEscritorio.SECCIONES);
  });

  it('los enlaces que arma la web son los que acepta la app', () => {
    for (const seccion of SECCIONES_DE_ENLACE) expect(enlacesDeEscritorio.leerEnlace(enlaceApp('seccion', seccion))).toEqual({ tipo: 'seccion', valor: seccion });
    expect(enlacesDeEscritorio.leerEnlace(enlaceApp('auricular', ID_HD600))).toEqual({ tipo: 'auricular', valor: ID_HD600 });
    expect(enlacesDeEscritorio.leerEnlace(enlaceApp('perfil', ID_HD600))).toEqual({ tipo: 'perfil', valor: ID_HD600 });
  });

  it('cada sección del enlace lleva a su lugar (en la web, lo que no existe va a la sección inicial)', () => {
    expect(rutaDeSeccion('configuracion')).toBe('/configuracion');
    expect(rutaDeSeccion('catalog')).toBe('/dashboard?tab=catalog');
    expect(rutaDeSeccion('comparar')).toBe('/dashboard?tab=ajustar&vista=comparar');
    expect(rutaDeSeccion('inicio')).toBe('/dashboard?tab=ajustar');
  });
});
