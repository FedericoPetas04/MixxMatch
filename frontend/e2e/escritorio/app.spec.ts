// =========================================================================
// MIXXMATCH E2E - APP DE ESCRITORIO (ELECTRON)
// Carga el build de escritorio y prueba la app sin tocar la PC: la ventana propia (barra de título,
// barra lateral, Inicio en vivo, panel Mi cadena, uso sin cuenta) y el EQ del sistema. Equalizer APO es una
// carpeta temporal (MIXXMATCH_APO_CONFIG), los ajustes de la app van a otra (MIXXMATCH_DATOS_APP)
// y la salida de audio se simula con un archivo (MIXXMATCH_SALIDA_PRUEBA) que tiene una línea con el
// mismo formato JSON que escribe el ayudante de audio de Windows (nativo/MixxMatchAudio.cs).
// Necesita `npm run build:escritorio` y `npm install` en escritorio/.
// =========================================================================

import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, api, entornoConLibrerias, fijarTamano, leerUsuario, rutaDeElectron } from '../apoyo';

const CARPETA_APP = path.join(RAIZ, 'escritorio');
const ELECTRON = rutaDeElectron();
// Salidas simuladas, como las informa el ayudante (factorForma 3 = auriculares, 1 = parlantes)
const AURICULARES = { id: '{0.0.0.00000000}.{auriculares-prueba}', nombre: 'Auriculares de prueba (USB)', factorForma: 3, apo: true };
const PARLANTES = { id: '{0.0.0.00000000}.{parlantes-prueba}', nombre: 'Parlantes de prueba', factorForma: 1, apo: false };

// Los tests comparten la app abierta y van en orden: cada uno parte de lo que dejó el anterior
// (la sesión, el perfil aplicado). Si uno falla, los que siguen no corren.
test.describe.configure({ mode: 'serial' });

let app: ElectronApplication;
let ventana: Page;
let carpetaTemporal: string;
let carpetaApo: string;
let carpetaDatos: string;
let archivoSalida: string;
let archivoRespaldo: string;

// Contenido actual de MixxMatch.txt (el EQ que "suena")
const eqSonando = () => fs.readFileSync(path.join(carpetaApo, 'MixxMatch.txt'), 'utf8');
// Simula que Windows cambió la salida de audio predeterminada
const cambiarSalida = (actual: typeof AURICULARES) =>
  fs.writeFileSync(archivoSalida, `${JSON.stringify({ tipo: 'estado', predeterminada: actual.id, salidas: [AURICULARES, PARLANTES] })}\n`);

test.beforeAll(async () => {
  test.skip(!fs.existsSync(ELECTRON), 'Falta instalar Electron (npm install en escritorio/)');
  test.skip(!fs.existsSync(path.join(RAIZ, 'frontend', 'dist-escritorio', 'index.html')), 'Falta el build de escritorio (npm run build:escritorio)');

  carpetaTemporal = fs.mkdtempSync(path.join(os.tmpdir(), 'mixxmatch-escritorio-e2e-'));
  carpetaApo = path.join(carpetaTemporal, 'apo');
  carpetaDatos = path.join(carpetaTemporal, 'datos');
  archivoSalida = path.join(carpetaTemporal, 'salida.txt');
  archivoRespaldo = path.join(carpetaTemporal, 'respaldo.json');
  fs.mkdirSync(carpetaApo);
  fs.writeFileSync(path.join(carpetaApo, 'config.txt'), 'Include: example.txt\r\n');
  cambiarSalida(AURICULARES);

  app = await _electron.launch({
    executablePath: ELECTRON,
    args: [CARPETA_APP, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...entornoConLibrerias(),
      MIXXMATCH_APO_CONFIG: carpetaApo,
      MIXXMATCH_DATOS_APP: carpetaDatos,
      MIXXMATCH_SALIDA_PRUEBA: archivoSalida,
      // Exportar e importar ajustes usan este archivo en lugar de abrir el diálogo del sistema
      MIXXMATCH_ARCHIVO_PRUEBA: archivoRespaldo
    }
  });
  ventana = await app.firstWindow();
  await ventana.waitForLoadState('domcontentloaded');
  // Los tests de la disposición cuentan con una ventana de 1440 × 900, sea cual sea la pantalla
  await fijarTamano(app);
});

// Deja la sesión del usuario de prueba, como si hubiera iniciado sesión, y recarga la app
async function iniciarSesion() {
  const usuario = leerUsuario();
  await ventana.evaluate(({ token, usuario }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
  }, { token: usuario.token, usuario: { id: usuario.id, username: usuario.username, email: usuario.email, role: 'user' } });
  await ventana.reload();
}

// Ajustes guardados por la app en su carpeta de datos
const leerAjustes = () => JSON.parse(fs.readFileSync(path.join(carpetaDatos, 'ajustes-escritorio.json'), 'utf8'));
// Barra lateral con las secciones
const secciones = () => ventana.getByRole('navigation', { name: 'Secciones' });

test.afterAll(async () => {
  await app?.close();
  if (carpetaTemporal) fs.rmSync(carpetaTemporal, { recursive: true, force: true });
});

