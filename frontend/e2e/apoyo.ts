// =========================================================================
// MIXXMATCH E2E - APOYO PARA LOS TESTS
// Los tests usan la base de desarrollo (la del .env del backend) con un usuario de prueba propio:
// se crea directo en la base en global-setup (así no se gasta el límite de registros por hora) y se
// borra en global-teardown, con todo lo que cuelga de él. Los usuarios de prueba usan emails
// e2e_*@example.test y nunca tocan otras cuentas.
// =========================================================================

import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ElectronApplication } from '@playwright/test';

const aqui = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(aqui, '..', '..');
const BACKEND = path.join(RAIZ, 'backend');

// Los módulos de la base y de contraseñas se toman del backend (mismas versiones y mismo hash)
const requerirBackend = createRequire(path.join(BACKEND, 'package.json'));
requerirBackend('dotenv').config({ path: path.join(BACKEND, '.env'), quiet: true });
const { Pool } = requerirBackend('pg');
const { hashearPassword } = requerirBackend('./utils/passwords');

export const API = process.env.E2E_API_URL || 'http://localhost:3000';
export const WEB = process.env.E2E_WEB_URL || 'http://localhost:5173';
export const ARCHIVO_ESTADO = path.join(aqui, '.estado', 'usuario.json');
export const ARCHIVO_SESION_WEB = path.join(aqui, '.estado', 'sesion-web.json');

// Contraseña solo para los usuarios de prueba que crean estos tests
export const PASSWORD_PRUEBA = 'E2e-Prueba-MixxMatch-1';

// Datos del usuario de prueba que comparten los tests
export interface UsuarioPrueba {
  id: string;
  username: string;
  email: string;
  password: string;
  token: string;
  perfilId: number;
  perfilNombre: string;
  headphoneId: number;
}

let pool: InstanceType<typeof Pool> | null = null;
// Pool de la base de desarrollo (se crea una sola vez)
export function base() {
  if (!pool) {
    pool = new Pool({
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: Number(process.env.DB_PORT) || 5432,
      max: 2
    });
  }
  return pool;
}
// Cierra el pool al terminar
export async function cerrarBase() {
  await pool?.end();
  pool = null;
}

// Pedido directo a la API (sin pasar por el navegador)
export async function api<T = any>(ruta: string, opciones: { method?: string; body?: unknown; token?: string } = {}): Promise<{ status: number; data: T }> {
  const res = await fetch(API + ruta, {
    method: opciones.method || 'GET',
    headers: {
      ...(opciones.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {})
    },
    body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

// Crea un usuario e2e_*@example.test directo en la base
export async function crearUsuarioPrueba(sufijo = ''): Promise<{ id: string; username: string; email: string }> {
  const marca = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}${sufijo}`;
  const username = `e2e_${marca}`.slice(0, 30);
  const email = `e2e_${marca}@example.test`;
  const hash = await hashearPassword(PASSWORD_PRUEBA);
  const { rows } = await base().query(
    'INSERT INTO usuarios (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
    [username, email, hash]
  );
  return { id: rows[0].id, username, email };
}

// Borra todos los usuarios de prueba (y en cascada todo lo suyo)
export async function borrarUsuariosPrueba() {
  const { rowCount } = await base().query("DELETE FROM usuarios WHERE email LIKE 'e2e\\_%@example.test'");
  return rowCount;
}

// Simula el link del email: guarda el hash de un token conocido, como hace el backend
export async function crearLinkRecuperacion(usuarioId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await base().query(
    "INSERT INTO recuperaciones_password (usuario_id, token_hash, expira_en) VALUES ($1, $2, now() + interval '30 minutes')",
    [usuarioId, hash]
  );
  return token;
}

// Usuario de prueba que dejó global-setup
export function leerUsuario(): UsuarioPrueba {
  return JSON.parse(fs.readFileSync(ARCHIVO_ESTADO, 'utf8'));
}

// Programa de Electron de escritorio/ ('' si falta `npm install` ahí). El paquete no lo baja al
// instalarse, sino la primera vez que se lo pide: por eso se le pregunta a él y no se arma la ruta
// a mano, que en un clon nuevo saltearía los tests. Si la descarga falla, el error se ve.
export function rutaDeElectron(): string {
  try {
    return createRequire(path.join(RAIZ, 'escritorio', 'package.json'))('electron');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') return '';
    throw error;
  }
}

// En WSL sin sudo, Chromium y Electron usan libnss3 y libasound2 desempaquetadas en esta carpeta (ver README)
export function entornoConLibrerias(): NodeJS.ProcessEnv {
  const carpeta = process.env.MIXXMATCH_LIBS_EXTRA || path.join(os.homedir(), '.local/share/mixxmatch-libs/raiz/usr/lib/x86_64-linux-gnu');
  if (!fs.existsSync(carpeta)) return { ...process.env };
  return { ...process.env, LD_LIBRARY_PATH: [carpeta, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') };
}

// La app maximiza la ventana la primera vez si 1440 × 900 no entra en la pantalla, y el gestor de
// ventanas de WSLg achica las ventanas nuevas al tamaño de la pantalla. Los tests que necesitan un
// tamaño fijo (por ejemplo, Mi cadena fija a partir de 1400 px) lo ponen con esto, así no dependen
// del monitor de la PC donde corren. Maximizar y restaurar son asíncronos en el gestor de ventanas:
// se aplica el tamaño hasta que quede quieto en varias lecturas seguidas. Con algunas escalas de
// pantalla el gestor deja la ventana uno o dos píxeles más chica: eso se da por bueno.
export async function fijarTamano(app: ElectronApplication, ancho = 1440, alto = 900, x = 0, y = 0): Promise<void> {
  const limites = { x, y, width: ancho, height: alto };
  let quieto = 0;
  for (let i = 0; i < 60 && quieto < 3; i++) {
    const listo = await app.evaluate(({ BrowserWindow }, pedidos) => {
      const ventana = BrowserWindow.getAllWindows()[0];
      if (!ventana || !ventana.isVisible()) return false;
      const actual = ventana.getBounds();
      const cerca = (a: number, b: number) => Math.abs(a - b) <= 2;
      if (!ventana.isMaximized() && cerca(actual.width, pedidos.width) && cerca(actual.height, pedidos.height)) return true;
      if (ventana.isMaximized()) ventana.unmaximize();
      ventana.setBounds(pedidos);
      return false;
    }, limites);
    quieto = listo ? quieto + 1 : 0;
    await new Promise(resolver => setTimeout(resolver, 200));
  }
  if (quieto < 3) throw new Error(`La ventana no quedó en ${ancho} × ${alto}`);
}
