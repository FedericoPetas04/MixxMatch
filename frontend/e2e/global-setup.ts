// =========================================================================
// MIXXMATCH E2E - PREPARACIÓN
// Crea el usuario de prueba, un perfil de EQ y la sesión guardada que usan los tests.
// =========================================================================

import fs from 'node:fs';
import path from 'node:path';
import { ARCHIVO_ESTADO, ARCHIVO_SESION_WEB, PASSWORD_PRUEBA, WEB, api, borrarUsuariosPrueba, cerrarBase, crearUsuarioPrueba, type UsuarioPrueba } from './apoyo';

// Corre una vez antes de todos los tests
export default async function globalSetup() {
  // Restos de una corrida anterior que se cortó
  await borrarUsuariosPrueba();

  const { id, username, email } = await crearUsuarioPrueba();
  const login = await api('/usuarios/login', { method: 'POST', body: { email, password: PASSWORD_PRUEBA } });
  if (login.status !== 200) throw new Error(`No se pudo iniciar sesión con el usuario de prueba (${login.status}): ${JSON.stringify(login.data)}`);
  const { token, usuario } = login.data;

  const auriculares = await api<{ headphones: { id: number }[] }>('/headphones');
  const headphoneId = auriculares.data.headphones[0].id;
  const perfilNombre = 'Perfil E2E';
  const perfil = await api(`/usuarios/${id}/custom-configs`, {
    method: 'POST',
    token,
    body: {
      headphone_id: headphoneId,
      config_name: perfilNombre,
      is_active: true,
      peq_settings: [
        { band: 1, type: 'LowShelf', frequency: 105, gain: 3, q_factor: 0.71 },
        { band: 2, type: 'Peak', frequency: 3000, gain: -2.5, q_factor: 1.4 }
      ]
    }
  });
  if (perfil.status !== 201) throw new Error(`No se pudo crear el perfil de prueba (${perfil.status}): ${JSON.stringify(perfil.data)}`);
  const perfilId = (perfil.data.config ?? perfil.data.configuracion ?? perfil.data.config_creada ?? perfil.data).id;

  const estado: UsuarioPrueba = { id, username, email, password: PASSWORD_PRUEBA, token, perfilId, perfilNombre, headphoneId };
  fs.mkdirSync(path.dirname(ARCHIVO_ESTADO), { recursive: true });
  fs.writeFileSync(ARCHIVO_ESTADO, JSON.stringify(estado, null, 2), { mode: 0o600 });

  // Sesión del navegador: el frontend guarda el token y el usuario en localStorage
  fs.writeFileSync(ARCHIVO_SESION_WEB, JSON.stringify({
    cookies: [],
    origins: [{
      origin: WEB,
      localStorage: [
        { name: 'token', value: token },
        { name: 'usuario', value: JSON.stringify(usuario) }
      ]
    }]
  }), { mode: 0o600 });

  await cerrarBase();
}