test('arranca en los primeros pasos y después en Inicio, sin cuenta ni landing, con la barra de título propia', async () => {
  // La primera vez (sin perfiles guardados) se ofrecen los primeros pasos; se pueden omitir
  await expect(ventana).toHaveURL('app://mixxmatch/bienvenida');
  await expect(ventana.getByTestId('pantalla-actual')).toHaveText('Primeros pasos');
  await expect(ventana.getByTestId('paso-apo')).toContainText('Instalado en esta PC');
  await expect(ventana.getByTestId('barra-titulo').getByRole('link', { name: 'Volver a la app' })).toHaveCount(0);
  await ventana.getByRole('button', { name: 'Omitir por ahora' }).click();
  await expect.poll(() => leerAjustes().interno.primerArranqueHecho).toBe(true);
  // Omitidos, no se vuelven a ofrecer
  await ventana.reload();

  // La raíz lleva directo a la app: no se ve la landing ni se exige iniciar sesión
  await expect(ventana).toHaveURL('app://mixxmatch/dashboard');
  await expect(ventana.getByTestId('shell-escritorio')).toBeVisible();
  await expect(ventana.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  await expect(secciones().getByRole('button', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
  await expect(ventana.getByTestId('pantalla-actual')).toHaveText('Inicio');
  await expect(ventana).toHaveTitle('Inicio · MixxMatch');

  // La ventana no tiene marco del sistema: la barra de título es de la app y sirve para arrastrarla
  const barra = ventana.getByTestId('barra-titulo');
  await expect(barra).toBeVisible();
  expect(await barra.evaluate(e => getComputedStyle(e).getPropertyValue('-webkit-app-region'))).toBe('drag');
  expect(await barra.getByRole('button', { name: 'Tema de la app' }).evaluate(e => getComputedStyle(e).getPropertyValue('-webkit-app-region'))).toBe('no-drag');
  await expect(barra.getByTestId('estado-conexion')).toHaveAttribute('data-conexion', 'conectado');
  // Las pestañas y el encabezado de la web no están
  await expect(ventana.getByRole('tablist', { name: 'Secciones del dashboard' })).toHaveCount(0);

  // Sin cuenta: se ofrece iniciar sesión, y lo local se ve igual
  await expect(ventana.getByTestId('barra-lateral').getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(ventana.getByTestId('barra-lateral').getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('title', /el EQ del sistema funciona igual/);
  await expect(ventana.getByTestId('inicio-salida')).toHaveText(AURICULARES.nombre);
  const pasos = ventana.getByTestId('inicio-pasos');
  await expect(pasos.locator('[data-paso]')).toHaveCount(2);
  await expect(pasos.locator('[data-paso="primer-perfil"]')).toContainText('Aplicá tu primer EQ');
  await expect(pasos.locator('[data-paso="cuenta"]')).toContainText('opcional');
  await expect(ventana.getByTestId('panel-cadena')).toContainText('la cadena queda guardada en esta PC');
  // El catálogo se puede ver sin cuenta
  await secciones().getByRole('button', { name: 'Catálogo' }).click();
  await expect(ventana).toHaveURL(/tab=catalog/);
  await expect(ventana.getByLabel('Buscar en el catálogo')).toBeVisible();

  // Desde el acceso se vuelve a la app sin iniciar sesión
  await ventana.getByTestId('barra-lateral').getByRole('link', { name: 'Iniciar sesión' }).click();
  await expect(ventana).toHaveURL('app://mixxmatch/auth');
  await expect(ventana.getByTestId('pantalla-actual')).toHaveText('Acceso');
  await ventana.getByTestId('barra-titulo').getByRole('link', { name: 'Volver a la app' }).click();
  await expect(ventana).toHaveURL('app://mixxmatch/dashboard');

  // Con la sesión iniciada aparece la cuenta al pie de la barra lateral
  await iniciarSesion();
  const usuario = leerUsuario();
  const cuenta = ventana.getByRole('button', { name: `Cuenta de ${usuario.username}` });
  await expect(cuenta).toBeVisible();
  await cuenta.click();
  await expect(ventana.getByRole('menuitem', { name: 'Mi cuenta' })).toBeVisible();
  await expect(ventana.getByRole('menuitem', { name: 'Cerrar sesión' })).toBeVisible();
  await ventana.keyboard.press('Escape');
  await expect(ventana.getByRole('menu')).toHaveCount(0);
  await expect(ventana.getByTestId('inicio-pasos').locator('[data-paso="cuenta"]')).toHaveCount(0);
});

test('carga el frontend desde app://mixxmatch con el puente nativo', async () => {
  expect(ventana.url()).toMatch(/^app:\/\/mixxmatch\//);
  const puente = await ventana.evaluate(() => ({
    version: window.mixxmatchEscritorio?.version,
    funciones: Object.keys(window.mixxmatchEscritorio || {})
  }));
  expect(puente.version).toBe('1.0.0');
  expect(puente.funciones).toEqual(expect.arrayContaining([
    'aplicarEqSistema', 'quitarEqSistema', 'estadoEqSistema', 'audio',
    'estadoApp', 'alCambiarEstadoApp', 'usarPerfilGuardado', 'encenderEq', 'asignarPerfilASalida', 'configurarApp',
    'capacidades', 'preferencias', 'diagnostico', 'ventana'
  ]));
  // En las pruebas Equalizer APO es una carpeta: el motor de EQ está disponible también en Linux
  const capacidades = await ventana.evaluate(() => window.mixxmatchEscritorio!.capacidades);
  expect(capacidades).toEqual({
    sistema: process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux',
    motorEq: 'equalizer-apo',
    botonesVentana: process.platform === 'darwin' ? 'izquierda' : 'derecha'
  });
  // Sin acceso a Node desde la página
  expect(await ventana.evaluate(() => typeof (window as any).require)).toBe('undefined');
  // La simulación del Panel DAC ya no existe en el puente
  expect(puente.funciones).not.toContain('obtenerEstadoDac');
});

test('la política de seguridad solo deja correr el código de la app y conectarse a la API', async () => {
  const cabecera = await ventana.evaluate(() => fetch('/').then(r => r.headers.get('content-security-policy')));
  expect(cabecera).toContain("default-src 'none'");
  expect(cabecera).toContain("script-src 'self'");
  expect(cabecera).toContain("connect-src 'self' http://localhost:3000");

  // Un script en línea inyectado en la página no corre
  const corrio = await ventana.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.__inyectado = true';
    document.head.appendChild(script);
    return (window as any).__inyectado === true;
  });
  expect(corrio).toBe(false);
  // Tampoco corre código armado a partir de un texto, ni se puede conectar a otro servidor
  const corrioTexto = await ventana.evaluate(() => new Promise(resolver => {
    try { setTimeout('window.__deTexto = true', 0); } catch { /* bloqueado al programarlo */ }
    setTimeout(() => resolver((window as any).__deTexto === true), 100);
  }));
  expect(corrioTexto).toBe(false);
  expect(await ventana.evaluate(() => fetch('https://example.com/').then(() => 'pasó', () => 'bloqueado'))).toBe('bloqueado');
  // La API sí responde
  expect(await ventana.evaluate(() => fetch('http://localhost:3000/health').then(r => r.status))).toBe(200);
});

test('las preferencias se cambian por el puente, se validan y quedan guardadas', async () => {
  const leerArchivo = leerAjustes;
  const inicial = await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.leer());
  expect(Object.keys(inicial)).toEqual(['general', 'apariencia', 'graficos', 'audio', 'atajos', 'notificaciones', 'actualizaciones', 'privacidad', 'avanzado']);
  expect(inicial).toMatchObject({ audio: { eqAutomatico: true }, atajos: { alternarEq: 'Ctrl+Alt+F9' } });

  // El cambio llega al estado del EQ del sistema y al aviso de preferencias
  const resultado = await ventana.evaluate(async () => {
    const puente = window.mixxmatchEscritorio!;
    const avisos: unknown[] = [];
    const dejar = puente.preferencias.alCambiar(p => avisos.push(p));
    await puente.preferencias.cambiar('atajos.alternarEq', 'Ctrl+Shift+F10');
    await puente.preferencias.cambiar('audio.eqAutomatico', false);
    // El aviso puede llegar un instante después de la respuesta
    for (let i = 0; i < 50 && avisos.length < 2; i++) await new Promise(resolver => setTimeout(resolver, 20));
    dejar();
    const estado = await puente.estadoApp();
    return { avisos, atajo: estado.atajo, eqAutomatico: estado.eqAutomatico };
  });
  expect(resultado.atajo).toBe('Ctrl+Shift+F10');
  expect(resultado.eqAutomatico).toBe(false);
  expect(resultado.avisos.at(-1)).toMatchObject({ audio: { eqAutomatico: false }, atajos: { alternarEq: 'Ctrl+Shift+F10' } });
  expect(leerArchivo()).toMatchObject({ version: 2, preferencias: { audio: { eqAutomatico: false }, atajos: { alternarEq: 'Ctrl+Shift+F10' } } });

  // Lo que no existe o no corresponde se rechaza con un mensaje claro y no cambia nada
  const rechazos = await ventana.evaluate(async () => {
    const puente = window.mixxmatchEscritorio! as any;
    const intentar = (accion: () => Promise<unknown>) => accion().then(() => 'aceptado', (e: Error) => e.message);
    return [
      await intentar(() => puente.preferencias.cambiar('inventada.clave', true)),
      await intentar(() => puente.preferencias.cambiar('__proto__.polluted', true)),
      await intentar(() => puente.preferencias.cambiar('atajos.alternarEq', 'Ctrl+Alt+E')),
      await intentar(() => puente.preferencias.cambiar('audio.eqAutomatico', { valor: true })),
      await intentar(() => puente.preferencias.restablecer('inventada')),
      await intentar(() => puente.configurarApp({ atajo: 'Ctrl+C' })),
      await intentar(() => puente.preferencias.cambiar('apariencia.escala', 125)),
      await intentar(() => puente.preferencias.cambiar('avanzado.apiUrl', 'https://example.com/ruta')),
      await intentar(() => puente.sistema.abrirCarpeta('C:\\Windows'))
    ];
  });
  expect(rechazos).toEqual([
    'Esa preferencia no existe.',
    'Esa preferencia no existe.',
    expect.stringContaining('equivale a AltGr'),
    'Ese valor no sirve para una preferencia.',
    'Esa sección de preferencias no existe.',
    expect.stringContaining('dos modificadores'),
    'Ese valor no sirve para esta preferencia.',
    expect.stringContaining('La dirección del servidor'),
    'La carpeta no está entre las opciones disponibles.'
  ]);

  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.restablecer());
  expect(leerArchivo().preferencias).toEqual(inicial);
});

test('los errores de la ventana quedan en el registro local, sin datos personales', async () => {
  await ventana.evaluate(() => window.mixxmatchEscritorio!.diagnostico.informarError({
    origen: 'pantalla',
    mensaje: 'Falló una pantalla de prueba para usuario@example.test',
    pila: 'Error: prueba\n    at app://mixxmatch/assets/x.js:1:1'
  }));
  const archivo = path.join(carpetaDatos, 'registros', 'mixxmatch.log');
  await expect.poll(() => fs.existsSync(archivo)).toBe(true);
  const entradas = fs.readFileSync(archivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  expect(entradas.at(-1)).toMatchObject({ nivel: 'error', origen: 'ventana:pantalla', mensaje: 'Falló una pantalla de prueba para [email]' });

  // Un informe con campos de más o un origen inventado se rechaza
  const rechazo = await ventana.evaluate(() =>
    (window as any).mixxmatchEscritorio.diagnostico.informarError({ origen: 'inventado', mensaje: 'x' }).then(() => 'aceptado', (e: Error) => e.message));
  expect(rechazo).toBe('El origen no está entre las opciones disponibles.');
});

test('el tema elegido pinta la ventana y se recuerda para el próximo arranque', async () => {
  const fondoDeLaVentana = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor().toLowerCase());
  await ventana.goto('app://mixxmatch/dashboard');

  // Elegir un tema en la barra de título cambia el fondo de la ventana y queda guardado
  const barra = ventana.getByTestId('barra-titulo');
  await barra.getByRole('button', { name: 'Tema de la app' }).click();
  await barra.getByRole('menuitemradio', { name: 'Azul' }).click();
  await expect(barra.getByRole('menu')).toHaveCount(0);
  await expect.poll(() => leerAjustes().interno.tema).toEqual({ fondo: '#020617', texto: '#f8fafc' });
  await expect.poll(fondoDeLaVentana).toBe('#020617');
  expect(await barra.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(2, 6, 23)');

  await barra.getByRole('button', { name: 'Tema de la app' }).click();
  await expect(barra.getByRole('menuitemradio', { name: 'Azul' })).toHaveAttribute('aria-checked', 'true');
  await barra.getByRole('menuitemradio', { name: 'Claro' }).click();
  await expect.poll(() => leerAjustes().interno.tema).toEqual({ fondo: '#fafafa', texto: '#1f2937' });
  await expect.poll(fondoDeLaVentana).toBe('#fafafa');

  // Los colores se validan: solo #rrggbb y sin campos de más
  const rechazos = await ventana.evaluate(async () => {
    const puente = window.mixxmatchEscritorio! as any;
    const intentar = (accion: () => Promise<unknown>) => accion().then(() => 'aceptado', (e: Error) => e.message);
    return [
      await intentar(() => puente.ventana.tema({ fondo: 'red', texto: '#000000' })),
      await intentar(() => puente.ventana.tema({ fondo: '#000000; background: url(x)', texto: '#000000' })),
      await intentar(() => puente.ventana.tema(null))
    ];
  });
  expect(rechazos).toEqual(Array(3).fill('Los colores de la ventana tienen que ser del tipo #rrggbb.'));
  expect(leerAjustes().interno.tema).toEqual({ fondo: '#fafafa', texto: '#1f2937' });
});

test('la barra lateral lleva a cada sección, se pliega y recuerda cómo quedó, igual que Mi cadena', async () => {
  await ventana.goto('app://mixxmatch/dashboard');
  const lateral = ventana.getByTestId('barra-lateral');
  await expect(secciones().getByRole('button')).toHaveText([
    'Inicio', 'Catálogo', 'Sinergia', 'Ecualizar', 'Comparar curvas', 'Probá antes de comprar', 'EQ del sistema', 'Fuentes Hi-Res', 'Dispositivos'
  ]);

  // Sin el ayudante de audio (acá las salidas salen de un archivo), Dispositivos las lista y explica
  // que no se pueden controlar; no deja controles que no hacen nada
  await secciones().getByRole('button', { name: 'Dispositivos' }).click();
  await expect(ventana).toHaveTitle('Dispositivos · MixxMatch');
  await expect(ventana.getByTestId('dispositivos-sin-control')).toBeVisible();
  await expect(ventana.getByRole('listitem', { name: AURICULARES.nombre })).toContainText('Predeterminada');
  await expect(ventana.getByRole('slider')).toHaveCount(0);
  await expect(ventana.getByRole('button', { name: 'Usar como predeterminada' })).toHaveCount(0);
  await ventana.goBack();

  // Cada vista de Ajustar sonido es un ítem: no se repite el selector de vistas de la web
  await secciones().getByRole('button', { name: 'Comparar curvas' }).click();
  await expect(ventana).toHaveURL(/tab=ajustar&vista=comparar/);
  await expect(secciones().getByRole('button', { name: 'Comparar curvas' })).toHaveAttribute('aria-current', 'page');
  await expect(secciones().locator('[aria-current="page"]')).toHaveCount(1);
  await expect(ventana.getByTestId('pantalla-actual')).toHaveText('Comparar curvas');
  await expect(ventana).toHaveTitle('Comparar curvas · MixxMatch');
  await expect(ventana.getByRole('tablist', { name: 'Ajustar sonido' })).toHaveCount(0);
  // El botón "atrás" vuelve a la sección anterior
  await ventana.goBack();
  await expect(secciones().getByRole('button', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');

  // Plegada quedan solo los íconos, con su nombre accesible
  await lateral.getByRole('button', { name: 'Plegar la barra lateral' }).click();
  await expect(lateral).toHaveAttribute('data-plegada', 'true');
  await expect(secciones().getByRole('button', { name: 'Catálogo' })).toHaveText('');
  await expect.poll(async () => (await lateral.boundingBox())!.width).toBeLessThan(80);
  await secciones().getByRole('button', { name: 'Catálogo' }).click();
  await expect(ventana.getByLabel('Buscar en el catálogo')).toBeVisible();

  // Mi cadena: muestra la cadena y el inventario, y se cierra a una franja
  const cadena = ventana.getByTestId('panel-cadena');
  await expect(cadena).toContainText('Cadena de sonido activa');
  await expect(cadena).toContainText('Mi inventario');
  await cadena.getByRole('button', { name: 'Cerrar Mi cadena' }).click();
  await expect(cadena).toHaveAttribute('data-abierto', 'false');
  await expect(cadena).not.toContainText('Cadena de sonido activa');

  // Al volver a abrir la app queda como se dejó
  await ventana.reload();
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'true');
  await expect(ventana.getByTestId('panel-cadena')).toHaveAttribute('data-abierto', 'false');
  await ventana.getByTestId('panel-cadena').getByRole('button', { name: 'Abrir Mi cadena' }).click();
  await ventana.getByTestId('barra-lateral').getByRole('button', { name: 'Mostrar los nombres de las secciones' }).click();
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'false');
  await expect(ventana.getByTestId('panel-cadena')).toContainText('Cadena de sonido activa');

  // El Recomendador se abre desde la barra lateral
  await ventana.getByTestId('barra-lateral').getByRole('button', { name: 'Recomendador' }).click();
  const recomendador = ventana.getByRole('dialog');
  await expect(recomendador).toBeVisible();
  await recomendador.getByRole('button', { name: 'Cerrar' }).click();
  await expect(recomendador).toHaveCount(0);
});

test('con la ventana angosta el contenido conserva su lugar', async () => {
  const cambiarTamano = (ancho: number, alto: number) =>
    app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [ancho, alto]);
  const anchoDelContenido = async () => (await ventana.getByRole('main').boundingBox())!.width;
  await ventana.goto('app://mixxmatch/dashboard');
  const lateral = ventana.getByTestId('barra-lateral');
  const cadena = ventana.getByTestId('panel-cadena');
  await expect(lateral).toHaveAttribute('data-plegada', 'false');
  await expect(cadena).toHaveAttribute('data-flotante', 'false');

  try {
    // La barra lateral queda en íconos (sin botón para desplegarla) y Mi cadena, cerrada
    await cambiarTamano(1100, 720);
    await expect(lateral).toHaveAttribute('data-plegada', 'true');
    await expect(lateral.getByRole('button', { name: /Plegar|Mostrar los nombres/ })).toHaveCount(0);
    await expect(cadena).toHaveAttribute('data-flotante', 'true');
    await expect(cadena).toHaveAttribute('data-abierto', 'false');
    // El contenido se queda con todo menos la barra de íconos (68) y la franja de Mi cadena (48)
    await expect.poll(anchoDelContenido).toBe(1100 - 68 - 48);

    // Mi cadena se abre por encima: el contenido no se achica. Escape o un clic afuera la cierran.
    await cadena.getByRole('button', { name: 'Abrir Mi cadena' }).click();
    await expect(cadena).toContainText('Cadena de sonido activa');
    expect(await anchoDelContenido()).toBe(1100 - 68 - 48);
    await ventana.keyboard.press('Escape');
    await expect(cadena).toHaveAttribute('data-abierto', 'false');
    await cadena.getByRole('button', { name: 'Abrir Mi cadena' }).click();
    await ventana.getByRole('heading', { level: 1, name: 'Inicio' }).click({ force: true });
    await expect(cadena).toHaveAttribute('data-abierto', 'false');
  } finally {
    await cambiarTamano(1440, 900);
  }
  // Con lugar de nuevo, vuelve a como la dejó el usuario
  await expect(lateral).toHaveAttribute('data-plegada', 'false');
  await expect(cadena).toHaveAttribute('data-abierto', 'true');
});

test('Configuración: cada ajuste se guarda y se aplica al instante, con búsqueda, respaldo y restablecer', async () => {
  const preferencias = () => leerAjustes().preferencias;
  const zoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());
  const config = ventana.getByTestId('configuracion');
  const secciones = config.getByRole('navigation', { name: 'Secciones de Configuración' });
  const confirmacion = ventana.getByRole('alertdialog');
  await ventana.goto('app://mixxmatch/dashboard');

  // Se entra desde la barra lateral y queda dentro de la app, con su título
  await ventana.getByTestId('barra-lateral').getByRole('button', { name: 'Configuración' }).click();
  await expect(ventana).toHaveURL('app://mixxmatch/configuracion');
  await expect(ventana).toHaveTitle('Configuración · MixxMatch');
  await expect(ventana.getByTestId('pantalla-actual')).toHaveText('Configuración');
  await expect(ventana.getByTestId('barra-lateral').getByRole('button', { name: 'Configuración' })).toHaveAttribute('aria-current', 'page');
  await expect(ventana.getByRole('navigation', { name: 'Secciones', exact: true }).locator('[aria-current="page"]')).toHaveCount(0);
  await expect(secciones.getByRole('button')).toHaveText(['General', 'Apariencia', 'Gráficos', 'Audio y EQ', 'Dispositivos', 'Atajos', 'Notificaciones', 'Cuenta y respaldo', 'Privacidad', 'Avanzado', 'Acerca de']);

  // General: lo exclusivo de escritorio está y se guarda en la PC
  await config.getByLabel('Al cerrar la ventana').selectOption({ label: 'Salir de MixxMatch' });
  await expect.poll(() => preferencias().general.alCerrar).toBe('salir');
  await config.getByLabel('Sección de inicio').selectOption({ label: 'Catálogo' });
  await expect.poll(() => preferencias().general.seccionInicial).toBe('catalog');

  // Apariencia: tema, densidad y tamaño se ven al instante
  await secciones.getByRole('button', { name: 'Apariencia' }).click();
  await expect(ventana).toHaveURL(/seccion=apariencia/);
  await config.getByRole('radio', { name: 'Azul' }).click();
  await expect(ventana.getByTestId('barra-titulo')).toHaveCSS('background-color', 'rgb(2, 6, 23)');
  await expect.poll(() => leerAjustes().interno.tema).toEqual({ fondo: '#020617', texto: '#f8fafc' });
  expect(preferencias().apariencia.tema).toBe('sullyoon');
  await config.getByLabel('Densidad').selectOption({ label: 'Compacta' });
  await expect.poll(() => ventana.evaluate(() => document.documentElement.style.getPropertyValue('--spacing'))).toBe('0.21rem');
  await config.getByLabel('Tamaño de la interfaz').fill('120');
  await expect.poll(zoom).toBeCloseTo(1.2, 5);
  await config.getByRole('switch', { name: 'Barra lateral en solo íconos' }).click();
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'true');

  // Restablecer esta sección: pide confirmación y no toca las demás
  await config.getByRole('button', { name: 'Restablecer esta sección' }).click();
  await expect(confirmacion).toContainText('¿Restablecer «Apariencia»?');
  await confirmacion.getByRole('button', { name: 'Restablecer' }).click();
  await expect.poll(() => preferencias().apariencia).toEqual({ tema: 'sistema', escala: 100, densidad: 'comoda', movimiento: 'sistema', barraPlegada: false });
  await expect.poll(zoom).toBeCloseTo(1, 5);
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'false');
  expect(preferencias().general.alCerrar).toBe('salir');

  // Buscador: encuentra sin tildes y deja cambiar el ajuste ahí mismo
  await config.getByLabel('Buscar un ajuste').fill('animacion');
  const resultados = ventana.getByTestId('resultados');
  await expect(resultados).toContainText('1 ajuste encontrado');
  await resultados.getByLabel('Animaciones').selectOption({ label: 'Reducidas' });
  await expect.poll(() => ventana.evaluate(() => document.documentElement.classList.contains('reducir-movimiento'))).toBe(true);
  await config.getByLabel('Buscar un ajuste').fill('zzz-no-existe');
  await expect(ventana.getByTestId('sin-resultados')).toBeVisible();

  // Atajos: se captura la combinación, se explica la que no sirve y no se repite entre acciones
  await secciones.getByRole('button', { name: 'Atajos' }).click();
  const fila = (ruta: string) => ventana.getByTestId(`ajuste-atajos.${ruta}`);
  await fila('perfilSiguiente').getByRole('button', { name: /Cambiar$/ }).click();
  await expect(fila('perfilSiguiente')).toContainText('Apretá el atajo');
  await ventana.keyboard.press('Control+KeyC');
  await expect(fila('perfilSiguiente').getByRole('alert')).toContainText('dos modificadores');
  await ventana.keyboard.press('Control+Shift+F11');
  await expect(fila('perfilSiguiente')).toContainText('Ctrl+Shift+F11');
  await expect.poll(() => preferencias().atajos.perfilSiguiente).toBe('Ctrl+Shift+F11');
  await fila('perfilAnterior').getByRole('button', { name: /Cambiar$/ }).click();
  await ventana.keyboard.press('Control+Shift+F11');
  await expect(fila('perfilAnterior').getByRole('alert')).toContainText('ya lo usa otra acción');
  await fila('perfilAnterior').getByRole('button', { name: /Cambiar$/ }).click();
  await ventana.keyboard.press('Escape');
  await expect(fila('perfilAnterior')).toContainText('Sin atajo');
  await fila('perfilSiguiente').getByRole('button', { name: 'Quitar el atajo de Perfil siguiente' }).click();
  await expect.poll(() => preferencias().atajos.perfilSiguiente).toBe(null);

  // Audio y EQ: el perfil por defecto solo se elige con su regla y con perfiles guardados
  await secciones.getByRole('button', { name: 'Audio y EQ' }).click();
  await expect(config.getByLabel('Perfil por defecto')).toBeDisabled();
  await config.getByLabel('En una salida sin perfil').selectOption({ label: 'Lo que venía sonando' });
  await expect.poll(() => preferencias().audio.salidaSinPerfil).toBe('mantener');

  // Avanzado: el servidor se valida y pide reiniciar; la carpeta de datos es la de la app
  await secciones.getByRole('button', { name: 'Avanzado' }).click();
  await expect(ventana.getByTestId('carpeta-datos')).toContainText(carpetaDatos);
  await config.getByLabel('Servidor de MixxMatch').fill('https://example.com/con/ruta');
  await config.getByRole('button', { name: 'Guardar' }).click();
  await expect(ventana.getByTestId('ajuste-avanzado.apiUrl').getByRole('alert')).toContainText('La dirección del servidor');
  await config.getByLabel('Servidor de MixxMatch').fill('http://localhost:3000/');
  await config.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => preferencias().avanzado.apiUrl).toBe('http://localhost:3000');
  await expect(ventana.getByTestId('reinicio-pendiente')).toBeVisible();
  await config.getByRole('button', { name: 'Usar el predeterminado' }).click();
  await expect(ventana.getByTestId('reinicio-pendiente')).toHaveCount(0);

  // Respaldo: exportar a un archivo y volver a traerlo (lo que el archivo no trae queda como está)
  await secciones.getByRole('button', { name: 'Cuenta y respaldo' }).click();
  await expect(ventana.getByTestId('cuenta-sesion')).toContainText(leerUsuario().email);
  await config.getByRole('button', { name: 'Exportar', exact: true }).click();
  await expect.poll(() => fs.existsSync(archivoRespaldo)).toBe(true);
  const respaldo = JSON.parse(fs.readFileSync(archivoRespaldo, 'utf8'));
  expect(respaldo).toMatchObject({ app: 'MixxMatch', tipo: 'preferencias', version: 1, preferencias: { general: { alCerrar: 'salir' } } });
  fs.writeFileSync(archivoRespaldo, JSON.stringify({ ...respaldo, preferencias: { graficos: { grosor: 'grueso', rejilla: 'no' }, inventada: { x: 1 } } }));
  await config.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect.poll(() => preferencias().graficos).toEqual({ rejilla: true, grosor: 'grueso', suavizado: 0 });
  expect(preferencias().general.alCerrar).toBe('salir');
  fs.writeFileSync(archivoRespaldo, '{"app":"Otra"}');
  await config.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(ventana.getByText('Ese archivo no es un respaldo de ajustes de MixxMatch.')).toBeVisible();

  // Acerca de y privacidad
  await secciones.getByRole('button', { name: 'Acerca de' }).click();
  await expect(ventana.getByTestId('acerca-version')).toContainText('MixxMatch 1.0.0');
  // Esta copia (sin instalar) no busca actualizaciones: Acerca de dice por qué y la sección no aparece
  await expect(ventana.getByTestId('acerca-actualizaciones')).toHaveText('Actualizaciones: Las actualizaciones automáticas son de la app instalada para Windows.');
  await secciones.getByRole('button', { name: 'Privacidad' }).click();
  await expect(ventana.getByTestId('privacidad-texto')).toContainText('no envía datos de uso');
  // Con el registro local apagado, un error de la ventana no se anota
  const registro = path.join(carpetaDatos, 'registros', 'mixxmatch.log');
  await config.getByRole('switch', { name: 'Registro local de errores' }).click();
  await expect.poll(() => preferencias().privacidad.registroLocal).toBe(false);
  const lineasAntes = fs.readFileSync(registro, 'utf8').split('\n').length;
  await ventana.evaluate(() => window.mixxmatchEscritorio!.diagnostico.informarError({ origen: 'pantalla', mensaje: 'No se tiene que anotar' }));
  expect(fs.readFileSync(registro, 'utf8').split('\n').length).toBe(lineasAntes);

  // Restablecer todo deja los valores iniciales
  await secciones.getByRole('button', { name: 'Cuenta y respaldo' }).click();
  await config.getByRole('button', { name: 'Restablecer todo' }).click();
  await confirmacion.getByRole('button', { name: 'Restablecer' }).click();
  const iniciales = await ventana.evaluate(async () => {
    const puente = window.mixxmatchEscritorio!;
    for (let i = 0; i < 50 && (await puente.preferencias.leer()).general.alCerrar !== 'bandeja'; i++) await new Promise(r => setTimeout(r, 20));
    return puente.preferencias.leer();
  });
  expect(iniciales).toMatchObject({
    general: { seccionInicial: 'predeterminada', alCerrar: 'bandeja' },
    graficos: { grosor: 'normal' },
    audio: { eqAutomatico: true, salidaSinPerfil: 'nada' },
    atajos: { alternarEq: 'Ctrl+Alt+F9', perfilSiguiente: null },
    privacidad: { registroLocal: true }
  });
  await expect.poll(() => ventana.evaluate(() => document.documentElement.classList.contains('reducir-movimiento'))).toBe(false);
});

