// =========================================================================
// MIXXMATCH BACKEND - SCRIPT: PROBAR EL EMAIL
// Revisa la configuración SMTP del .env, prueba la conexión y manda un email de prueba, explicando
// en castellano qué falla si algo no anda. No muestra la contraseña.
// Uso: npm run email:probar -- tu@email.com
// =========================================================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { revisarConfiguracion, explicarErrorSmtp, enviarEmailPrueba, configuracionSmtp, remitente, urlFrontend, esDireccionDePrueba } = require('../utils/email');

// Revisa, conecta y envía; devuelve el código de salida (0 si llegó a enviarse)
async function probar(destino) {
    if (!destino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)) {
        console.error('Uso: npm run email:probar -- tu@email.com');
        return 1;
    }
    if (esDireccionDePrueba(destino)) {
        console.error(`${destino} es de un dominio reservado para pruebas: no recibe emails. Usá una dirección real.`);
        return 1;
    }

    const { listo, avisos } = revisarConfiguracion();
    const opciones = configuracionSmtp();
    console.log(`Servidor:   ${opciones.host || '(sin SMTP_HOST)'}:${opciones.port} (${opciones.secure ? 'TLS directo' : 'STARTTLS'})`);
    console.log(`Usuario:    ${process.env.SMTP_USER || '(sin usuario)'}`);
    console.log(`Remitente:  ${remitente() || '(sin remitente)'}`);
    console.log(`Links a:    ${urlFrontend()}`);
    for (const aviso of avisos) console.log(`Aviso:      ${aviso}`);
    if (!listo) return 1;

    try {
        await enviarEmailPrueba(destino);
        console.log(`Listo: se envió un email de prueba a ${destino}. Si no aparece, revisá la carpeta de spam.`);
        return 0;
    } catch (error) {
        console.error(`No se pudo enviar. ${explicarErrorSmtp(error)}`);
        return 1;
    }
}

probar(process.argv[2]).then(codigo => { process.exitCode = codigo; });
