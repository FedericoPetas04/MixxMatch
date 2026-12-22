// =========================================================================
// MIXXMATCH FRONTEND - TESTS DEL NOMBRE AUTOMÁTICO DE LOS SETUPS
// Cómo se llama solo un setup ("Auricular + Fuente") y cuándo un nombre guardado es automático (y
// puede seguir a la cadena) o lo puso el usuario. Correr con: npm test
// =========================================================================

import { describe, expect, it } from 'vitest';
import { esNombreAutomatico, nombreAutomaticoSetup } from './setupsService';

const auriculares = new Set(['Sennheiser HD 600', 'Moondrop Chu + DSP', 'Redragon H510 Zeus-X']);
const fuentes = new Set(['JDS Labs Atom Amp 2', 'ART HeadAmp 4 Pro']);

describe('nombre automático de un setup', () => {
  it('es "Auricular + Fuente", o el auricular solo si suena sin fuente', () => {
    expect(nombreAutomaticoSetup('Sennheiser HD 600', 'JDS Labs Atom Amp 2')).toBe('Sennheiser HD 600 + JDS Labs Atom Amp 2');
    expect(nombreAutomaticoSetup('Redragon H510 Zeus-X', null)).toBe('Redragon H510 Zeus-X');
  });

  it('no pasa de 100 caracteres, el largo máximo de la base', () => {
    expect(nombreAutomaticoSetup('A'.repeat(80), 'B'.repeat(80))).toHaveLength(100);
  });
});

describe('esNombreAutomatico', () => {
  it('reconoce el nombre de la cadena actual y el de una anterior', () => {
    expect(esNombreAutomatico('Sennheiser HD 600 + JDS Labs Atom Amp 2', auriculares, fuentes)).toBe(true);
    // Nombre que quedó de cuando la cadena tenía otra fuente
    expect(esNombreAutomatico('Sennheiser HD 600 + ART HeadAmp 4 Pro', auriculares, fuentes)).toBe(true);
    expect(esNombreAutomatico('Redragon H510 Zeus-X', auriculares, fuentes)).toBe(true);
  });

  it('acepta auriculares cuyo nombre lleva " + "', () => {
    expect(esNombreAutomatico('Moondrop Chu + DSP + ART HeadAmp 4 Pro', auriculares, fuentes)).toBe(true);
  });

  it('un nombre puesto por el usuario no es automático', () => {
    for (const nombre of ['Casa', 'Viaje + Oficina', 'Sennheiser HD 600 + mi DAC', 'JDS Labs Atom Amp 2']) {
      expect(esNombreAutomatico(nombre, auriculares, fuentes), nombre).toBe(false);
    }
  });
});
