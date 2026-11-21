// =========================================================================
// MIXXMATCH BACKEND - ENVÍO DE EMAILS (RECUPERAR LA CONTRASEÑA)
// Se configura con SMTP_* en el .env (Gmail con una contraseña de aplicación o un servicio de envío
// de emails con dominio propio; ver docs/instalacion-y-configuracion.md). Sin EMAIL_REMITENTE, el
// remitente es "MixxMatch <SMTP_USER>".
// Sin SMTP_HOST (o con Gmail sin la cuenta o la contraseña de aplicación), en desarrollo el email no
// se envía: el link se muestra en la consola del backend para poder probar el flujo. En producción
// (NODE_ENV=production) no se muestra nunca. A las direcciones de dominios reservados para pruebas
// (.test, example.com, …), como las de los tests de punta a punta, no se les manda nada.
// Al arrancar, el backend revisa la configuración y prueba la conexión (revisarAlArrancar), y
// `npm run email:probar -- <email>` manda un email de prueba. Los errores del servidor SMTP se
// explican en castellano (explicarErrorSmtp), sin mostrar la contraseña.
// =========================================================================

const nodemailer = require('nodemailer');

// Esperas máximas de la conexión SMTP (nodemailer espera hasta 2 y 10 minutos por defecto)
const ESPERAS = { connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 30_000 };

let transporte = null;
let firmaTransporte = '';

// true si el servidor es el de Gmail
const esGmail = (env = process.env) => /^smtp\.gmail\.com$/i.test((env.SMTP_HOST || '').trim());

// Contraseña SMTP. Google muestra la contraseña de aplicación en grupos de 4 letras separados por
// espacios: con Gmail, los espacios se sacan
const claveSmtp = (env = process.env) => (esGmail(env) ? (env.SMTP_PASS || '').replace(/\s+/g, '') : env.SMTP_PASS);

// Gmail sin la cuenta o sin la contraseña de aplicación todavía (no puede enviar nada)
const gmailIncompleto = (env = process.env) => esGmail(env) && !(env.SMTP_USER && claveSmtp(env));

// true si hay un servidor SMTP configurado en el .env y puede enviar
const smtpConfigurado = (env = process.env) => Boolean(env.SMTP_HOST) && !gmailIncompleto(env);

// Dominios reservados para pruebas y ejemplos (RFC 2606 y 6761): no reciben email, así que no se
// les manda (por ejemplo, los usuarios de los tests de punta a punta)
const DOMINIO_RESERVADO = /@(?:[^@\s]+\.)?(?:test|example|invalid|localhost|example\.(?:com|net|org))$/i;
const esDireccionDePrueba = (direccion) => DOMINIO_RESERVADO.test(String(direccion).trim());

const enProduccion = (env = process.env) => env.NODE_ENV === 'production';

// Opciones de nodemailer según el .env: con el puerto 465 el cifrado es directo (SMTP_SECURE se
// deduce del puerto si no se indica); con 587 se usa STARTTLS
function configuracionSmtp(env = process.env) {
    const puerto = Number(env.SMTP_PORT) || 587;
    return {
        host: env.SMTP_HOST,
        port: puerto,
        secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : puerto === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: claveSmtp(env) } : undefined,
        ...ESPERAS
    };
}

// La conexión SMTP de nodemailer; se vuelve a crear si cambia la configuración
function obtenerTransporte(env = process.env) {
    const opciones = configuracionSmtp(env);
    const firma = JSON.stringify(opciones);
    if (!transporte || firma !== firmaTransporte) {
        transporte = nodemailer.createTransport(opciones);
        firmaTransporte = firma;
    }
    return transporte;
}

// Remitente que ve el usuario: EMAIL_REMITENTE o, si no está, "MixxMatch <SMTP_USER>"
const remitente = (env = process.env) => env.EMAIL_REMITENTE || (env.SMTP_USER ? `MixxMatch <${env.SMTP_USER}>` : '');

