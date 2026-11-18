// =========================================================================
// MIXXMATCH BACKEND - CONEXIÓN A POSTGRESQL
// Pool de conexiones de node-postgres configurado con las variables DB_* del .env.
// Todos los controladores importan este pool para hacer sus consultas.
// =========================================================================

const { Pool } = require('pg');
require('dotenv').config();

// Configuración de las credenciales de PostgreSQL
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
});

// Si un cliente inactivo pierde la conexión (PostgreSQL se reinicia, se corta la red), el pool emite 'error'.
// Sin este listener Node termina el proceso; con él, el pool descarta ese cliente y abre otro en la próxima consulta.
pool.on('error', (err) => {
    console.error('[DB] Error en un cliente inactivo del pool:', err.message);
});

// Prueba de conexión a la base de datos
pool.query('SELECT NOW()')
    .then(res => {
        console.log('✅ Conexión exitosa a PostgreSQL');
        console.log('Hora actual del servidor de BD:', res.rows[0].now);
    })
    .catch(err => {
        console.error('❌ Error al intentar conectar a PostgreSQL:', err.stack);
    });

module.exports = pool;
