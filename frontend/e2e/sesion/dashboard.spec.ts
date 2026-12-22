// =========================================================================
// MIXXMATCH E2E - DASHBOARD CON SESIÓN
// Catálogo, Ajustar sonido y exportación (también .mixxeq y "Abrir en la app"), archivos de EQ
// arrastrados a la ventana, links viejos, equipos propios y setups, pestañas, menú del usuario y
// panel del celular con teclado, diálogos, títulos de la pestaña, Fuentes Hi-Res, la cadena guardada
// al entrar directo a una vista y el arranque de un usuario nuevo (guía, cadena y nombre del setup),
// con la sesión del usuario de prueba guardada en global-setup.
// =========================================================================

import { test, expect, type Browser } from '@playwright/test';
import fs from 'node:fs';
import { API, PASSWORD_PRUEBA, WEB, api, cerrarBase, crearUsuarioPrueba, leerUsuario } from '../apoyo';

test.afterAll(async () => { await cerrarBase(); });

// Navegador con la sesión de un usuario recién creado: sin inventario, setups ni perfiles
async function sesionDeUsuarioNuevo(browser: Browser) {
  const { email } = await crearUsuarioPrueba('n');
  const login = await api('/usuarios/login', { method: 'POST', body: { email, password: PASSWORD_PRUEBA } });
  expect(login.status).toBe(200);
  const contexto = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'es-AR',
    storageState: {
      cookies: [],
      origins: [{ origin: WEB, localStorage: [{ name: 'token', value: login.data.token }, { name: 'usuario', value: JSON.stringify(login.data.usuario) }] }]
    }
  });
  return { contexto, page: await contexto.newPage(), token: login.data.token as string, usuarioId: String(login.data.usuario.id) };
}

test('el catálogo carga y el buscador filtra', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  const buscador = page.getByLabel('Buscar en el catálogo');
  await expect(buscador).toBeVisible();
  await buscador.fill('Sennheiser');
  await expect(page.getByText(/Sennheiser/).first()).toBeVisible();
  await buscador.fill('zzz-no-existe-zzz');
  await expect(page.getByText(/Sennheiser/)).toHaveCount(0);
});

test('Ajustar sonido muestra el perfil, la exportación y sin "EQ en todo el sistema" en la web', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
  const vistas = page.getByRole('tablist', { name: 'Ajustar sonido' });
  await expect(vistas.getByRole('tab')).toHaveCount(3);
  await expect(vistas.getByRole('tab', { selected: true })).toContainText('Ecualizar');
  await expect(page.getByText(usuario.perfilNombre).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /Exportación de Configuración PEQ/ })).toBeVisible();
  const texto = page.getByLabel('Texto para exportar');
  await expect(texto).toHaveValue(/Filter 1: ON LSC Fc 105 Hz Gain 3 dB/);
  await page.getByRole('radio', { name: 'Wavelet / GraphicEQ' }).click();
  await expect(texto).toHaveValue(/^GraphicEQ: 20 /);
  await expect(page.getByTestId('eq-sistema')).toHaveCount(0);
});

test('el perfil se descarga como .mixxeq y "Abrir en la app" explica qué hacer si no pasa nada', async ({ page }) => {
  const usuario = leerUsuario();
  await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
  await expect(page.getByText(usuario.perfilNombre).first()).toBeVisible();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar .mixxeq' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe(`${usuario.perfilNombre}.mixxeq`);
  const contenido = JSON.parse(fs.readFileSync(await archivo.path(), 'utf8'));
  expect(contenido).toMatchObject({ formato: 'mixxeq', version: 1, nombre: usuario.perfilNombre, auricular: { id: usuario.headphoneId } });
  expect(contenido.bandas[0]).toMatchObject({ tipo: 'LowShelf', frecuencia: 105, ganancia: 3 });

  // El sitio no puede saber si la app está instalada: intenta abrirla y explica
  await expect(page.getByTestId('abrir-en-la-app-ayuda')).toHaveCount(0);
  await page.getByTestId('abrir-en-la-app').click();
  await expect(page.getByTestId('abrir-en-la-app-ayuda')).toContainText('¿No pasó nada?');
  await expect(page.getByTestId('abrir-en-la-app-ayuda').getByRole('link', { name: 'Conseguí la app' })).toHaveAttribute('href', '/#descargar');
});

