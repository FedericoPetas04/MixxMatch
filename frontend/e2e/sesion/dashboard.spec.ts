// =========================================================================
// MIXXMATCH E2E - DASHBOARD CON SESIÓN
// Catálogo, Ajustar sonido y exportación (también .mixxeq y "Abrir en la app"), archivos de EQ
// arrastrados a la ventana, links viejos, equipos propios y setups, pestañas, menú del usuario y
// panel del celular con teclado, con la sesión del usuario de prueba guardada en global-setup.
// =========================================================================

import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { leerUsuario } from '../apoyo';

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

  await page.route('http://localhost:3000/**', ruta => ruta.abort('connectionrefused'));
  await page.reload();
  await expect(page.getByText(/Sennheiser HD/).first()).toBeVisible();
  await expect(page.getByText(/Sin conexión con el servidor: se muestran los datos guardados el/)).toBeVisible();
  // Agregar al inventario necesita el servidor
  await page.getByRole('button', { name: 'Añadir al Inventario' }).first().click();
  await expect(page.getByText('Sin conexión con el servidor de MixxMatch: no se pudo guardar.')).toBeVisible();

  await page.unroute('http://localhost:3000/**');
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
  await expect(menu.getByRole('menuitem', { name: 'Mi Cuenta' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Configuración' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(menu.getByRole('menuitem', { name: 'Cerrar Sesión' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { expanded: false }).filter({ hasText: leerUsuario().username })).toBeFocused();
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
