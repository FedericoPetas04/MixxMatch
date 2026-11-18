// =========================================================================
// MIXXMATCH E2E - LIMPIEZA
// Borra los usuarios de prueba (y en cascada sus perfiles, setups, inventario y equipos propios).
// =========================================================================

import fs from 'node:fs';
import path from 'node:path';
import { ARCHIVO_ESTADO, borrarUsuariosPrueba, cerrarBase } from './apoyo';

// Corre una vez al final, aunque algún test falle
export default async function globalTeardown() {
  const borrados = await borrarUsuariosPrueba();
  console.log(`[e2e] Usuarios de prueba borrados: ${borrados}`);
  await cerrarBase();
  fs.rmSync(path.dirname(ARCHIVO_ESTADO), { recursive: true, force: true });
}
