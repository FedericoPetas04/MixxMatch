// =========================================================================
// MIXXMATCH BACKEND - SCRIPT: DAR ROL DE ADMINISTRADOR
// Otorga el rol "admin" a un usuario ya registrado.
// Uso: npm run crear-admin -- usuario@email.com
// =========================================================================

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = require('../db');

// Busca el usuario por email y le cambia el rol
async function crearAdmin() {
  const email = process.argv[2];

  if (!email) {
    console.error('Uso: npm run crear-admin -- usuario@email.com');
    process.exit(1);
  }

  try {
    const resultado = await db.query(
      `UPDATE usuarios SET role = 'admin' WHERE LOWER(email) = LOWER($1) RETURNING id, username`,
      [email]
    );

    if (resultado.rowCount === 0) {
      console.error('❌ No existe un usuario con ese email.');
    } else {
      console.log(`✅ ${resultado.rows[0].username} ahora es admin. Debe volver a iniciar sesión.`);
    }
  } catch (error) {
    console.error('❌ Error asignando el rol admin:', error);
  } finally {
    process.exit();
  }
}

crearAdmin();
