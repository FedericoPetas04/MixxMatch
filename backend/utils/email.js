// =========================================================================
// MIXXMATCH BACKEND - ENVÍO DE EMAILS (RECUPERAR LA CONTRASEÑA)
// Se configura con SMTP_* en el .env (por ejemplo, Gmail con una contraseña de aplicación).
// Sin SMTP_HOST, en desarrollo el email no se envía: el link se muestra en la consola del
// backend para poder probar el flujo. En producción (NODE_ENV=production) no se muestra nunca.
// =========================================================================

const nodemailer = require('nodemailer');

let transporte = null;

// true si hay un servidor SMTP configurado en el .env
const smtpConfigurado = () => Boolean(process.env.SMTP_HOST);

// Crea (una sola vez) la conexión SMTP de nodemailer
function obtenerTransporte() {
    if (!transporte) {
        const puerto = Number(process.env.SMTP_PORT) || 587;
        transporte = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: puerto,
            secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
            auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
        });
    }
    return transporte;
}

// URL pública del frontend para armar los links (APP_URL o el primer origen http de FRONTEND_URL)
function urlFrontend() {
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
    const web = (process.env.FRONTEND_URL || '').split(',').map(o => o.trim()).find(o => /^https?:\/\//.test(o));
    return (web || 'http://localhost:5173').replace(/\/+$/, '');
}

// El token va en el fragmento (#): el navegador no lo manda a ningún servidor ni queda en logs de acceso
const linkRestablecer = (token) => `${urlFrontend()}/restablecer#token=${token}`;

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

    if (!smtpConfigurado()) {
        if (process.env.NODE_ENV === 'production') {
            console.error('[EMAIL] Falta configurar SMTP_HOST: no se pudo enviar el email de recuperación.');
            return;
        }
        console.log(`[EMAIL simulado: falta SMTP_HOST] Recuperación para ${username}: ${link}`);
        return;
    }

    await obtenerTransporte().sendMail({
        from: process.env.EMAIL_REMITENTE || process.env.SMTP_USER,
        to: email,
        subject: asunto,
        text: texto,
        html
    });
    console.log('[EMAIL] Email de recuperación enviado');
}

module.exports = { enviarEmailRecuperacion, armarEmailRecuperacion, linkRestablecer, urlFrontend, smtpConfigurado };
