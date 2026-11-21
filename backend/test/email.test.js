// =========================================================================
// MIXXMATCH BACKEND - TESTS DEL EMAIL
// Revisión de la configuración SMTP, explicación de los errores y envío de verdad a un servidor
// SMTP de prueba que corre dentro del test (con y sin usuario y contraseña), incluido el pedido de
// recuperación completo con una base simulada: el link del email trae el token cuyo hash se guardó.
// Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');

// La base simulada reemplaza a db.js antes de cargar el controlador (así no se conecta a nada)
const consultas = [];
const USUARIO_DB = { id: '00000000-0000-4000-8000-0000000000aa', username: 'audiofilo', email: 'audiofilo@correo-de-prueba.ar' };
const rutaDb = path.join(__dirname, '../db.js');
require.cache[rutaDb] = {
    id: rutaDb, filename: rutaDb, loaded: true,
    exports: {
        query: async (sql, params) => {
            consultas.push({ sql, params });
            if (/^SELECT id, username, email FROM usuarios/.test(sql)) {
                return { rows: params[0].toLowerCase() === USUARIO_DB.email ? [USUARIO_DB] : [], rowCount: 0 };
            }
            return { rows: [], rowCount: 1 };
        }
    }
};

const email = require('../utils/email');
const { solicitarRecuperacion } = require('../controllers/recuperacionControllers');