test('aplica y quita el EQ del perfil en Equalizer APO', async () => {
  const usuario = leerUsuario();
  await ventana.goto('app://mixxmatch/dashboard?tab=ajustar&vista=ecualizar');
  await expect(ventana.getByText(usuario.perfilNombre).first()).toBeVisible();

  const panel = ventana.getByTestId('eq-sistema');
  await expect(panel).toContainText('Equalizer APO está listo');
  // La salida simulada ya se detectó: lo que se aplique queda asociado a ella
  await expect(panel).toContainText(`queda asociado a «${AURICULARES.nombre}»`);
  await panel.getByRole('button', { name: 'Aplicar al sistema' }).click();
  await expect(panel).toContainText(`Suena «${usuario.perfilNombre}» en todo el audio de Windows`);

  const config = fs.readFileSync(path.join(carpetaApo, 'config.txt'), 'utf8');
  expect(config).toContain('Include: example.txt');
  expect(config).toContain('Include: MixxMatch.txt');
  const eq = eqSonando();
  expect(eq).toContain(`# MixxMatch: ${usuario.perfilNombre}`);
  expect(eq).toContain('Filter 1: ON LSC Fc 105 Hz Gain 3 dB Q 0.71');
  expect(eq).toMatch(/^Preamp: -\d/m);

  await panel.getByRole('button', { name: 'Quitar del sistema' }).click();
  await expect(panel).toContainText('Equalizer APO está listo');
  expect(eqSonando()).not.toMatch(/^Filter/m);
});

