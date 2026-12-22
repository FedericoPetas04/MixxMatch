// =========================================================================
// MIXXMATCH FRONTEND - TESTS DEL CONTRASTE DE LOS TEMAS
// En los 8 temas, cada par de colores llega a su mínimo de WCAG 2.x, con las transparencias pintadas
// sobre el fondo: 4,5:1 para texto (la letra de los botones sobre su relleno y sobre los degradados,
// el primario y el secundario como texto, la letra de las pastillas y el texto suave) y 3:1 para
// íconos y títulos grandes (el acento y los títulos con degradado). Las curvas A y B de Comparar
// (primario y secundario) no se confunden. Además, revisa en el código que los rellenos usen
// --c-primary-solid, --c-secondary-solid y --c-on-primary, y que el texto suave no lleve transparencia.
// Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { THEMES } from './ThemeProvider';

type Color = [number, number, number, number];
type Lab = [number, number, number];

const TEXTO = 4.5;
const GRANDE = 3;
// Diferencia mínima entre las curvas A y B (distancia en OKLab): por debajo se ven casi iguales
const CURVAS_DISTINTAS = 0.09;
const BLANCO: Color = [255, 255, 255, 1];
const NEGRO: Color = [0, 0, 0, 1];

// '#rgb', '#rrggbb' o 'rgba(r, g, b, a)'
function leerColor(texto: unknown): Color {
  const t = String(texto).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, c => c + c) : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(t);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
  throw new Error(`Color que el test no sabe leer: ${t}`);
}

// Un color con transparencia pintado sobre un fondo opaco
function sobre(color: Color, fondo: Color): Color {
  const a = color[3];
  return [color[0] * a + fondo[0] * (1 - a), color[1] * a + fondo[1] * (1 - a), color[2] * a + fondo[2] * (1 - a), 1];
}

// Luminancia relativa y contraste, con las fórmulas de WCAG 2.x
const aLineal = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
function luminancia([r, g, b]: Color): number {
  return 0.2126 * aLineal(r) + 0.7152 * aLineal(g) + 0.0722 * aLineal(b);
}
function contraste(a: Color, b: Color): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

// sRGB <-> OKLab: Tailwind 4 interpola los degradados en OKLab (bg-linear-to-* ... in oklab)
function aOklab([r, g, b]: Color): Lab {
  const [R, G, B] = [r, g, b].map(aLineal);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function deOklab([L, a, b]: Lab): Color {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const aSrgb = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  };
  return [
    aSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    aSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    aSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    1,
  ];
}

// Colores de un degradado de varias paradas, cada `pasos` tramos entre parada y parada
function degradado(paradas: Color[], pasos = 16): Color[] {
  const labs = paradas.map(aOklab);
  const colores: Color[] = [];
  for (let k = 0; k < labs.length - 1; k++) {
    for (let i = 0; i <= pasos; i++) {
      const f = i / pasos;
      colores.push(deOklab(labs[k].map((v, j) => v + (labs[k + 1][j] - v) * f) as Lab));
    }
  }
  return colores;
}
const peorContraste = (color: Color, fondos: Color[]) => Math.min(...fondos.map(f => contraste(color, f)));
const peorSobreDegradado = (colores: Color[], fondo: Color) => Math.min(...colores.map(c => contraste(c, fondo)));

