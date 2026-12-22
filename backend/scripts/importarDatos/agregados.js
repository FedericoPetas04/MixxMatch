// =========================================================================
// MIXXMATCH BACKEND - IMPORTADOR: AURICULARES AGREGADOS A MANO
// Auriculares que no están en The Phone Path, cargados con la hoja de datos del fabricante. El
// importador los guarda con la fuente 'fabricante' en cada corrida (no los borra al no encontrarlos
// en el dataset) y los suma al índice de nombres, así reciben las mediciones de AutoEq y los
// perfiles de EQ paramétrico de OPRA que tengan. Para que OPRA los encuentre, marca y modelo se
// escriben igual que en OPRA (la unión es exacta, sin aproximaciones).
// Campos: los de la tabla headphones. sensitivity_db_v se calcula si falta.
// =========================================================================

const AURICULARES_AGREGADOS = [
    {
        // Versión con cable USB: placa de sonido propia en el control del cable (sonido envolvente
        // virtual 7.1), así que suena conectado directo a la PC, sin un DAC aparte
        brand: 'Redragon',
        model: 'H510 Zeus-X',
        impedance_ohms: 64,
        impedance_published: '64 Ω ±15% (1 kHz)',
        // El fabricante no aclara si es por mW o por V: se toma por mW, como el resto del catálogo
        sensitivity_db_mw: 110,
        sensitivity_published: '110 dB ±3 dB',
        sensitivity_basis: 'unit-not-stated-by-maker',
        form_factor: 'over_ear',
        acoustic_design: 'cerrado',
        driver_type: 'dinamico',
        dac_integrado: true,
        technical_specs: {
            driver_mm: 53,
            respuesta_frecuencia_hz: [50, 20000],
            potencia_nominal_mw: '20-30',
            sonido_envolvente: 'Virtual 7.1 por USB'
        },
        source_url: 'https://redragonshop.com/collections/gaming-headset/products/rgb-gaming-headset'
    },
    {
        // Bluetooth (5.3: SBC, AAC y LDAC) con DAC y amplificador propios. También suena por cable con
        // una fuente aparte, aun apagado (encendido suena mejor). AutoEq tiene sus mediciones de
        // oratory1990 y Rtings, y OPRA sus EQ, con este mismo nombre
        brand: 'Anker',
        model: 'Soundcore Space One',
        // Soundcore no publica impedancia ni sensibilidad: son las que coinciden en los comercios
        impedance_ohms: 16,
        impedance_published: '16 Ω (comercios; Soundcore no la publica)',
        sensitivity_db_mw: 95,
        sensitivity_published: '95 dB ±2 dB (comercios; Soundcore no la publica)',
        sensitivity_basis: 'unit-not-stated-by-maker',
        form_factor: 'over_ear',
        acoustic_design: 'cerrado',
        driver_type: 'dinamico',
        dac_integrado: true,
        technical_specs: {
            driver_mm: 40,
            respuesta_frecuencia_hz: [20, 40000],
            bluetooth: '5.3',
            codecs: ['SBC', 'AAC', 'LDAC'],
            cancelacion_de_ruido: true
        },
        source_url: 'https://www.soundcore.com/products/space-one-a3035021'
    }
];

module.exports = { AURICULARES_AGREGADOS };
