// =========================================================================
// MIXXMATCH ESCRITORIO - ÍCONO EN LA BANDEJA DEL SISTEMA (WINDOWS)
// Muestra el ícono junto al reloj: de color cuando suena un EQ y gris cuando no. Clic: abre la
// ventana; clic derecho: el menú de menuBandeja.js (encender, cambiar de perfil, opciones, salir).
// Los íconos están en recursos/ (bandeja.png y bandeja-apagada.png, con su versión @2x).
// =========================================================================

const { Menu, Tray, nativeImage } = require('electron');
const path = require('node:path');
const { plantillaMenu, textoBandeja } = require('./menuBandeja');

const RECURSOS = path.join(__dirname, 'recursos');

// Crea el ícono de la bandeja. Devuelve null si el sistema no lo permite.
function crearBandeja(acciones) {
  const iconos = {
    encendido: nativeImage.createFromPath(path.join(RECURSOS, 'bandeja.png')),
    apagado: nativeImage.createFromPath(path.join(RECURSOS, 'bandeja-apagada.png'))
  };

  let tray;
  try {
    tray = new Tray(iconos.apagado);
  } catch (error) {
    console.warn('MixxMatch: no se pudo crear el ícono de la bandeja', error);
    return null;
  }
  tray.setToolTip('MixxMatch');
  tray.on('click', () => acciones.abrir());

  return {
    // Redibuja el ícono, el texto y el menú con el estado nuevo
    actualizar(estado) {
      if (tray.isDestroyed()) return;
      const suena = estado.perfiles.some(p => p.id === estado.perfilActivo) && estado.encendido;
      tray.setImage(suena ? iconos.encendido : iconos.apagado);
      tray.setToolTip(textoBandeja(estado));
      tray.setContextMenu(Menu.buildFromTemplate(plantillaMenu(estado, acciones)));
    },

    // Globo de aviso junto al ícono (solo Windows)
    aviso(titulo, texto) {
      if (process.platform === 'win32' && !tray.isDestroyed()) {
        tray.displayBalloon({ title: titulo, content: texto, icon: iconos.encendido });
      }
    }
  };
}

module.exports = { crearBandeja };