test('Inicio muestra en vivo la salida, el perfil y Equalizer APO, y cambia de perfil con un clic', async () => {
  const usuario = leerUsuario();
  await ventana.goto('app://mixxmatch/dashboard');
  const ahora = ventana.getByTestId('inicio-ahora');
  const chequeo = (id: string) => ventana.getByTestId('inicio-apo').locator(`[data-chequeo="${id}"]`);

  // El perfil aplicado antes quedó guardado en la app: no suena, pero está a un clic
  await expect(ventana.getByTestId('inicio-salida')).toHaveText(AURICULARES.nombre);
  await expect(ahora).toContainText('Auriculares');
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText('Sin EQ');
  await expect(ventana.getByTestId('inicio-preamp')).toHaveCount(0);
  await expect(ventana.getByRole('switch', { name: 'EQ encendido' })).toBeDisabled();
  await expect(chequeo('instalado')).toHaveAttribute('data-ok', 'true');
  await expect(chequeo('salida')).toHaveAttribute('data-ok', 'true');
  await expect(chequeo('incluido')).toHaveAttribute('data-ok', 'true');
  // Con sesión, Equalizer APO y un perfil guardado no queda ningún paso pendiente
  await expect(ventana.getByTestId('inicio-pasos')).toHaveCount(0);
  await expect(ventana.getByTestId('inicio-accesos')).toBeVisible();

  await ventana.getByTestId('inicio-perfiles').getByRole('button', { name: `Usar ${usuario.perfilNombre}` }).click();
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText(usuario.perfilNombre);
  await expect(ventana.getByTestId('inicio-encendido')).toHaveText('Encendido');
  await expect(ventana.getByTestId('inicio-preamp')).toHaveText(/^Preamp -\d+(,\d)? dB$/);
  await expect(ventana.getByTestId('inicio-perfiles')).toContainText('Suena');
  expect(eqSonando()).toMatch(/^Filter 1:/m);

  // El interruptor apaga para comparar: queda solo el preamp
  const encendido = ventana.getByRole('switch', { name: 'EQ encendido' });
  await encendido.click();
  await expect(ventana.getByTestId('inicio-encendido')).toHaveText('Apagado');
  expect(eqSonando()).not.toMatch(/^Filter/m);
  expect(eqSonando()).toMatch(/^Preamp: -\d/m);
  await encendido.click();
  await expect(ventana.getByTestId('inicio-encendido')).toHaveText('Encendido');

  // Al cambiar la salida de Windows la pantalla se actualiza sola
  cambiarSalida(PARLANTES);
  await expect(ventana.getByTestId('inicio-salida')).toHaveText(PARLANTES.nombre);
  await expect(ahora).toContainText('Parlantes');
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText('Sin EQ');
  await expect(chequeo('salida')).toHaveAttribute('data-ok', 'false');
  await expect(ventana.getByTestId('inicio-pasos').locator('[data-paso="apo-en-salida"]')).toContainText(PARLANTES.nombre);
  cambiarSalida(AURICULARES);
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText(usuario.perfilNombre);
  await expect(ventana.getByTestId('inicio-pasos')).toHaveCount(0);

  // Quitar el EQ deja el sistema como estaba y lleva a las opciones completas
  await ahora.getByRole('button', { name: 'Quitar el EQ' }).click();
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText('Sin EQ');
  expect(eqSonando()).not.toMatch(/^(Filter|Preamp)/m);
  await ahora.getByRole('button', { name: 'Más opciones en EQ del sistema' }).click();
  await expect(ventana).toHaveURL(/tab=ajustar&vista=sistema/);
});