// Cambia variables de entorno durante una función y después las deja como estaban
async function conEntorno(valores, fn) {
    const antes = Object.fromEntries(Object.keys(valores).map(k => [k, process.env[k]]));
    for (const [k, v] of Object.entries(valores)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    try { return await fn(); } finally {
        for (const [k, v] of Object.entries(antes)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    }
}

// Servidor SMTP mínimo: guarda cada email recibido. Con usuario, pide AUTH PLAIN.
function servidorSmtp({ usuario, clave } = {}) {
    const recibidos = [];
    let esperando = [];
    const servidor = net.createServer(socket => {
        socket.setEncoding('utf8');
        let buffer = '';
        let enDatos = false;
        let datos = '';
        let esperandoClave = false;
        let sobre = { de: '', para: [] };
        const responder = linea => socket.write(`${linea}\r\n`);
        const verificar = b64 => {
            const [, u, c] = Buffer.from(b64, 'base64').toString('utf8').split('\0');
            responder(u === usuario && c === clave ? '235 Autenticado' : '535 Usuario o clave incorrectos');
        };
        responder('220 smtp-de-prueba ESMTP');
        socket.on('data', parte => {
            buffer += parte;
            let fin;
            while ((fin = buffer.indexOf('\r\n')) >= 0) {
                const linea = buffer.slice(0, fin);
                buffer = buffer.slice(fin + 2);
                if (enDatos) {
                    if (linea === '.') {
                        enDatos = false;
                        recibidos.push({ ...sobre, datos });
                        sobre = { de: '', para: [] };
                        datos = '';
                        responder('250 Recibido');
                        esperando.forEach(r => r());
                        esperando = [];
                    } else {
                        datos += (linea.startsWith('..') ? linea.slice(1) : linea) + '\n';
                    }
                    continue;
                }
                if (esperandoClave) { esperandoClave = false; verificar(linea); continue; }
                const comando = linea.slice(0, 4).toUpperCase();
                if (comando === 'EHLO') socket.write(`250-smtp-de-prueba\r\n${usuario ? '250-AUTH PLAIN\r\n' : ''}250 8BITMIME\r\n`);
                else if (comando === 'HELO') responder('250 smtp-de-prueba');
                else if (comando === 'AUTH') { const b64 = linea.split(' ')[2]; if (b64) verificar(b64); else { esperandoClave = true; responder('334 '); } }
                else if (comando === 'MAIL') { sobre.de = linea; responder('250 OK'); }
                else if (comando === 'RCPT') { sobre.para.push(linea); responder('250 OK'); }
                else if (comando === 'DATA') { enDatos = true; responder('354 Termina con un punto'); }
                else if (comando === 'QUIT') { responder('221 Chau'); socket.end(); }
                else responder('250 OK');
            }
        });
    });
    return new Promise(resolver => servidor.listen(0, '127.0.0.1', () => resolver({
        puerto: servidor.address().port,
        recibidos,
        // Espera el próximo email (o falla si no llega a tiempo)
        siguiente: (ms = 5000) => new Promise((ok, mal) => {
            const t = setTimeout(() => mal(new Error('No llegó ningún email')), ms);
            esperando.push(() => { clearTimeout(t); ok(recibidos[recibidos.length - 1]); });
        }),
        cerrar: () => new Promise(r => servidor.close(r))
    })));
}

// Cuerpos decodificados (quoted-printable o base64) y encabezados de un email recibido
function leerEmail(datos) {
    const qp = texto => Buffer.from(texto.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
    const cuerpos = [];
    const partes = /Content-Transfer-Encoding: (quoted-printable|base64|7bit)\n(?:[^\n]+\n)*\n([\s\S]*?)(?=\n--|\s*$)/gi;
    let m;
    while ((m = partes.exec(datos))) {
        const codificacion = m[1].toLowerCase();
        cuerpos.push(codificacion === 'base64' ? Buffer.from(m[2].replace(/\s+/g, ''), 'base64').toString('utf8') : codificacion === 'quoted-printable' ? qp(m[2]) : m[2]);
    }
    const encabezado = nombre => {
        const linea = new RegExp(`^${nombre}: (.*(?:\\n[ \\t].*)*)`, 'mi').exec(datos);
        return linea ? linea[1].replace(/\n[ \t]/g, ' ').replace(/=\?UTF-8\?Q\?([^?]*)\?=\s*/gi, (_, t) => qp(t.replace(/_/g, ' '))) : '';
    };
    return { cuerpos, asunto: encabezado('Subject'), de: encabezado('From'), para: encabezado('To') };
}

const BASE = { NODE_ENV: undefined, SMTP_HOST: undefined, SMTP_PORT: undefined, SMTP_SECURE: undefined, SMTP_USER: undefined, SMTP_PASS: undefined, EMAIL_REMITENTE: undefined, APP_URL: undefined, FRONTEND_URL: undefined };

test('sin SMTP, en desarrollo los links van a la consola y en producción se avisa que nadie puede recuperar la cuenta', () => {
    const dev = email.revisarConfiguracion({});
    assert.equal(dev.listo, false);
    assert.match(dev.avisos[0], /consola/);
    const prod = email.revisarConfiguracion({ NODE_ENV: 'production' });
    assert.equal(prod.listo, false);
    assert.match(prod.avisos[0], /nadie puede recuperar/);
});

test('una configuración completa no tiene avisos; los errores comunes se señalan', () => {
    const bien = { SMTP_HOST: 'smtp.ejemplo.test', SMTP_PORT: '465', SMTP_USER: 'yo@ejemplo.test', SMTP_PASS: 'x', EMAIL_REMITENTE: 'MixxMatch <no-responder@ejemplo.test>' };
    assert.deepEqual(email.revisarConfiguracion(bien), { listo: true, avisos: [] });
    const avisos = cambio => email.revisarConfiguracion({ ...bien, ...cambio }).avisos.join(' | ');
    assert.match(avisos({ SMTP_PORT: 'muchos' }), /SMTP_PORT no es un puerto válido/);
    assert.match(avisos({ SMTP_SECURE: 'false' }), /puerto 465 .* SMTP_SECURE tiene que ser true/);
    assert.match(avisos({ SMTP_PORT: '587', SMTP_SECURE: 'true' }), /587 .* tiene que ser false/);
    assert.match(avisos({ SMTP_SECURE: 'si' }), /"true" o "false"/);
    assert.match(avisos({ SMTP_PASS: '' }), /falta SMTP_PASS/);
    assert.match(avisos({ EMAIL_REMITENTE: 'MixxMatch' }), /no es un email válido/);
    assert.match(avisos({ EMAIL_REMITENTE: '', SMTP_USER: '', SMTP_PASS: '' }), /Falta el remitente/);
});

test('en producción, los links del email tienen que ir a la web pública con https', () => {
    const bien = { NODE_ENV: 'production', SMTP_HOST: 'smtp.ejemplo.test', SMTP_USER: 'yo@ejemplo.test', SMTP_PASS: 'x' };
    assert.match(email.revisarConfiguracion(bien).avisos.join(' '), /localhost:5173: poné en APP_URL/);
    assert.match(email.revisarConfiguracion({ ...bien, APP_URL: 'http://mixxmatch.ejemplo.test' }).avisos.join(' '), /APP_URL/);
    assert.deepEqual(email.revisarConfiguracion({ ...bien, APP_URL: 'https://mixxmatch.ejemplo.test' }).avisos, []);
    assert.deepEqual(email.revisarConfiguracion({ ...bien, FRONTEND_URL: 'app://mixxmatch,https://mixxmatch.ejemplo.test' }).avisos, []);
});

test('con Gmail: la contraseña de aplicación se acepta con espacios y se avisa si no lo parece', () => {
    const gmail = { SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: 'mixx@gmail.com', SMTP_PASS: 'abcd efgh ijkl mnop' };
    assert.equal(email.configuracionSmtp(gmail).auth.pass, 'abcdefghijklmnop');
    assert.equal(email.remitente(gmail), 'MixxMatch <mixx@gmail.com>');
    assert.deepEqual(email.revisarConfiguracion(gmail), { listo: true, avisos: [] });
    assert.match(email.revisarConfiguracion({ ...gmail, SMTP_PASS: 'MiClaveDeSiempre1!' }).avisos.join(' '), /16 letras/);
    assert.match(email.revisarConfiguracion({ ...gmail, EMAIL_REMITENTE: 'MixxMatch <otro@ejemplo.test>' }).avisos.join(' '), /se va a reemplazar/);
    assert.deepEqual(email.revisarConfiguracion({ ...gmail, EMAIL_REMITENTE: 'Mixx <MIXX@gmail.com>' }).avisos, []);
    // En otros servidores la contraseña no se toca
    assert.equal(email.configuracionSmtp({ ...gmail, SMTP_HOST: 'smtp.ejemplo.test' }).auth.pass, 'abcd efgh ijkl mnop');
    assert.ok(!email.explicarErrorSmtp({ message: 'eco abcdefghijklmnop' }, gmail).includes('abcdefghijklmnop'));
});

test('las opciones de la conexión deducen el cifrado del puerto y no esperan minutos', () => {
    assert.equal(email.configuracionSmtp({ SMTP_HOST: 'h', SMTP_PORT: '465' }).secure, true);
    assert.equal(email.configuracionSmtp({ SMTP_HOST: 'h' }).port, 587);
    assert.equal(email.configuracionSmtp({ SMTP_HOST: 'h' }).secure, false);
    assert.equal(email.configuracionSmtp({ SMTP_HOST: 'h', SMTP_PORT: '465', SMTP_SECURE: 'false' }).secure, false);
    assert.equal(email.configuracionSmtp({ SMTP_HOST: 'h' }).auth, undefined);
    const conUsuario = email.configuracionSmtp({ SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p' });
    assert.deepEqual(conUsuario.auth, { user: 'u', pass: 'p' });
    assert.ok(conUsuario.connectionTimeout <= 15_000 && conUsuario.socketTimeout <= 30_000);
});

test('cada error del servidor de email se explica sin mostrar la contraseña', () => {
    const env = { SMTP_HOST: 'smtp.ejemplo.test', SMTP_PORT: '587', SMTP_PASS: 'clave-secreta' };
    const explicar = error => email.explicarErrorSmtp(error, env);
    assert.match(explicar({ code: 'EAUTH', responseCode: 535 }), /usuario o la contraseña.*contraseña de aplicación/);
    assert.match(explicar({ code: 'EDNS', message: 'getaddrinfo ENOTFOUND smtp.ejemplo.test' }), /No se encontró el servidor "smtp.ejemplo.test"/);
    assert.match(explicar({ code: 'ESOCKET', message: 'connect ECONNREFUSED 1.2.3.4:587' }), /rechazó la conexión/);
    assert.match(explicar({ code: 'ESOCKET', message: 'wrong version number' }), /cifrado.*465 va SMTP_SECURE=true/);
    assert.match(explicar({ code: 'ETIMEDOUT', message: 'Connection timeout' }), /no respondió a tiempo/);
    assert.match(explicar({ code: 'EENVELOPE', responseCode: 553 }), /remitente o el destinatario/);
    assert.match(explicar({ responseCode: 421 }), /ocupado/);
    const otro = explicar({ code: 'EOTRO', message: 'falló con clave-secreta' });
    assert.ok(!otro.includes('clave-secreta'));
    assert.match(otro, /\*\*\*/);
});

test('el email de recuperación llega al servidor SMTP con el remitente, el asunto y el link', async () => {
    const smtp = await servidorSmtp();
    try {
        await conEntorno({ ...BASE, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.puerto), EMAIL_REMITENTE: 'MixxMatch <no-responder@ejemplo.test>', APP_URL: 'https://mixxmatch.ejemplo.test' }, async () => {
            const llegada = smtp.siguiente();
            await email.enviarEmailRecuperacion({ email: 'destino@correo-de-prueba.ar', username: 'audiofilo', token: 'TOKEN-de-prueba_123', minutos: 30 });
            const recibido = leerEmail((await llegada).datos);
            assert.match(smtp.recibidos[0].para[0], /destino@correo-de-prueba\.ar/);
            assert.match(recibido.de, /no-responder@ejemplo\.test/);
            assert.equal(recibido.asunto, 'MixxMatch: creá una contraseña nueva');
            const link = 'https://mixxmatch.ejemplo.test/restablecer#token=TOKEN-de-prueba_123';
            assert.equal(recibido.cuerpos.length, 2);
            assert.ok(recibido.cuerpos.every(c => c.includes(link)), 'el link va en el texto y en el HTML');
        });
    } finally {
        await smtp.cerrar();
    }
});

test('con usuario y contraseña: la clave equivocada se explica y la correcta envía', async () => {
    const smtp = await servidorSmtp({ usuario: 'yo@ejemplo.test', clave: 'la-buena' });
    try {
        const entorno = { ...BASE, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.puerto), SMTP_USER: 'yo@ejemplo.test' };
        await conEntorno({ ...entorno, SMTP_PASS: 'la-mala' }, async () => {
            await assert.rejects(email.enviarEmailPrueba('destino@correo-de-prueba.ar'), error => {
                assert.match(email.explicarErrorSmtp(error), /usuario o la contraseña/);
                return true;
            });
        });
        await conEntorno({ ...entorno, SMTP_PASS: 'la-buena' }, async () => {
            const llegada = smtp.siguiente();
            await email.enviarEmailPrueba('destino@correo-de-prueba.ar');
            assert.equal(leerEmail((await llegada).datos).asunto, 'MixxMatch: prueba de email');
            assert.match(smtp.recibidos[0].de, /yo@ejemplo\.test/, 'sin EMAIL_REMITENTE, envía desde SMTP_USER');
            assert.equal(leerEmail(smtp.recibidos[0].datos).de, 'MixxMatch <yo@ejemplo.test>');
        });
    } finally {
        await smtp.cerrar();
    }
});

test('al arrancar se avisa lo que falta y, con SMTP, se prueba la conexión', async () => {
    const smtp = await servidorSmtp();
    const lineas = [];
    const originales = { log: console.log, warn: console.warn };
    console.log = (...a) => lineas.push(a.join(' '));
    console.warn = (...a) => lineas.push(a.join(' '));
    try {
        await conEntorno({ ...BASE, NODE_ENV: 'production' }, () => email.revisarAlArrancar());
        assert.match(lineas.join('\n'), /\[EMAIL\] Falta SMTP_HOST/);
        lineas.length = 0;
        await conEntorno({ ...BASE, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.puerto), EMAIL_REMITENTE: 'no-responder@ejemplo.test' }, () => email.revisarAlArrancar());
        assert.match(lineas.join('\n'), /Conexión con 127\.0\.0\.1 verificada/);
        assert.equal(smtp.recibidos.length, 0, 'probar la conexión no envía nada');
    } finally {
        Object.assign(console, originales);
        await smtp.cerrar();
    }
});

test('a las direcciones de dominios de prueba no se les manda nada; en desarrollo el link va a la consola', async () => {
    for (const direccion of ['e2e_abc@example.test', 'a@example.com', 'b@sub.example.org', 'c@algo.invalid', 'd@localhost', 'e@x.example']) {
        assert.equal(email.esDireccionDePrueba(direccion), true, direccion);
    }
    for (const direccion of ['yo@gmail.com', 'yo@example.com.ar', 'yo@testing.com', 'yo@mi-example.com']) {
        assert.equal(email.esDireccionDePrueba(direccion), false, direccion);
    }
    const smtp = await servidorSmtp();
    const lineas = [];
    const original = console.log;
    console.log = (...a) => lineas.push(a.join(' '));
    try {
        await conEntorno({ ...BASE, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.puerto) }, () =>
            email.enviarEmailRecuperacion({ email: 'e2e_x@example.test', username: 'e2e_x', token: 'T', minutos: 30 }));
        await new Promise(r => setTimeout(r, 200));
        assert.equal(smtp.recibidos.length, 0);
        assert.match(lineas.join('\n'), /dominio de prueba.*restablecer#token=T/);
    } finally {
        console.log = original;
        await smtp.cerrar();
    }
});

test('con Gmail sin la cuenta o la contraseña todavía, en desarrollo el link sigue yendo a la consola', async () => {
    const gmail = { ...BASE, SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: '', SMTP_PASS: '' };
    const revision = email.revisarConfiguracion(gmail);
    assert.equal(revision.listo, false);
    assert.match(revision.avisos[0], /faltan SMTP_USER .* y SMTP_PASS .*consola/);
    assert.match(email.revisarConfiguracion({ ...gmail, SMTP_USER: 'mixx@gmail.com', NODE_ENV: 'production' }).avisos[0], /Con Gmail falta SMTP_PASS .*no se envían/);
    const lineas = [];
    const original = console.log;
    console.log = (...a) => lineas.push(a.join(' '));
    try {
        await conEntorno(gmail, () => email.enviarEmailRecuperacion({ email: 'yo@correo-de-prueba.ar', username: 'yo', token: 'T2', minutos: 30 }));
        assert.match(lineas.join('\n'), /\[EMAIL simulado.*restablecer#token=T2/);
    } finally {
        console.log = original;
    }
});

test('el pedido de recuperación manda un link cuyo token es el que quedó (hasheado) en la base', async () => {
    const smtp = await servidorSmtp();
    const respuesta = () => {
        const r = { estado: 0, cuerpo: null };
        r.status = s => { r.estado = s; return r; };
        r.json = c => { r.cuerpo = c; return r; };
        return r;
    };
    try {
        await conEntorno({ ...BASE, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.puerto), EMAIL_REMITENTE: 'no-responder@ejemplo.test', APP_URL: 'https://mixxmatch.ejemplo.test' }, async () => {
            const original = console.log;
            console.log = () => {};
            try {
                // Un email que no está registrado: misma respuesta y ningún email
                const sinCuenta = respuesta();
                await solicitarRecuperacion({ body: { email: 'nadie@ejemplo.test' } }, sinCuenta, assert.fail);
                await new Promise(r => setTimeout(r, 300));
                assert.equal(smtp.recibidos.length, 0);

                const conCuenta = respuesta();
                const llegada = smtp.siguiente();
                await solicitarRecuperacion({ body: { email: 'AudioFilo@Correo-De-Prueba.ar' } }, conCuenta, assert.fail);
                assert.equal(conCuenta.estado, 200);
                assert.deepEqual(conCuenta.cuerpo, sinCuenta.cuerpo);

                const recibido = await llegada;
                assert.match(recibido.para[0], /audiofilo@correo-de-prueba\.ar/);
                const token = /restablecer#token=([\w-]{43})/.exec(leerEmail(recibido.datos).cuerpos[0])[1];
                const guardado = consultas.find(c => /^INSERT INTO recuperaciones_password/.test(c.sql.trim()));
                assert.equal(guardado.params[1], crypto.createHash('sha256').update(token).digest('hex'));
                assert.ok(!consultas.some(c => (c.params || []).includes(token)), 'el token en claro no va a la base');
            } finally {
                console.log = original;
            }
        });
    } finally {
        await smtp.cerrar();
    }
});
