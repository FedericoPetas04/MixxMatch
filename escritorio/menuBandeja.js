// =========================================================================
// MIXXMATCH ESCRITORIO - MENÚ DEL ÍCONO DE LA BANDEJA
// Arma, a partir del estado del EQ del sistema, el menú del ícono junto al reloj y el texto que
// aparece al pasar el mouse. No usa Electron (bandeja.js lo convierte en menú), así se puede testear.
// =========================================================================

const LARGO_ETIQUETA = 70;
// Windows corta el texto del ícono a 127 caracteres
const LARGO_TOOLTIP = 127;

// Texto apto para un ítem de menú: en Windows "&" marca la tecla de acceso, así que se duplica
function etiqueta(texto) {
  const corto = texto.length > LARGO_ETIQUETA ? `${texto.slice(0, LARGO_ETIQUETA - 1)}…` : texto;
  return corto.replace(/&/g, '&&');
}

// Perfil que suena (o null)
function perfilActivo(estado) {
  return estado.perfiles.find(p => p.id === estado.perfilActivo) || null;
}

// Texto del ícono al pasar el mouse
function textoBandeja(estado) {
  const perfil = perfilActivo(estado);
  const texto = !perfil
    ? 'MixxMatch · sin EQ'
    : `MixxMatch · ${perfil.nombre}${estado.encendido ? '' : ' (apagado)'}`;
  return texto.length > LARGO_TOOLTIP ? `${texto.slice(0, LARGO_TOOLTIP - 1)}…` : texto;
}

// Plantilla del menú (formato de Menu.buildFromTemplate). "acciones" tiene alternar, usarPerfil,
// configurar, abrir, salir y (opcional) mini, que abre o cierra la mini ventana; los errores de cada acción se informan con alError.
function plantillaMenu(estado, acciones) {
  const perfil = perfilActivo(estado);
  const ejecutar = funcion => () => {
    Promise.resolve().then(funcion).catch(error => acciones.alError && acciones.alError(error));
  };

  return [
    { label: etiqueta(perfil ? `Suena: ${perfil.nombre}` : 'Sin EQ'), enabled: false },
    ...(estado.salidaActual
      ? [{ label: etiqueta(`Salida: ${estado.salidaActual.nombre}${estado.salidaActual.apo === false ? ' (sin Equalizer APO)' : ''}`), enabled: false }]
      : []),
    { type: 'separator' },
    {
      label: 'EQ encendido',
      type: 'checkbox',
      checked: Boolean(perfil) && estado.encendido,
      enabled: Boolean(perfil),
      // Solo muestra el atajo al costado; el atajo global lo registra main.js
      ...(estado.atajo && estado.atajoRegistrado ? { accelerator: estado.atajo, registerAccelerator: false } : {}),
      click: ejecutar(() => acciones.alternar())
    },
    {
      label: 'Perfil',
      submenu: [
        { label: 'Sin EQ', type: 'radio', checked: !perfil, click: ejecutar(() => acciones.usarPerfil(null)) },
        ...(estado.perfiles.length ? [{ type: 'separator' }] : []),
        ...estado.perfiles.map(p => ({
          label: etiqueta(p.nombre),
          type: 'radio',
          checked: p.id === estado.perfilActivo,
          click: ejecutar(() => acciones.usarPerfil(p.id))
        }))
      ]
    },
    { type: 'separator' },
    {
      label: 'EQ automático por salida',
      type: 'checkbox',
      checked: estado.eqAutomatico,
      click: ejecutar(() => acciones.configurar({ eqAutomatico: !estado.eqAutomatico }))
    },
    ...(estado.arranqueDisponible
      ? [{
          label: 'Arrancar con Windows',
          type: 'checkbox',
          checked: estado.arrancarConSistema,
          click: ejecutar(() => acciones.configurar({ arrancarConSistema: !estado.arrancarConSistema }))
        }]
      : []),
    { type: 'separator' },
    ...(acciones.mini
      ? [{ label: 'Mini ventana', type: 'checkbox', checked: estado.miniAbierta === true, click: ejecutar(() => acciones.mini()) }]
      : []),
    { label: 'Abrir MixxMatch', click: ejecutar(() => acciones.abrir()) },
    { label: 'Salir', click: ejecutar(() => acciones.salir()) }
  ];
}

module.exports = { plantillaMenu, textoBandeja, etiqueta };