test('la mini ventana muestra lo que suena, cambia de perfil y compara, siempre visible', async () => {
  const usuario = leerUsuario();
  await ventana.goto('app://mixxmatch/dashboard?tab=inicio');
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText('Sin EQ');

  const [mini] = await Promise.all([app.waitForEvent('window'), ventana.getByTestId('inicio-ahora').getByRole('button', { name: 'Mini ventana' }).click()]);
  await expect(mini).toHaveURL('app://mixxmatch/mini');
  const datos = () => app.evaluate(({ BrowserWindow }) => {
    const v = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/mini'))!;
    return { visible: v.isVisible(), siempreVisible: v.isAlwaysOnTop(), redimensionable: v.isResizable(), ancho: v.getBounds().width };
  });
  // En Linux el gestor de ventanas de las pruebas (WSLg) no informa "siempre visible": se comprueba en Windows
  await expect.poll(datos).toMatchObject({ visible: true, redimensionable: false, ancho: 340, ...(process.platform === 'win32' ? { siempreVisible: true } : {}) });
  await expect(mini.getByTestId('mini-salida')).toHaveText(AURICULARES.nombre);
  await expect(mini.getByTestId('mini-perfil')).toHaveText('Sin EQ');
  await expect(ventana.getByTestId('inicio-ahora').getByRole('button', { name: 'Cerrar la mini ventana' })).toBeVisible();

  // Con las flechas suena el perfil guardado; la ventana principal se entera sola
  await mini.getByRole('button', { name: 'Perfil siguiente' }).click();
  await expect(mini.getByTestId('mini-perfil')).toHaveText(usuario.perfilNombre);
  await expect(ventana.getByTestId('inicio-perfil')).toHaveText(usuario.perfilNombre);
  expect(eqSonando()).toMatch(/^Filter 1:/m);
  // Apagar para comparar desde la mini ventana
  await mini.getByRole('switch', { name: 'EQ encendido' }).click();
  await expect(ventana.getByTestId('inicio-encendido')).toHaveText('Apagado');
  await mini.getByRole('switch', { name: 'EQ encendido' }).click();
  await expect(ventana.getByTestId('inicio-encendido')).toHaveText('Encendido');

  // Su lugar se recuerda; se cierra con su botón
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/mini'))!.setPosition(40, 50));
  await expect.poll(() => leerAjustes().interno.mini).toEqual({ x: 40, y: 50 });
  await Promise.all([mini.waitForEvent('close'), mini.getByRole('button', { name: 'Cerrar la mini ventana' }).click()]);
  await expect(ventana.getByTestId('inicio-ahora').getByRole('button', { name: 'Mini ventana' })).toBeVisible();
});