test('un archivo de EQ arrastrado a la web se ve antes de guardarlo en la cuenta', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  await expect(page.getByLabel('Buscar en el catálogo')).toBeVisible();
  const mixxeq = JSON.stringify({
    formato: 'mixxeq', version: 1, nombre: `Arrastrado ${Date.now().toString(36)}`, auricular: null,
    bandas: [{ tipo: 'Peak', frecuencia: 1000, ganancia: -2, q: 1 }, { tipo: 'LowShelf', frecuencia: 90, ganancia: 4, q: 0.7 }]
  });
  const soltar = (tipo: string) => page.evaluate(([tipo, texto]) => {
    const datos = new DataTransfer();
    datos.items.add(new File([texto], 'Perfil arrastrado.mixxeq', { type: 'application/json' }));
    window.dispatchEvent(new DragEvent(tipo, { dataTransfer: datos, bubbles: true, cancelable: true }));
  }, [tipo, mixxeq]);
  await soltar('dragover');
  await expect(page.getByTestId('soltar-archivo')).toBeVisible();
  await soltar('drop');

  const vista = page.getByTestId('vista-previa-eq');
  await expect(vista.getByTestId('vista-previa-bandas')).toHaveText('2 bandas');
  // En la web no hay EQ del sistema: solo guardar en la cuenta
  await expect(vista.getByRole('button', { name: 'Aplicar al sistema' })).toHaveCount(0);
  const nombre = JSON.parse(mixxeq).nombre;
  await expect(vista.getByLabel('Nombre')).toHaveValue(nombre);
  await vista.getByRole('button', { name: 'Guardar en mi cuenta' }).click();
  await expect(page).toHaveURL(/vista=ecualizar&perfil=/);
  await expect(page.getByText(`Escuchá «${nombre}»`)).toBeVisible();
});

test('la ficha de un auricular ofrece abrirla en la app', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  await page.getByRole('button', { name: /Ver ficha/ }).first().click();
  const ficha = page.getByRole('dialog', { name: /^Ficha de / });
  await expect(ficha.getByTestId('abrir-en-la-app')).toBeVisible();
});

test('el Panel DAC de la web muestra lo que ve el navegador, sin controles simulados', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  await page.getByRole('tab', { name: 'Panel DAC' }).click();
  const panel = page.getByTestId('panel-dac');
  await expect(panel.getByRole('heading', { level: 1, name: 'Panel DAC' })).toBeVisible();
  // La frecuencia de mezcla y los canales los informa el navegador
  await expect(panel.getByTestId('dac-frecuencia')).toHaveText(/^\d+(,\d)? kHz$/);
  await expect(panel.getByTestId('dac-canales')).toHaveText(/^\d+$/);
  // Sin permiso el navegador no da los nombres: se explica en lugar de inventar
  await expect(panel.getByTestId('dac-salidas').or(panel.getByTestId('dac-sin-salidas'))).toBeVisible();
  await expect(panel.getByTestId('guia-bit-perfect')).toContainText('modo exclusivo');
  // Nada de la simulación anterior
  await expect(panel).not.toContainText('Simulación');
  await expect(panel.getByText(/Buffer ASIO|Modo Bit-Perfect/)).toHaveCount(0);
  await expect(panel.getByRole('switch')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Volver a medir' }).click();
  await expect(panel.getByTestId('dac-frecuencia')).toHaveText(/kHz$/);
});

test('los links viejos de Curvas llevan a Comparar curvas', async ({ page }) => {
  await page.goto('/dashboard?tab=curves');
  await expect(page.getByRole('tablist', { name: 'Ajustar sonido' }).getByRole('tab', { selected: true })).toContainText('Comparar');
});

