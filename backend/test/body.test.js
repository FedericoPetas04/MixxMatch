// =========================================================================
// MIXXMATCH BACKEND - TESTS DEL CUERPO DE LA PETICIÓN
// Una petición sin JSON tiene que llegar a los controladores con un objeto vacío. Correr con: npm test
// =========================================================================

const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { asegurarCuerpo } = require('../middlewares/bodyMiddleware');

// Levanta una API mínima en un puerto libre que devuelve el cuerpo que recibió
async function pedir(opciones) {
    const app = express();
    app.use(express.json());
    app.use(asegurarCuerpo);
    app.post('/', (req, res) => res.json({ cuerpo: req.body }));
    const servidor = app.listen(0, '127.0.0.1');
    await new Promise(listo => servidor.once('listening', listo));
    try {
        const res = await fetch(`http://127.0.0.1:${servidor.address().port}/`, { method: 'POST', ...opciones });
        return { status: res.status, ...(await res.json()) };
    } finally {
        await new Promise(listo => servidor.close(listo));
    }
}

test('sin cuerpo, los controladores reciben un objeto vacío', async () => {
    assert.deepEqual(await pedir({}), { status: 200, cuerpo: {} });
});

test('un cuerpo que no es JSON también llega como objeto vacío', async () => {
    assert.deepEqual(await pedir({ headers: { 'Content-Type': 'text/plain' }, body: 'hola' }), { status: 200, cuerpo: {} });
});

test('un cuerpo JSON llega sin cambios', async () => {
    const datos = { email: 'usuario@ejemplo.com' };
    assert.deepEqual(
        await pedir({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) }),
        { status: 200, cuerpo: datos }
    );
});