test('la paleta de comandos y los atajos de la app llevan a todos lados', async () => {
  const usuario = leerUsuario();
  const paleta = ventana.getByTestId('paleta');
  const buscar = paleta.getByPlaceholder('Buscá una sección, un ajuste, un equipo o una acción');
  await ventana.goto('app://mixxmatch/dashboard?tab=inicio');

  // Ctrl+K o el buscador de la barra de título; Escape la cierra
  await ventana.keyboard.press('Control+KeyK');
  await expect(buscar).toBeFocused();
  await ventana.keyboard.press('Escape');
  await expect(paleta).toHaveCount(0);
  await ventana.getByTestId('abrir-paleta').click();
  await buscar.fill('comparar');
  await ventana.keyboard.press('Enter');
  await expect(ventana).toHaveURL(/tab=ajustar&vista=comparar/);

  // Acciones del EQ del sistema: lo que suena se puede apagar desde acá
  await ventana.keyboard.press('Control+KeyK');
  await expect(paleta.getByRole('option', { name: /Apagar el EQ/ })).toBeVisible();
  await buscar.fill('apagar eq');
  await ventana.keyboard.press('Enter');
  await expect.poll(() => eqSonando()).not.toMatch(/^Filter/m);
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('encender');
  await ventana.keyboard.press('Enter');
  await expect.poll(() => eqSonando()).toMatch(/^Filter 1:/m);

  // Un equipo lleva al catálogo con la búsqueda hecha
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('sennheiser hd 600');
  const equipo = paleta.getByRole('option', { name: /Sennheiser HD 600/ }).first();
  await expect(equipo).toBeVisible();
  await equipo.click();
  await expect(ventana).toHaveURL(/tab=catalog&buscar=Sennheiser/);
  await expect(ventana.getByLabel('Buscar en el catálogo')).toHaveValue(/Sennheiser HD 600/);

  // Tema y ajustes
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('tema magenta');
  await paleta.getByRole('option', { name: 'Tema: Magenta' }).click();
  await expect(ventana.getByTestId('barra-titulo')).toHaveCSS('background-color', 'rgb(76, 5, 25)');
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('tema claro');
  await paleta.getByRole('option', { name: 'Tema: Claro' }).click();
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('zoom');
  await ventana.keyboard.press('Enter');
  await expect(ventana).toHaveURL(/configuracion\?seccion=apariencia/);

  // Atajos locales: Ctrl+número, Ctrl+B y Ctrl+,
  await ventana.keyboard.press('Control+Digit2');
  await expect(ventana).toHaveURL(/tab=catalog/);
  await ventana.keyboard.press('Control+Digit1');
  await expect(ventana.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  await ventana.keyboard.press('Control+KeyB');
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'true');
  await ventana.keyboard.press('Control+KeyB');
  await expect(ventana.getByTestId('barra-lateral')).toHaveAttribute('data-plegada', 'false');
  await ventana.keyboard.press('Control+Comma');
  await expect(ventana).toHaveURL('app://mixxmatch/configuracion');
  // Configuración › Atajos lista los de adentro de la app
  await ventana.getByRole('navigation', { name: 'Secciones de Configuración' }).getByRole('button', { name: 'Atajos' }).click();
  await expect(ventana.getByTestId('atajos-locales')).toContainText('Ctrl+1 … Ctrl+9');

  // Recomendador desde la paleta
  await ventana.keyboard.press('Control+KeyK');
  await buscar.fill('recomendador');
  await ventana.keyboard.press('Enter');
  const recomendador = ventana.getByRole('dialog');
  await expect(recomendador).toBeVisible();
  await recomendador.getByRole('button', { name: 'Cerrar' }).click();
  expect(usuario.perfilNombre).toBeTruthy();
});