test('entrando directo a cada vista manda la cadena guardada, y la barra cuenta el EQ activo igual que Sinergia', async ({ browser }) => {
  const { contexto, page, token, usuarioId } = await sesionDeUsuarioNuevo(browser);
  // Un auricular que no es el primero del catálogo, con una fuente que alcanza justo sin EQ
  const { headphones } = (await api<{ headphones: { id: string; brand: string; model: string }[] }>('/headphones')).data;
  const { sources } = (await api<{ sources: { id: string; brand: string; model: string }[] }>('/sources')).data;
  const hp = headphones.find(h => `${h.brand} ${h.model}` === 'Sennheiser HD 600')!;
  const src = sources.find(s => `${s.brand} ${s.model}` === 'FiiO K7')!;
  const crear = (ruta: string, body: unknown) => api(`/usuarios/${usuarioId}/${ruta}`, { method: 'POST', token, body });
  const graves = (gain: number) => [{ band: 1, type: 'LowShelf', frequency: 105, gain, q_factor: 0.71 }];
  expect((await crear('setups', { headphone_id: hp.id, source_id: src.id, setup_name: 'Mi escritorio', is_active: true })).status).toBe(201);
  expect((await crear('custom-configs', { headphone_id: hp.id, config_name: 'Graves suaves', peq_settings: graves(3), is_active: true })).status).toBe(201);
  expect((await crear('custom-configs', { headphone_id: hp.id, config_name: 'Graves fuertes', peq_settings: graves(9), is_active: false })).status).toBe(201);

  try {
    // Al abrir (o recargar) Comparar curvas y Probá antes, el auricular es el de la cadena
    await page.goto('/dashboard?tab=ajustar&vista=comparar');
    await expect(page.getByLabel('Auricular A')).toHaveValue(hp.id);
    // Elegido otro a mano, queda ese
    await page.getByLabel('Auricular A').selectOption({ label: 'A: HiFiMAN Sundara' });
    await expect(page.getByLabel('Auricular A').locator('option:checked')).toHaveText('A: HiFiMAN Sundara');
    await page.goto('/dashboard?tab=ajustar&vista=probar');
    await expect(page.getByLabel('El auricular que tenés')).toHaveValue(hp.id);

    // La barra lateral cuenta el EQ activo, y se entera sola cuando se aplica otro
    await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
    const barra = page.getByRole('complementary');
    await expect(barra).toContainText('Potencia suficiente');
    await expect(barra).toContainText('preamp de tu EQ activo (-3.0 dB)');
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await expect(barra).toContainText('Cuello de botella');
    await expect(barra).toContainText('preamp de tu EQ activo (-9.0 dB)');
    await page.getByRole('tab', { name: 'Sinergia' }).click();
    await expect(page.getByText('Insuficiente: le falta voltaje')).toBeVisible();
    await expect(page.getByText('Incluir mi EQ activo "Graves fuertes" (preamp -9.0 dB)')).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test('si una sección no se puede descargar, se avisa y el resto sigue andando', async ({ page }) => {
  // La sección Fuentes Hi-Res no baja (como si se cortara la conexión)
  await page.route('**/SourcesTab*', ruta => ruta.abort());
  await page.goto('/dashboard?tab=catalog');
  await expect(page.getByLabel('Buscar en el catálogo')).toBeVisible();
  await page.getByRole('tab', { name: 'Fuentes Hi-Res' }).click();

  const aviso = page.getByTestId('error-pantalla');
  await expect(aviso).toContainText('No se pudo cargar esta sección');
  // El encabezado y las demás pestañas siguen funcionando
  await page.getByRole('tab', { name: 'Catálogo' }).click();
  await expect(page.getByLabel('Buscar en el catálogo')).toBeVisible();
  await expect(aviso).toHaveCount(0);
});

test('una ruta que no existe muestra un aviso con salida al inicio', async ({ page }) => {
  await page.goto('/una-pagina-que-no-existe');
  const aviso = page.getByTestId('error-pantalla');
  await expect(aviso).toContainText('Esa página no existe');
  await aviso.getByRole('link', { name: 'Ir al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('cargar, ver y borrar un equipo propio', async ({ page }) => {
  const modelo = `Modelo E2E ${Date.now().toString(36)}`;
  await page.goto('/dashboard?tab=catalog');
  await page.getByRole('button', { name: 'Cargar equipo propio' }).click();
  const modal = page.getByRole('dialog', { name: 'Cargar equipo propio' });
  await modal.getByLabel('Marca').fill('Marca E2E');
  await modal.getByLabel('Modelo').fill(modelo);
  await modal.getByLabel('Impedancia').fill('32');
  await modal.getByRole('button', { name: 'Guardar equipo' }).click();
  await expect(modal).toHaveCount(0);

  await page.getByLabel('Buscar en el catálogo').fill(modelo);
  const tarjeta = page.locator('div', { hasText: modelo }).filter({ has: page.getByRole('button', { name: 'Borrar' }) }).last();
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta.getByText('Propio')).toBeVisible();

  // Borrar pide confirmación con el diálogo de la app; cancelar (o Escape) no borra nada
  const confirmacion = page.getByRole('alertdialog');
  await tarjeta.getByRole('button', { name: 'Borrar' }).click();
  await expect(confirmacion).toContainText(`¿Borrar «Marca E2E ${modelo}»?`);
  await expect(confirmacion.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmacion).toHaveCount(0);
  await expect(tarjeta).toBeVisible();

  await tarjeta.getByRole('button', { name: 'Borrar' }).click();
  await confirmacion.getByRole('button', { name: 'Borrar' }).click();
  await expect(confirmacion).toHaveCount(0);
  await expect(page.getByText(modelo)).toHaveCount(0);
});

test('crear un setup con nombre y ambiente, que persiste al recargar, y borrarlo', async ({ page }) => {
  const nombre = `Casa E2E ${Date.now().toString(36)}`;
  await page.goto('/dashboard?tab=catalog');
  await page.getByRole('button', { name: 'Gestionar setups' }).click();
  const modal = page.getByRole('dialog', { name: 'Mis setups' });
  await modal.getByLabel('Nombre del setup nuevo').fill(nombre);
  await modal.getByLabel('Ambiente del setup nuevo').selectOption({ index: 1 });
  await modal.getByRole('button', { name: 'Crear' }).click();
  await expect(modal.getByText(nombre)).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Setup activo')).toContainText(nombre);

  await page.getByRole('button', { name: 'Gestionar setups' }).click();
  const fila = modal.locator('div', { hasText: nombre }).filter({ has: page.getByRole('button', { name: 'Borrar' }) }).last();
  const confirmacion = page.getByRole('alertdialog');
  // Cancelar deja el setup; confirmar lo borra
  await fila.getByRole('button', { name: 'Borrar' }).click();
  await expect(confirmacion).toContainText(`¿Borrar el setup «${nombre}»?`);
  await confirmacion.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal.getByText(nombre)).toBeVisible();
  await fila.getByRole('button', { name: 'Borrar' }).click();
  await confirmacion.getByRole('button', { name: 'Borrar' }).click();
  await expect(modal.getByText(nombre)).toHaveCount(0);
});

test('Configuración en la web: se entra desde el menú del usuario y cada ajuste se aplica y se recuerda', async ({ page }) => {
  const guardados = () => page.evaluate(() => JSON.parse(localStorage.getItem('mixxmatch_preferencias') || 'null'));
  await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
  await expect(page.locator('.recharts-cartesian-grid').first()).toBeVisible();

  await page.getByRole('button', { expanded: false }).filter({ hasText: leerUsuario().username }).click();
  await page.getByRole('menuitem', { name: 'Configuración' }).click();
  await expect(page).toHaveURL(/\/configuracion$/);
  const config = page.getByTestId('configuracion');
  const secciones = config.getByRole('navigation', { name: 'Secciones de Configuración' });
  // Solo lo que existe en la web: sin atajos globales, bandeja ni servidor
  await expect(secciones.getByRole('button')).toHaveText(['General', 'Apariencia', 'Gráficos', 'Audio y EQ', 'Atajos', 'Cuenta y respaldo', 'Privacidad', 'Acerca de']);
  await expect(page.getByTestId('seccion-general').locator('[data-testid^="ajuste-"]')).toHaveCount(1);
  await expect(config.getByLabel('Sección de inicio').locator('option')).toHaveText(
    ['La de siempre', 'Catálogo', 'Sinergia', 'Ecualizar', 'Comparar curvas', 'Probá antes de comprar', 'Fuentes Hi-Res', 'Panel DAC']);
  await config.getByLabel('Sección de inicio').selectOption({ label: 'Catálogo' });

  // Apariencia: tema y tamaño al instante, y siguen después de recargar
  await secciones.getByRole('button', { name: 'Apariencia' }).click();
  await config.getByRole('radio', { name: 'Oscuro' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await config.getByLabel('Tamaño de la interfaz').fill('120');
  await expect(page.locator('html')).toHaveCSS('font-size', '19.2px');
  expect(await guardados()).toMatchObject({ general: { seccionInicial: 'catalog' }, apariencia: { tema: 'dark', escala: 120 } });
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('html')).toHaveCSS('font-size', '19.2px');
  await expect(config.getByRole('radio', { name: 'Oscuro' })).toHaveAttribute('aria-checked', 'true');

  // Gráficos y sección de inicio: se notan en el dashboard
  await secciones.getByRole('button', { name: 'Gráficos' }).click();
  await config.getByRole('switch', { name: 'Rejilla' }).click();
  await page.goto('/dashboard');
  await expect(page.getByRole('tab', { name: 'Catálogo' })).toHaveAttribute('aria-selected', 'true');
  await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
  await expect(page.locator('.recharts-cartesian-grid')).toHaveCount(0);

  // Respaldo: se descarga un archivo y se puede volver a traer
  await page.goto('/configuracion?seccion=cuenta');
  await expect(page.getByTestId('cuenta-sesion')).toContainText(leerUsuario().email);
  const [descarga] = await Promise.all([page.waitForEvent('download'), config.getByRole('button', { name: 'Exportar', exact: true }).click()]);
  expect(descarga.suggestedFilename()).toBe('mixxmatch-ajustes.json');
  const respaldo = JSON.parse(await (await import('node:fs/promises')).readFile(await descarga.path(), 'utf8'));
  expect(respaldo).toMatchObject({ app: 'MixxMatch', tipo: 'preferencias', preferencias: { graficos: { rejilla: false }, apariencia: { tema: 'dark' } } });
  expect(respaldo.preferencias).not.toHaveProperty('atajos');
  await config.getByLabel('Archivo de ajustes').setInputFiles({
    name: 'ajustes.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...respaldo, preferencias: { graficos: { grosor: 'grueso' }, atajos: { alternarEq: 'Ctrl+Alt+F10' } } }))
  });
  await expect(page.getByText('Ajustes importados')).toBeVisible();
  expect(await guardados()).toMatchObject({ graficos: { grosor: 'grueso', rejilla: false }, apariencia: { tema: 'dark' } });
  await config.getByLabel('Archivo de ajustes').setInputFiles({ name: 'otro.json', mimeType: 'application/json', buffer: Buffer.from('no es json') });
  await expect(page.getByText('Ese archivo no es un respaldo de ajustes de MixxMatch.')).toBeVisible();

  // Restablecer todo vuelve a los valores iniciales
  await config.getByRole('button', { name: 'Restablecer todo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.locator('html')).toHaveCSS('font-size', '16px');
  expect(await guardados()).toMatchObject({ general: { seccionInicial: 'predeterminada' }, apariencia: { tema: 'sistema', escala: 100 }, graficos: { rejilla: true, grosor: 'normal' } });
  // Privacidad explica qué se guarda, sin interruptores que no existen en la web
  await secciones.getByRole('button', { name: 'Privacidad' }).click();
  await expect(page.getByTestId('privacidad-texto')).toContainText('En este navegador');
  await expect(page.getByTestId('seccion-privacidad').getByRole('switch')).toHaveCount(0);
  await page.getByRole('link', { name: 'Volver al dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('paleta de comandos en la web: secciones, equipos y tema; Ctrl+número queda para el navegador', async ({ page }) => {
  const paleta = page.getByTestId('paleta');
  const buscar = paleta.getByPlaceholder('Buscá una sección, un ajuste, un equipo o una acción');
  await page.goto('/dashboard?tab=catalog');
  await expect(page.getByLabel('Buscar en el catálogo')).toBeVisible();

  await page.keyboard.press('Control+KeyK');
  await expect(buscar).toBeFocused();
  // En la web no hay nada del EQ del sistema ni de la mini ventana
  await expect(paleta.getByRole('option', { name: /EQ del sistema|mini ventana/i })).toHaveCount(0);
  await buscar.fill('sinergia');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'Sinergia' })).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Control+KeyK');
  await buscar.fill('sennheiser hd 600');
  await paleta.getByRole('option', { name: /Sennheiser HD 600/ }).first().click();
  await expect(page.getByLabel('Buscar en el catálogo')).toHaveValue(/Sennheiser HD 600/);

  await page.keyboard.press('Control+KeyK');
  await buscar.fill('tema oscuro');
  await paleta.getByRole('option', { name: 'Tema: Oscuro' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.keyboard.press('Control+KeyK');
  await buscar.fill('recomendador');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();

  // Ctrl+, lleva a Configuración; Ctrl+2 no hace nada en la página (es del navegador)
  await page.keyboard.press('Control+Digit2');
  await expect(page).toHaveURL(/tab=synergy|tab=catalog/);
  await page.keyboard.press('Control+Comma');
  await expect(page).toHaveURL(/\/configuracion$/);
  await page.getByRole('navigation', { name: 'Secciones de Configuración' }).getByRole('button', { name: 'Atajos' }).click();
  await expect(page.getByTestId('atajos-locales')).toContainText('Ctrl+K');
  await expect(page.getByTestId('atajos-locales')).not.toContainText('Ctrl+B');
  await page.evaluate(() => localStorage.removeItem('mixxmatch_preferencias'));
});

test('sin conexión la web muestra la copia guardada y avisa de cuándo es; guardar se explica', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog&buscar=Sennheiser');
  await expect(page.getByText(/Sennheiser HD/).first()).toBeVisible();

  await page.route(`${API}/**`, ruta => ruta.abort('connectionrefused'));
  await page.reload();
  await expect(page.getByText(/Sennheiser HD/).first()).toBeVisible();
  await expect(page.getByText(/Sin conexión con el servidor: se muestran los datos guardados el/)).toBeVisible();
  // Agregar al inventario necesita el servidor
  await page.getByRole('button', { name: 'Agregar al inventario' }).first().click();
  await expect(page.getByText('Sin conexión con el servidor de MixxMatch: no se pudo guardar.')).toBeVisible();

  await page.unroute(`${API}/**`);
  await page.reload();
  await expect(page.getByText(/Sennheiser HD/).first()).toBeVisible();
});

test('pestañas y menú del usuario se manejan con teclado', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  const pestanas = page.getByRole('tablist', { name: 'Secciones del dashboard' });
  const catalogo = pestanas.getByRole('tab', { name: 'Catálogo' });
  const sinergia = pestanas.getByRole('tab', { name: 'Sinergia' });
  await expect(catalogo).toHaveAttribute('aria-selected', 'true');
  // Solo la pestaña elegida entra en el recorrido con Tab, y el panel dice qué pestaña lo muestra
  await expect(pestanas.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
  await expect(page.getByRole('tabpanel', { name: 'Catálogo' })).toBeVisible();
  await catalogo.focus();
  await page.keyboard.press('ArrowRight');
  await expect(sinergia).toBeFocused();
  await expect(sinergia).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Sinergia' })).toBeVisible();
  await page.keyboard.press('Home');
  await expect(catalogo).toBeFocused();
  await expect(catalogo).toHaveAttribute('aria-selected', 'true');

  // Menú del usuario: Enter lo abre con el foco en el primer ítem, las flechas lo recorren y
  // Escape lo cierra devolviendo el foco al botón
  const botonUsuario = page.getByRole('button', { expanded: false }).filter({ hasText: leerUsuario().username });
  await botonUsuario.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Cuenta' });
  await expect(menu.getByRole('menuitem', { name: 'Mi cuenta' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Configuración' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(menu.getByRole('menuitem', { name: 'Cerrar sesión' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { expanded: false }).filter({ hasText: leerUsuario().username })).toBeFocused();
});

test('con teclado, el primer Tab ofrece saltar al contenido de la sección', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  await expect(page.getByLabel('Buscar en el catálogo')).toBeVisible();
  await page.keyboard.press('Tab');
  const saltar = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(saltar).toBeFocused();
  await expect(saltar).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused();
  // El Tab siguiente ya queda dentro de la sección, sin pasar por la barra lateral ni las pestañas
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('#contenido')))).toBe(true);
});

test('en el celular, "Mi cadena" guarda el foco adentro y se cierra con Escape', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dashboard?tab=catalog');
  // El Recomendador sin texto visible conserva su nombre
  await expect(page.getByRole('button', { name: 'Recomendador' })).toBeVisible();
  const abrir = page.getByRole('button', { name: 'Mi cadena' });
  await abrir.click();
  const panel = page.getByRole('dialog', { name: 'Cadena e inventario' });
  await expect(panel.getByRole('button', { name: 'Cerrar panel' })).toBeFocused();
  // Tab da la vuelta sin salir del panel
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(abrir).toBeFocused();
});

test('un auricular con DAC integrado (Redragon H510 Zeus-X por USB) arma la cadena y el setup sin fuente', async ({ page, request }) => {
  const nombre = `USB E2E ${Date.now().toString(36)}`;
  await page.goto('/dashboard?tab=catalog');
  await page.getByLabel('Buscar en el catálogo').fill('Zeus-X');
  const tarjeta = page.getByTestId('tarjeta-equipo').filter({ hasText: 'Redragon H510 Zeus-X' });
  await expect(tarjeta.getByTestId('pastilla-dac-integrado')).toBeVisible();

  // La ficha dice que trae DAC y amplificador, y lleva a la hoja del fabricante
  await tarjeta.getByRole('button', { name: /Ver ficha/ }).click();
  const ficha = page.getByRole('dialog', { name: /^Ficha de / });
  await expect(ficha.getByText('Integrados (suena sin fuente aparte)')).toBeVisible();
  await expect(ficha.getByRole('link', { name: /Documento del fabricante/ })).toHaveAttribute('href', /redragon/);
  await ficha.getByRole('button', { name: 'Cerrar' }).click();

  // Al agregarlo al inventario pasa a ser el auricular de la cadena: PC → auricular, sin fuente
  await tarjeta.getByRole('button', { name: /Agregar al inventario/ }).click();
  await expect(page.getByTestId('cadena-dac-integrado')).toBeVisible();
  await expect(page.getByText('Tiene su propio DAC y amplificador: suena conectado directo a la PC o al teléfono, sin fuente aparte.')).toBeVisible();

  // Sinergia no pide fuente ni muestra el medidor de potencia
  await page.getByRole('tab', { name: 'Sinergia' }).click();
  await expect(page.getByTestId('sinergia-dac-integrado')).toBeVisible();
  await expect(page.getByText('DAC y amplificador integrados: no necesita fuente')).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(0);

  // Un setup con nombre se guarda sin fuente y vuelve igual al recargar
  await page.getByRole('button', { name: 'Gestionar setups' }).click();
  const modal = page.getByRole('dialog', { name: 'Mis setups' });
  await modal.getByLabel('Nombre del setup nuevo').fill(nombre);
  await modal.getByRole('button', { name: 'Crear' }).click();
  await expect(modal.getByText(nombre)).toBeVisible();
  await modal.getByRole('button', { name: 'Cerrar' }).click();
  await page.reload();
  await expect(page.getByLabel('Setup activo')).toContainText(nombre);
  await expect(page.getByTestId('cadena-dac-integrado')).toBeVisible();

  // Su EQ paramétrico de OPRA (AutoEQ, medido por Filk) quedó como perfil oficial
  const lista = await request.get(`${API}/headphones?form_factor=over_ear`);
  const zeus = (await lista.json()).headphones.find((h: { brand: string; model: string }) => h.brand === 'Redragon' && h.model === 'H510 Zeus-X');
  expect(zeus.dac_integrado).toBe(true);
  const perfiles = await (await request.get(`${API}/headphones/${zeus.id}/dsp-profiles?oficial=true`)).json();
  expect(perfiles.profiles.some((p: { measured_by?: string | null }) => /Filk/.test(p.measured_by || ''))).toBe(true);
});

test('un auricular inalámbrico con DAC integrado (Soundcore Space One) también se puede usar por cable con una fuente', async ({ page }) => {
  await page.goto('/dashboard?tab=catalog');
  await page.getByLabel('Buscar en el catálogo').fill('Space One');
  const tarjeta = page.getByTestId('tarjeta-equipo').filter({ hasText: 'Anker Soundcore Space One' });
  // Trae su DAC y, a diferencia del Zeus-X, tiene medición (oratory1990 y Rtings)
  await expect(tarjeta.getByTestId('pastilla-dac-integrado')).toBeVisible();
  await expect(tarjeta.getByTitle('Tiene medición de respuesta en frecuencia')).toBeVisible();
  await tarjeta.getByRole('button', { name: /Agregar al inventario/ }).click();
  await expect(page.getByTestId('cadena-dac-integrado')).toBeVisible();

  // Por defecto suena solo; al elegir usarlo por cable aparecen la fuente, el medidor y el cálculo
  await page.getByRole('tab', { name: 'Sinergia' }).click();
  await expect(page.getByTestId('sinergia-dac-integrado')).toBeVisible();
  await page.getByTestId('usar-fuente-aparte').check();
  await expect(page.getByTestId('sinergia-dac-integrado')).toHaveCount(0);
  await expect(page.getByLabel(/Amplificador \/ Fuente|Fuente \/ DAC/)).toBeVisible();
  await expect(page.getByRole('meter')).toBeVisible();
  await expect(page.getByTestId('cadena-por-cable')).toBeVisible();

  // Volver a usarlo solo
  await page.getByTestId('usar-fuente-aparte').uncheck();
  await expect(page.getByTestId('sinergia-dac-integrado')).toBeVisible();
  await expect(page.getByTestId('cadena-dac-integrado')).toBeVisible();
});

test('un usuario nuevo ve cómo empezar y, al cargar sus equipos, la cadena y el nombre del setup los siguen', async ({ browser }) => {
  const { contexto, page } = await sesionDeUsuarioNuevo(browser);
  try {
    await page.goto('/dashboard?tab=ajustar&vista=ecualizar');
    // Sin perfiles propios: cómo empezar, y un atajo a los oficiales
    const sinPerfiles = page.getByTestId('sin-perfiles');
    await expect(sinPerfiles).toBeVisible();
    await sinPerfiles.getByRole('button', { name: 'Ver los oficiales' }).click();
    await expect(page.getByRole('button', { name: /^Oficiales \(/ })).toHaveAttribute('aria-pressed', 'true');

    // Inventario vacío con salida al catálogo; mientras tanto la cadena es de ejemplo
    const vacio = page.getByTestId('inventario-vacio');
    await expect(vacio).toBeVisible();
    await expect(page.getByText('De ejemplo', { exact: true })).toBeVisible();
    await vacio.getByRole('button', { name: 'Catálogo' }).click();
    await expect(page.getByRole('tab', { name: 'Catálogo' })).toHaveAttribute('aria-selected', 'true');

    // Un auricular y una fuente agregados pasan a la cadena y se guardan en un setup con su nombre
    const buscador = page.getByLabel('Buscar en el catálogo');
    const agregar = async (busqueda: string, nombre: string) => {
      await buscador.fill(busqueda);
      await page.getByTestId('tarjeta-equipo').filter({ hasText: nombre }).getByRole('button', { name: /Agregar al inventario/ }).click();
      await expect(page.getByText(`«${nombre}» agregado al inventario`)).toBeVisible();
    };
    const items = page.getByTestId('item-inventario');
    const setupActivo = page.getByLabel('Setup activo').locator('option:checked');
    await agregar('HD 600', 'Sennheiser HD 600');
    await agregar('Atom Amp 2', 'JDS Labs Atom Amp 2');
    await expect(items).toHaveCount(2);
    await expect(items.filter({ hasText: 'En la cadena' })).toHaveCount(2);
    await expect(page.getByText('De ejemplo', { exact: true })).toHaveCount(0);
    await expect(setupActivo).toHaveText('Sennheiser HD 600 + JDS Labs Atom Amp 2');

    // Otra fuente entra a la cadena y el nombre automático del setup la sigue
    await agregar('Magni+', 'Schiit Magni+');
    await expect(setupActivo).toHaveText('Sennheiser HD 600 + Schiit Magni+');
    // Un clic en la fuente anterior la vuelve a usar
    await items.filter({ hasText: 'JDS Labs Atom Amp 2' }).click();
    await expect(items.filter({ hasText: 'JDS Labs Atom Amp 2' })).toContainText('En la cadena');
    await expect(setupActivo).toHaveText('Sennheiser HD 600 + JDS Labs Atom Amp 2');

    // Cambiar la fuente en Sinergia avisa que la cadena no está guardada; Guardar la guarda
    await page.getByRole('tab', { name: 'Sinergia' }).click();
    const fuente = page.locator('#sinergia-src');
    await fuente.selectOption((await fuente.locator('option', { hasText: 'Schiit Magni+' }).first().getAttribute('value'))!);
    const aviso = page.getByRole('status').filter({ hasText: 'La cadena cambió y no está guardada en el setup.' });
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Guardar' }).click();
    await expect(aviso).toHaveCount(0);
    await expect(setupActivo).toHaveText('Sennheiser HD 600 + Schiit Magni+');

    // Todo quedó en la cuenta
    await page.reload();
    await expect(items).toHaveCount(3);
    await expect(setupActivo).toHaveText('Sennheiser HD 600 + Schiit Magni+');
  } finally {
    await contexto.close();
  }
});

test('los diálogos tapan toda la ventana, guardan el foco y Escape cierra solo el de más arriba', async ({ page }) => {
  const usuario = leerUsuario();
  const fuentes = await api('/sources');
  const nombre = `Diálogo E2E ${Date.now().toString(36)}`;
  const creado = await api(`/usuarios/${usuario.id}/setups`, {
    method: 'POST',
    token: usuario.token,
    body: { setup_name: nombre, headphone_id: usuario.headphoneId, source_id: (fuentes.data.sources ?? fuentes.data)[0].id, is_active: false }
  });
  expect(creado.status).toBe(201);
  try {
    await page.goto('/dashboard?tab=catalog');
    const abrir = page.getByRole('button', { name: 'Gestionar setups' });
    await abrir.click();
    const modal = page.getByRole('dialog', { name: 'Mis setups' });
    await expect(modal.getByText(nombre)).toBeVisible();
    // El fondo oscuro cubre toda la ventana, sin franjas
    const fondo = await modal.evaluate(d => { const r = d.parentElement!.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
    expect(fondo).toEqual([0, 0, 1440, 900]);
    // Tab y Mayús+Tab no salen del diálogo
    for (let i = 0; i < 15; i++) await page.keyboard.press('Tab');
    expect(await modal.evaluate(d => d.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 15; i++) await page.keyboard.press('Shift+Tab');
    expect(await modal.evaluate(d => d.contains(document.activeElement))).toBe(true);

    // Con la confirmación encima, Escape cierra solo la confirmación
    const fila = modal.locator('div', { hasText: nombre }).filter({ has: page.getByRole('button', { name: 'Borrar' }) }).last();
    await fila.getByRole('button', { name: 'Borrar' }).click();
    const confirmacion = page.getByRole('alertdialog');
    await expect(confirmacion).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirmacion).toHaveCount(0);
    await expect(modal).toBeVisible();
    // Otro Escape cierra el diálogo y el foco vuelve al botón que lo abrió
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(abrir).toBeFocused();

    // Mi cuenta, abierta desde el menú del usuario, devuelve el foco al botón del menú
    const menuUsuario = page.getByRole('button', { name: `Menú de ${usuario.username}` });
    await menuUsuario.click();
    await page.getByRole('menuitem', { name: 'Mi cuenta' }).click();
    const cuenta = page.getByRole('dialog', { name: usuario.username });
    await expect(cuenta).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cuenta).toHaveCount(0);
    await expect(menuUsuario).toBeFocused();
  } finally {
    await api(`/usuarios/${usuario.id}/setups/${creado.data.setup_creado.id}`, { method: 'DELETE', token: usuario.token });
  }
});

test('las pestañas entran enteras desde 1280 px y la pestaña del navegador dice la sección', async ({ page }) => {
  for (const ancho of [1280, 1440]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto('/dashboard?tab=catalog');
    const pestanas = page.getByRole('tablist', { name: 'Secciones del dashboard' }).getByRole('tab');
    await expect(pestanas.first()).toBeVisible();
    const cortadas = await pestanas.evaluateAll(els => {
      const lista = els[0].parentElement!.getBoundingClientRect();
      return els.filter(e => { const r = e.getBoundingClientRect(); return r.left < lista.left - 1 || r.right > lista.right + 1; }).map(e => e.textContent);
    });
    expect(cortadas, `${ancho} px`).toEqual([]);
  }
  await expect(page).toHaveTitle('Catálogo · MixxMatch');
  await page.getByRole('tab', { name: 'Sinergia' }).click();
  await expect(page).toHaveTitle('Sinergia · MixxMatch');
  await page.goto('/dashboard?tab=ajustar&vista=comparar');
  await expect(page).toHaveTitle('Comparar curvas · MixxMatch');
});

test('Fuentes Hi-Res compara los servicios de streaming y si llegan sin cambios al DAC', async ({ page }) => {
  await page.goto('/dashboard?tab=sources');
  await expect(page).toHaveTitle('Fuentes Hi-Res · MixxMatch');
  const servicios = page.getByTestId('servicio-streaming');
  await expect(servicios).toHaveCount(6);
  await expect(servicios.filter({ hasText: 'Qobuz' })).toContainText('Modo exclusivo');
  await expect(servicios.filter({ hasText: 'Apple Music' })).toContainText('Pasa por el mezclador');
  await expect(servicios.filter({ hasText: 'YouTube Music' })).toContainText('con pérdida');
});
