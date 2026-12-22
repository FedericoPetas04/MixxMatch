// =========================================================================
// MIXXMATCH BACKEND - IMPORTADOR: CONFIGURACIÓN
// Carpeta de datos, reviewers de AutoEq por prioridad, curvas objetivo y fuentes de datos con su
// licencia (también la de los auriculares agregados a mano, agregados.js). La usan descargar.js e importar.js.
// =========================================================================

const path = require('path');

const DIR_DATOS = path.resolve(__dirname, '../../../database/datos_fuente');

// Reviewers de AutoEq cuyas mediciones se importan, en orden de preferencia para la curva "principal".
// carpeta: nombre en measurements/ de AutoEq.
const REVIEWERS_AUTOEQ = [
    { carpeta: 'oratory1990', reviewer: 'oratory1990' },
    { carpeta: 'Super Review', reviewer: 'Super Review' },
    { carpeta: 'Auriculares Argentina', reviewer: 'Auriculares Argentina' },
    { carpeta: 'Rtings', reviewer: 'Rtings' }
];

// Curvas objetivo de AutoEq que se cargan en target_curves
const CURVAS_OBJETIVO = [
    {
        archivo: 'Harman over-ear 2018.csv', nombre: 'Harman over-ear 2018', applies_to: 'over_ear', rig: 'GRAS 45CA/45BC',
        descripcion: 'Curva de preferencia de Harman (Olive y Welti, 2018) para auriculares over-ear. Es la referencia más usada para ecualizar over-ear medidos en rigs GRAS.'
    },
    {
        archivo: 'Harman over-ear 2018 without bass.csv', nombre: 'Harman over-ear 2018 (sin realce de graves)', applies_to: 'over_ear', rig: 'GRAS 45CA/45BC',
        descripcion: 'La misma curva Harman over-ear 2018 sin el shelf de graves. Útil para quien prefiere graves planos.'
    },
    {
        archivo: 'Harman in-ear 2019.csv', nombre: 'Harman in-ear 2019', applies_to: 'in_ear', rig: 'GRAS 43AG / IEC 711',
        descripcion: 'Curva de preferencia de Harman (2019) para IEMs, pensada para acopladores GRAS 43AG o IEC 60318-4 (711).'
    },
    {
        archivo: 'Harman in-ear 2019 without bass.csv', nombre: 'Harman in-ear 2019 (sin realce de graves)', applies_to: 'in_ear', rig: 'GRAS 43AG / IEC 711',
        descripcion: 'Harman in-ear 2019 sin el realce de graves.'
    },
    {
        archivo: 'AutoEq in-ear.csv', nombre: 'AutoEq in-ear', applies_to: 'in_ear', rig: 'GRAS 43AG / IEC 711',
        descripcion: 'Curva objetivo propia de AutoEq para IEMs, derivada de la familia Harman in-ear.'
    },
    {
        archivo: 'oratory1990 optimum hifi over-ear.csv', nombre: 'oratory1990 over-ear', applies_to: 'over_ear', rig: 'GRAS 45BC',
        descripcion: 'Curva objetivo que usa oratory1990 para sus presets de over-ear.'
    },
    {
        archivo: 'oratory1990 in-ear.csv', nombre: 'oratory1990 in-ear', applies_to: 'in_ear', rig: 'GRAS 43AG',
        descripcion: 'Curva objetivo que usa oratory1990 para sus presets de IEMs.'
    },
    {
        archivo: 'Diffuse field ISO 11904-1.csv', nombre: 'Campo difuso ISO 11904-1', applies_to: null, rig: null,
        descripcion: 'Respuesta de campo difuso según ISO 11904-1: la neutralidad "de sala reverberante", sin preferencia de graves.'
    },
    {
        archivo: 'Diffuse field 5128.csv', nombre: 'Campo difuso B&K 5128', applies_to: null, rig: 'B&K 5128',
        descripcion: 'Campo difuso medido en el simulador B&K 5128. Solo es comparable con mediciones hechas en un 5128.'
    },
    {
        archivo: 'Rtings Harman over-ear 2018.csv', nombre: 'Harman over-ear 2018 (rig Rtings)', applies_to: 'over_ear', rig: 'HMS II.3',
        descripcion: 'Harman over-ear 2018 adaptada al rig HMS II.3 de Rtings. Usala con mediciones de Rtings.'
    },
    {
        archivo: 'Rtings Harman in-ear 2019.csv', nombre: 'Harman in-ear 2019 (rig Rtings)', applies_to: 'in_ear', rig: 'HMS II.3',
        descripcion: 'Harman in-ear 2019 adaptada al rig HMS II.3 de Rtings. Usala con mediciones de Rtings.'
    }
];

const FUENTES_DATOS = {
    thephonepath: {
        nombre: 'The Phone Path — headphone-amp-database',
        url: 'https://github.com/temirowski/headphone-amp-database',
        licencia: 'CC BY 4.0',
        atribucion: 'Specs de auriculares y fuentes: The Phone Path (thephonepath.com), CC BY 4.0.',
        notas: 'Datos del fabricante (no mediciones independientes). Cada cifra trae su "basis" y el documento de origen.'
    },
    opra: {
        nombre: 'OPRA — repositorio comunitario de EQ para auriculares (iniciado por Roon Labs)',
        url: 'https://github.com/opra-project/OPRA',
        licencia: 'CC BY-SA 4.0',
        atribucion: 'Perfiles de EQ: OPRA (github.com/opra-project/OPRA), CC BY-SA 4.0. Los perfiles de autor "AutoEQ" se generaron con AutoEq a partir de mediciones de terceros.',
        notas: 'ShareAlike: si se redistribuye la base derivada, los datos de EQ deben mantener CC BY-SA 4.0.'
    },
    fabricante: {
        nombre: 'Hoja de datos del fabricante (agregado a mano)',
        url: '',
        licencia: 'Datos técnicos publicados',
        atribucion: 'Specs de los auriculares agregados a mano: hoja de datos de cada fabricante (el enlace está en la ficha de cada uno).',
        notas: 'Auriculares que no están en The Phone Path (backend/scripts/importarDatos/agregados.js). Datos del fabricante, no mediciones independientes.'
    },
    autoeq: {
        nombre: 'AutoEq — mediciones y curvas objetivo',
        url: 'https://github.com/jaakkopasanen/AutoEq',
        licencia: 'MIT (código); mediciones de cada reviewer',
        atribucion: 'Mediciones de respuesta en frecuencia de oratory1990, Super Review, Auriculares Argentina y Rtings, recopiladas por AutoEq (Jaakko Pasanen).',
        notas: 'La licencia MIT cubre el código de AutoEq. Las mediciones pertenecen a cada reviewer: pedir permiso antes de un uso comercial o de redistribuirlas.'
    }
};

module.exports = { DIR_DATOS, REVIEWERS_AUTOEQ, CURVAS_OBJETIVO, FUENTES_DATOS };
