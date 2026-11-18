// =========================================================================
// MIXXMATCH BACKEND - SCRIPT: MIGRAR CONTRASEÑAS A BCRYPT
// Hashea con bcrypt todas las contraseñas heredadas que siguen en texto plano.
// Uso: npm run migrar-passwords
// =========================================================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = require('../db');
const { esHashBcrypt, hashearPassword } = require('../utils/passwords');

// Recorre los usuarios y reemplaza cada contraseña en texto plano por su hash
async function migrarPasswords() {
  const client = await db.connect();

  try {
    const { rows } = await client.query('SELECT id, password_hash FROM usuarios');
    const pendientes = rows.filter(u => !esHashBcrypt(u.password_hash));

    console.log(`🔐 ${rows.length} usuarios, ${pendientes.length} con contraseña sin hashear.`);

    await client.query('BEGIN');
    for (const u of pendientes) {
      const hash = await hashearPassword(u.password_hash);
      await client.query('UPDATE usuarios SET password_hash = $1 WHERE id = $2', [hash, u.id]);
    }
    await client.query('COMMIT');

    console.log('🎉 Migración de contraseñas completada.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error migrando contraseñas:', error);
  } finally {
    client.release();
    process.exit();
  }
}

migrarPasswords();
