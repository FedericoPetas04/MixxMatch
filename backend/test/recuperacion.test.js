// =========================================================================
// MIXXMATCH BACKEND - TESTS DE LA RECUPERACIÓN DE CONTRASEÑA
// Link, email y tokens (sin base de datos ni SMTP). Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { armarEmailRecuperacion, linkRestablecer, urlFrontend } = require('../utils/email');
const { hashToken, generarToken } = require('../utils/tokens');

test('el link usa APP_URL o el primer origen web de FRONTEND_URL y lleva el token en el fragmento', () => {
    const antes = { APP_URL: process.env.APP_URL, FRONTEND_URL: process.env.FRONTEND_URL };
    try {
        delete process.env.APP_URL;
        process.env.FRONTEND_URL = 'app://mixxmatch, https://mixxmatch.example/';
        assert.equal(urlFrontend(), 'https://mixxmatch.example');
        assert.equal(linkRestablecer('abc'), 'https://mixxmatch.example/restablecer#token=abc');
        process.env.APP_URL = 'http://localhost:5173/';
        assert.equal(linkRestablecer('abc'), 'http://localhost:5173/restablecer#token=abc');
    } finally {
        for (const [k, v] of Object.entries(antes)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    }
});

test('el email escapa el nombre de usuario y avisa el vencimiento', () => {
    const { asunto, texto, html } = armarEmailRecuperacion({ username: '<b>audiofilo</b>', link: 'http://x/restablecer#token=t', minutos: 30 });
    assert.match(asunto, /contraseña nueva/);
    assert.match(texto, /vence en 30 minutos/);
    assert.ok(html.includes('&lt;b&gt;audiofilo&lt;/b&gt;'));
    assert.ok(!html.includes('<b>audiofilo</b>'));
});

test('en la base se guarda el hash SHA-256 del token, no el token', () => {
    const hash = hashToken('token-de-prueba');
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.notEqual(hash, 'token-de-prueba');
    assert.equal(hash, hashToken('token-de-prueba'));
    // 32 bytes en base64url: 43 caracteres, el formato que acepta reset-password
    assert.match(generarToken(), /^[\w-]{43}$/);
    assert.notEqual(generarToken(), generarToken());
});