// La dirección de un remitente escrito como "Nombre <direccion>" o solo la dirección
const direccionDe = (texto) => { const m = /<([^<>]+)>\s*$/.exec(texto); return (m ? m[1] : texto).trim().toLowerCase(); };

// URL pública del frontend para armar los links (APP_URL o el primer origen http de FRONTEND_URL)
function urlFrontend(env = process.env) {
    if (env.APP_URL) return env.APP_URL.replace(/\/+$/, '');
    const web = (env.FRONTEND_URL || '').split(',').map(o => o.trim()).find(o => /^https?:\/\//.test(o));
    return (web || 'http://localhost:5173').replace(/\/+$/, '');
}

// El token va en el fragmento (#): el navegador no lo manda a ningún servidor ni queda en logs de acceso
const linkRestablecer = (token, env = process.env) => `${urlFrontend(env)}/restablecer#token=${token}`;

// Dirección de email con forma válida, sola o como "Nombre <direccion>"
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const remitenteValido = (texto) => EMAIL.test(direccionDe(texto));

/**
 * Revisa la configuración del email sin conectarse. Devuelve si se pueden enviar emails y la
 * lista de avisos (lo que falta o parece mal), para mostrar al arrancar y en email:probar.
 */
function revisarConfiguracion(env = process.env) {
    const avisos = [];
    if (gmailIncompleto(env)) {
        const faltan = [!env.SMTP_USER && 'SMTP_USER (la cuenta)', !claveSmtp(env) && 'SMTP_PASS (la contraseña de aplicación)'].filter(Boolean);
        avisos.push(`Con Gmail ${faltan.length > 1 ? 'faltan' : 'falta'} ${faltan.join(' y ')}. ${enProduccion(env)
            ? 'Hasta completarlos no se envían emails de recuperación.'
            : 'Mientras tanto, los links de recuperación se muestran en la consola del backend.'}`);
        return { listo: false, avisos };
    }
    if (!smtpConfigurado(env)) {
        avisos.push(enProduccion(env)
            ? 'Falta SMTP_HOST: los emails de recuperación de contraseña no se envían y nadie puede recuperar su cuenta.'
            : 'Sin SMTP_HOST: los links de recuperación se muestran en la consola del backend (solo en desarrollo).');
        return { listo: false, avisos };
    }

    const puertoCrudo = env.SMTP_PORT;
    const puerto = Number(puertoCrudo) || 587;
    if (puertoCrudo && !(Number.isInteger(Number(puertoCrudo)) && Number(puertoCrudo) >= 1 && Number(puertoCrudo) <= 65535)) {
        avisos.push(`SMTP_PORT no es un puerto válido ("${puertoCrudo}"): se usa el 587.`);
    }
    if (env.SMTP_SECURE && env.SMTP_SECURE !== 'true' && env.SMTP_SECURE !== 'false') {
        avisos.push('SMTP_SECURE tiene que ser "true" o "false" (o quedar vacío para deducirlo del puerto).');
    } else if (puerto === 465 && env.SMTP_SECURE === 'false') {
        avisos.push('Con el puerto 465 el cifrado es directo: SMTP_SECURE tiene que ser true (o quedar vacío).');
    } else if (puerto === 587 && env.SMTP_SECURE === 'true') {
        avisos.push('Con el puerto 587 se usa STARTTLS: SMTP_SECURE tiene que ser false (o quedar vacío).');
    }
    if (env.SMTP_USER && !env.SMTP_PASS) avisos.push('Hay SMTP_USER pero falta SMTP_PASS.');
    if (!env.SMTP_USER && env.SMTP_PASS) avisos.push('Hay SMTP_PASS pero falta SMTP_USER.');

    const de = remitente(env);
    if (!de) avisos.push('Falta el remitente: poné EMAIL_REMITENTE (o SMTP_USER).');
    else if (!remitenteValido(de)) avisos.push(`El remitente no es un email válido ("${de}"). Ejemplo: MixxMatch <no-responder@tu-dominio.com>.`);

    if (esGmail(env)) {
        const clave = claveSmtp(env);
        if (clave && !/^[a-z]{16}$/i.test(clave)) {
            avisos.push('Con Gmail, SMTP_PASS es una contraseña de aplicación: 16 letras (los espacios no cuentan). Parece otra cosa, como la contraseña de la cuenta.');
        }
        if (env.SMTP_USER && de && remitenteValido(de) && direccionDe(de) !== env.SMTP_USER.trim().toLowerCase()) {
            avisos.push(`Gmail envía desde ${env.SMTP_USER}: el remitente ${direccionDe(de)} se va a reemplazar, salvo que esté agregado en Gmail como "Enviar como".`);
        }
    }

    if (enProduccion(env)) {
        const url = urlFrontend(env);
        if (!/^https:\/\//.test(url) || /\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url)) {
            avisos.push(`Los links del email llevan a ${url}: poné en APP_URL la dirección pública de la web (con https).`);
        }
    }
    return { listo: true, avisos };
}

/**
 * Explica en castellano por qué falló el envío (sin la contraseña). Reconoce los errores de
 * nodemailer (code) y las respuestas del servidor (responseCode).
 */
function explicarErrorSmtp(error, env = process.env) {
    const codigo = error && error.code;
    const respuesta = error && error.responseCode;
    const servidor = `${env.SMTP_HOST || '(sin SMTP_HOST)'}:${configuracionSmtp(env).port}`;
    const mensaje = String((error && error.message) || '');

    if (codigo === 'EAUTH' || respuesta === 535 || respuesta === 534) {
        return 'El servidor rechazó el usuario o la contraseña (SMTP_USER y SMTP_PASS). Con Gmail hace falta una contraseña de aplicación, no la de la cuenta.';
    }
    if (codigo === 'EDNS' || /ENOTFOUND|EAI_AGAIN/.test(mensaje)) {
        return `No se encontró el servidor "${env.SMTP_HOST || ''}": revisá SMTP_HOST.`;
    }
    if (/ECONNREFUSED/.test(mensaje) || codigo === 'ECONNREFUSED') {
        return `${servidor} rechazó la conexión: revisá SMTP_HOST y SMTP_PORT (465 o 587 según el servicio).`;
    }
    if (/wrong version number|ssl3_get_record|tls|certificate/i.test(mensaje) && codigo !== 'ETIMEDOUT') {
        return `Falló el cifrado con ${servidor}: con el puerto 465 va SMTP_SECURE=true y con el 587, false.`;
    }
    if (codigo === 'ETIMEDOUT' || codigo === 'ESOCKET' || codigo === 'ECONNECTION') {
        return `${servidor} no respondió a tiempo: revisá el puerto y que la red del servidor deje salir conexiones a ese puerto.`;
    }
    if (codigo === 'EENVELOPE' || respuesta === 550 || respuesta === 553 || respuesta === 554) {
        return 'El servidor no aceptó el remitente o el destinatario: EMAIL_REMITENTE tiene que ser una dirección autorizada en el servicio de email.';
    }
    if (respuesta === 421 || respuesta === 450 || respuesta === 451 || respuesta === 452) {
        return 'El servidor de email está ocupado o limitó los envíos: se puede volver a intentar en un rato.';
    }
    const sinClave = [env.SMTP_PASS, claveSmtp(env)].filter(Boolean).reduce((texto, clave) => texto.split(clave).join('***'), mensaje);
    return `No se pudo enviar el email (${codigo || respuesta || 'error'}): ${sinClave}`;
}

// Escapa el texto que se inserta en el HTML del email
const escaparHtml = (texto) => String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Asunto, texto plano y HTML del email de recuperación
function armarEmailRecuperacion({ username, link, minutos }) {
    const asunto = 'MixxMatch: creá una contraseña nueva';
    const texto = [
        `Hola ${username}:`,
        '',
        'Pediste recuperar el acceso a tu cuenta de MixxMatch. Abrí este link para crear una contraseña nueva:',
        link,
        '',
        `El link vence en ${minutos} minutos y sirve una sola vez.`,
        'Si no fuiste vos, ignorá este email: tu contraseña no cambia.'
    ].join('\n');
    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:32px;border-radius:32px;border:1px solid #e5e7eb;color:#111827">
  <h1 style="font-size:22px;font-weight:800;margin:0 0 12px">Hola ${escaparHtml(username)}</h1>
  <p style="font-size:14px;line-height:1.6;margin:0 0 24px">Pediste recuperar el acceso a tu cuenta de MixxMatch. Tocá el botón para crear una contraseña nueva.</p>
  <a href="${escaparHtml(link)}" style="display:inline-block;padding:14px 28px;border-radius:14px;background:linear-gradient(90deg,#4f46e5,#e11d48);background-color:#4f46e5;color:#fff;font-weight:800;font-size:14px;text-decoration:none">Crear contraseña nueva</a>
  <p style="font-size:12px;line-height:1.6;color:#6b7280;margin:24px 0 0">El link vence en ${minutos} minutos y sirve una sola vez. Si no fuiste vos, ignorá este email: tu contraseña no cambia.</p>
</div>`;
    return { asunto, texto, html };
}

// Envía el email de recuperación (o muestra el link en consola si no hay SMTP, solo en desarrollo)
async function enviarEmailRecuperacion({ email, username, token, minutos }) {
    const link = linkRestablecer(token);
    const { asunto, texto, html } = armarEmailRecuperacion({ username, link, minutos });

    if (esDireccionDePrueba(email)) {
        if (enProduccion()) console.log('[EMAIL] Dirección de un dominio de prueba: no se envía');
        else console.log(`[EMAIL no enviado: dominio de prueba] Recuperación para ${username}: ${link}`);
        return;
    }
    if (!smtpConfigurado()) {
        if (enProduccion()) {
            console.error('[EMAIL] Falta configurar SMTP_HOST: no se pudo enviar el email de recuperación.');
            return;
        }
        console.log(`[EMAIL simulado: falta SMTP_HOST] Recuperación para ${username}: ${link}`);
        return;
    }

    await obtenerTransporte().sendMail({ from: remitente(), to: email, subject: asunto, text: texto, html });
    console.log('[EMAIL] Email de recuperación enviado');
}

// Email de prueba de `npm run email:probar`
async function enviarEmailPrueba(destino) {
    await obtenerTransporte().sendMail({
        from: remitente(),
        to: destino,
        subject: 'MixxMatch: prueba de email',
        text: 'Si te llegó este email, la recuperación de contraseña de MixxMatch puede enviar los suyos.'
    });
}

/**
 * Al arrancar el backend: muestra los avisos de la configuración y, si hay SMTP, prueba la
 * conexión y el usuario (sin enviar nada). Nunca frena el arranque.
 */
async function revisarAlArrancar() {
    const { listo, avisos } = revisarConfiguracion();
    for (const aviso of avisos) (enProduccion() ? console.warn : console.log)(`[EMAIL] ${aviso}`);
    if (!listo) return;
    try {
        await obtenerTransporte().verify();
        console.log(`[EMAIL] Conexión con ${process.env.SMTP_HOST} verificada`);
    } catch (error) {
        console.warn(`[EMAIL] ${explicarErrorSmtp(error)}`);
    }
}

module.exports = {
    enviarEmailRecuperacion, enviarEmailPrueba, armarEmailRecuperacion, linkRestablecer, urlFrontend, smtpConfigurado, esDireccionDePrueba,
    configuracionSmtp, revisarConfiguracion, explicarErrorSmtp, revisarAlArrancar, remitente
};