test('sin el servidor se sigue usando: el catálogo sale de la copia guardada y guardar se explica', async () => {
  const usuario = leerUsuario();
  await ventana.goto('app://mixxmatch/dashboard?tab=catalog&buscar=Sennheiser');
  await expect(ventana.getByText(/Sennheiser HD/).first()).toBeVisible();

  // El servidor deja de responder
  await ventana.route('http://localhost:3000/**', ruta => ruta.abort('connectionrefused'));
  try {
    await ventana.reload();
    const conexion = ventana.getByTestId('estado-conexion');
    await expect(conexion).toHaveAttribute('data-conexion', 'sin-conexion');
    // El catálogo se ve igual, y la barra de título dice de cuándo son los datos
    await expect(ventana.getByText(/Sennheiser HD/).first()).toBeVisible();
    await expect(conexion.getByTestId('datos-guardados')).toContainText('datos del');
    // Lo local sigue andando
    await ventana.keyboard.press('Control+Digit1');
    await expect(ventana.getByTestId('inicio-sin-conexion')).toBeVisible();
    await expect(ventana.getByTestId('inicio-perfil')).toHaveText(usuario.perfilNombre);
    // Lo que se guarda en la cuenta falla con un mensaje claro
    await ventana.goto('app://mixxmatch/dashboard?tab=ajustar&vista=sistema');
    await ventana.getByRole('button', { name: `Subir ${usuario.perfilNombre} a mi cuenta` }).click();
    await ventana.getByTestId('subir-a-cuenta').getByRole('button', { name: 'Subir' }).click();
    await expect(ventana.getByText('Sin conexión con el servidor de MixxMatch: no se pudo guardar.')).toBeVisible();
  } finally {
    await ventana.unroute('http://localhost:3000/**');
  }
  // Vuelve la conexión
  await ventana.getByTestId('estado-conexion').click();
  await expect(ventana.getByTestId('estado-conexion')).toHaveAttribute('data-conexion', 'conectado');
});