// Distancia entre dos colores en OKLab
function diferencia(a: Color, b: Color): number {
  const [x, y] = [aOklab(a), aOklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

// Los pares de cada tema, con cada superficie ya pintada sobre la de abajo: [par, contraste, mínimo]
function pares(vars: Record<string, string>): [string, number, number][] {
  const color = (nombre: string) => leerColor(vars[nombre]);
  const fondo = sobre(color('--c-bg'), BLANCO);
  const tarjeta = sobre(color('--c-card-bg'), fondo);
  const cabecera = sobre(color('--c-header-bg'), fondo);
  const pastilla = (nombre: string) => [sobre(color(nombre), tarjeta), sobre(color(nombre), fondo)];
  const letra = color('--c-on-primary');
  const botones = degradado([sobre(color('--c-secondary-solid'), tarjeta), sobre(color('--c-primary-solid'), tarjeta)]);
  const titulo = degradado([color('--c-primary'), color('--c-secondary')]);
  const tituloGrande = degradado([color('--c-secondary'), color('--c-primary'), color('--c-accent')]);
  return [
    ['letra sobre el relleno primario (botones y pestaña activa)', contraste(letra, sobre(color('--c-primary-solid'), tarjeta)), TEXTO],
    ['letra sobre el degradado de los botones (peor punto)', Math.min(...botones.map(c => contraste(letra, c))), TEXTO],
    ['primario como texto sobre la tarjeta', contraste(color('--c-primary'), tarjeta), TEXTO],
    ['primario como texto sobre el fondo', contraste(color('--c-primary'), fondo), TEXTO],
    ['letra de pastilla sobre la pastilla', peorContraste(color('--c-primary-dark'), pastilla('--c-primary-light')), TEXTO],
    ['secundario como texto sobre la tarjeta', contraste(color('--c-secondary'), tarjeta), TEXTO],
    ['secundario como texto sobre el fondo', contraste(color('--c-secondary'), fondo), TEXTO],
    ['letra de pastilla secundaria sobre la pastilla', peorContraste(color('--c-secondary-dark'), pastilla('--c-secondary-light')), TEXTO],
    ['texto suave sobre el fondo', contraste(color('--c-text-muted'), fondo), TEXTO],
    ['texto suave sobre la tarjeta', contraste(color('--c-text-muted'), tarjeta), TEXTO],
    ['acento (íconos) sobre el fondo, la tarjeta y su pastilla', peorContraste(color('--c-accent'), [fondo, tarjeta, sobre(color('--c-accent-light'), tarjeta)]), GRANDE],
    ['título grande con degradado sobre el fondo (peor punto)', peorSobreDegradado(tituloGrande, fondo), GRANDE],
    ['título con degradado sobre la cabecera y la tarjeta (peor punto)', Math.min(peorSobreDegradado(titulo, cabecera), peorSobreDegradado(titulo, tarjeta)), GRANDE],
  ];
}

describe('contraste de los temas', () => {
  it('la cuenta da lo mismo que WCAG y que OKLab', () => {
    expect(contraste(BLANCO, NEGRO)).toBeCloseTo(21, 5);
    expect(contraste(BLANCO, leerColor('#e11d48'))).toBeCloseTo(4.7, 2);
    expect(sobre(leerColor('rgba(255, 255, 255, 0.5)'), NEGRO)).toEqual([127.5, 127.5, 127.5, 1]);
    expect(aOklab(BLANCO).map(v => Math.round(v * 1000) / 1000)).toEqual([1, 0, 0]);
    // la mitad de un degradado de blanco a negro en OKLab es el gris 99
    expect(degradado([BLANCO, NEGRO], 2)[1].slice(0, 3).map(Math.round)).toEqual([99, 99, 99]);
    expect(deOklab(aOklab(leerColor('#4f46e5'))).slice(0, 3).map(Math.round)).toEqual([0x4f, 0x46, 0xe5]);
  });

  it('los 8 temas definen las mismas variables', () => {
    const claves = Object.keys(THEMES[0].vars).sort();
    expect(THEMES).toHaveLength(8);
    for (const tema of THEMES) expect(Object.keys(tema.vars).sort(), tema.name).toEqual(claves);
  });

  for (const tema of THEMES) {
    const vars = tema.vars as Record<string, string>;
    it(`${tema.name}: cada par llega a 4,5:1 (3:1 en íconos y títulos grandes)`, () => {
      for (const [par, valor, minimo] of pares(vars)) {
        expect(valor, `${tema.name}, ${par}: ${valor.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimo);
      }
    });

    it(`${tema.name}: las curvas A y B de Comparar no se confunden`, () => {
      const valor = diferencia(leerColor(vars['--c-primary']), leerColor(vars['--c-secondary']));
      expect(valor, `${tema.name}: primario y secundario a ${valor.toFixed(3)} en OKLab`).toBeGreaterThanOrEqual(CURVAS_DISTINTAS);
    });
  }
});

describe('colores de los temas en el código', () => {
  const fuentes = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
  // Líneas que cumplen la condición, como "archivo:línea"
  function buscar(condicion: (linea: string) => boolean): string[] {
    const encontradas: string[] = [];
    for (const [archivo, texto] of Object.entries(fuentes)) {
      texto.split('\n').forEach((linea, i) => {
        if (condicion(linea)) encontradas.push(`${archivo}:${i + 1}`);
      });
    }
    return encontradas;
  }

  it('lee todo el código', () => {
    expect(Object.keys(fuentes).length).toBeGreaterThan(50);
  });

  it('la letra va con --c-on-primary sobre --c-primary-solid, nunca blanca sobre --c-primary', () => {
    const primarioDeFondo = /(?:^|[\s"'`:])(?:bg|from|via|to)-\[var\(--c-primary\)\]/;
    expect(buscar(l => primarioDeFondo.test(l) && l.includes('text-white'))).toEqual([]);
  });

  it('los degradados y botones con letra empiezan en --c-secondary-solid, nunca en --c-secondary', () => {
    const secundarioDeFondo = /(?:^|[\s"'`:])bg-\[var\(--c-secondary\)\]/;
    expect(buscar(l =>
      (l.includes('from-[var(--c-secondary)]') && l.includes('to-[var(--c-primary-solid)]'))
      || (secundarioDeFondo.test(l) && (l.includes('text-white') || l.includes('--c-on-primary'))),
    )).toEqual([]);
  });

  it('el texto suave no lleva transparencia', () => {
    const transparencia = /(?:^|[\s"'`])opacity-\d+/;
    expect(buscar(l => l.includes('text-[var(--c-text-muted)]') && transparencia.test(l))).toEqual([]);
  });
});