test('EQ del sistema: comparar, EQ automático por salida y perfiles guardados', async () => {
  const usuario = leerUsuario();
  await ventana.goto('app://mixxmatch/dashboard?tab=ajustar&vista=ecualizar');
  const panel = ventana.getByTestId('eq-sistema');
  await panel.getByRole('button', { name: 'Aplicar al sistema' }).click();
  await expect(panel).toContainText(`Suena «${usuario.perfilNombre}»`);
  await panel.getByRole('link', { name: 'Más opciones en EQ del sistema' }).click();

  // EQ del sistema es una sección propia de la app de escritorio, con lo que suena y la salida actual
  await expect(ventana).toHaveURL(/tab=ajustar&vista=sistema/);
  await expect(secciones().getByRole('button', { name: 'EQ del sistema' })).toHaveAttribute('aria-current', 'page');
  await expect(ventana.getByTestId('perfil-sonando')).toHaveText(usuario.perfilNombre);
  await expect(ventana.getByTestId('salida-actual')).toHaveText(AURICULARES.nombre);
  await expect(ventana.getByTestId('eq-sistema-ahora')).toContainText('Auriculares');
  await expect(ventana.getByTestId('salida-sin-apo')).toHaveCount(0);
  await expect(ventana.getByTestId('deteccion-salidas')).toContainText('Salidas simuladas');
  // config.txt tiene una instrucción propia (no es el ejemplo de fábrica): no se toca y se avisa que se suma
  await expect(ventana.getByTestId('eq-sistema-otras-lineas')).toContainText('Include: example.txt');
  await expect(ventana.getByTestId('eq-sistema-ejemplo-desactivado')).toHaveCount(0);
  // En Linux no hay bandeja ni arranque con Windows
  await expect(ventana.getByRole('switch', { name: 'Arrancar con Windows' })).toHaveCount(0);

  // Apagado para comparar: queda solo el preamp
  const encendido = ventana.getByRole('switch', { name: 'EQ encendido' });
  await expect(encendido).toHaveAttribute('aria-checked', 'true');
  await encendido.click();
  await expect(encendido).toHaveAttribute('aria-checked', 'false');
  expect(eqSonando()).toMatch(/^Preamp: -\d/m);
  expect(eqSonando()).not.toMatch(/^Filter/m);
  await encendido.click();
  await expect(encendido).toHaveAttribute('aria-checked', 'true');
  expect(eqSonando()).toMatch(/^Filter 1:/m);

  // EQ automático: una salida sin perfil queda sin EQ; al volver, vuelve el perfil
  cambiarSalida(PARLANTES);
  await expect(ventana.getByTestId('salida-actual')).toHaveText(PARLANTES.nombre);
  await expect(ventana.getByTestId('perfil-sonando')).toHaveText('Sin EQ');
  expect(eqSonando()).not.toMatch(/^Filter/m);
  // Los parlantes no tienen Equalizer APO: se avisa
  await expect(ventana.getByTestId('salida-sin-apo')).toBeVisible();
  await expect(ventana.getByTestId('eq-por-salida')).toContainText('Sin Equalizer APO');
  cambiarSalida(AURICULARES);
  await expect(ventana.getByTestId('perfil-sonando')).toHaveText(usuario.perfilNombre);
  expect(eqSonando()).toMatch(/^Filter 1:/m);

  // Asociar el perfil a los parlantes desde la lista: suena al pasar a esa salida
  await ventana.getByLabel(`Perfil para ${PARLANTES.nombre}`).selectOption({ label: usuario.perfilNombre });
  cambiarSalida(PARLANTES);
  await expect(ventana.getByTestId('salida-actual')).toHaveText(PARLANTES.nombre);
  await expect(ventana.getByTestId('perfil-sonando')).toHaveText(usuario.perfilNombre);
  expect(eqSonando()).toMatch(/^Filter 1:/m);

  // Las opciones quedan guardadas en la carpeta de datos de la app
  await expect(ventana.getByTestId('atajo-comparar')).toContainText('Ctrl+Alt+F9');
  await ventana.evaluate(() => window.mixxmatchEscritorio!.preferencias.cambiar('atajos.alternarEq', null));
  await expect(ventana.getByTestId('atajo-comparar')).toContainText('Sin atajo');
  await ventana.getByRole('switch', { name: 'EQ automático por salida' }).click();
  await expect(ventana.getByRole('switch', { name: 'EQ automático por salida' })).toHaveAttribute('aria-checked', 'false');
  const ajustes = leerAjustes();
  expect(ajustes).toMatchObject({ version: 2, preferencias: { atajos: { alternarEq: null }, audio: { eqAutomatico: false } } });
  expect(ajustes.eq.perfiles).toHaveLength(1);
  expect(ajustes.eq.asignaciones.map((a: { salidaId: string }) => a.salidaId).sort()).toEqual([AURICULARES.id, PARLANTES.id].sort());

  // Un perfil guardado en la app se sube a la cuenta, eligiendo de qué auricular es
  const guardados = ventana.getByTestId('perfiles-guardados');
  const antes = (await api<{ custom_configs: { config_name: string }[] }>(`/usuarios/${usuario.id}/custom-configs`, { token: usuario.token })).data.custom_configs;
  await guardados.getByRole('button', { name: `Subir ${usuario.perfilNombre} a mi cuenta` }).click();
  const subir = ventana.getByTestId('subir-a-cuenta');
  await expect(subir.getByLabel('¿De qué auricular es?')).not.toHaveValue('');
  await expect(subir.getByLabel('Nombre en la cuenta')).toHaveValue(usuario.perfilNombre);
  // Vino de la cuenta con ese nombre: se explica y se cambia ahí mismo
  await subir.getByRole('button', { name: 'Subir' }).click();
  await expect(subir.getByRole('alert')).toContainText('Ya tenés un perfil con ese nombre en tu cuenta');
  const nuevoNombre = `${usuario.perfilNombre} (PC)`;
  await subir.getByLabel('Nombre en la cuenta').fill(nuevoNombre);
  await subir.getByRole('button', { name: 'Subir' }).click();
  await expect(ventana.getByText(`«${nuevoNombre}» quedó en los perfiles de tu cuenta`)).toBeVisible();
  await expect(subir).toHaveCount(0);
  const despues = (await api<{ custom_configs: { config_name: string; peq_settings: unknown[] }[] }>(`/usuarios/${usuario.id}/custom-configs`, { token: usuario.token })).data.custom_configs;
  expect(despues).toHaveLength(antes.length + 1);
  expect(despues.find(c => c.config_name === nuevoNombre)?.peq_settings).toHaveLength(2);

  // Borrar el perfil que suena deja el sistema sin EQ
  await guardados.getByRole('button', { name: `Borrar ${usuario.perfilNombre}` }).click();
  await expect(guardados).toContainText('Todavía no aplicaste ningún EQ al sistema');
  await expect(ventana.getByTestId('perfil-sonando')).toHaveText('Sin EQ');
  expect(eqSonando()).not.toMatch(/^(Filter|Preamp)/m);
});
