// =========================================================================
// MIXXMATCH ESCRITORIO - CONTROL DE LAS SALIDAS DE AUDIO (SECCIÓN DISPOSITIVOS)
// Lo que la ventana puede pedir sobre las salidas de audio de Windows, a través del ayudante
// nativo (audioDeWindows.js): formatos que acepta cada salida, si otro programa la tiene en modo
// exclusivo, volumen, silencio, salida predeterminada y formato en modo compartido.
//  - Cada pedido se valida acá: la salida tiene que estar en la última lista del ayudante y los
//    números, dentro de las opciones (el ayudante vuelve a comprobarlo).
//  - Salida predeterminada y formato usan una interfaz de Windows no documentada: el ayudante
//    comprueba al arrancar que responde ("cambios" en su estado) y, si no, se rechazan con el motivo.
//  - El cambio de formato queda pendiente: si nadie lo confirma ("¿se escucha bien?"), a los 10 s
//    vuelve solo al formato anterior. Al cerrar la app con un cambio pendiente, también vuelve.
// =========================================================================

// Formatos que se pueden elegir (los mismos que prueba el ayudante)
const FRECUENCIAS = [44100, 48000, 88200, 96000, 176400, 192000, 352800, 384000];
const BITS = [16, 24, 32];
// Cuánto se espera la confirmación de un formato nuevo antes de volver al anterior
const ESPERA_CONFIRMAR_MS = 10 * 1000;
const LARGO_ERROR = 300;

// Texto de un error para mostrar
const mensaje = error => String(error instanceof Error ? error.message : error).slice(0, LARGO_ERROR);

// Formatos que contestó el ayudante, válidos, sin repetir y ordenados (frecuencia y después bits)
function limpiarFormatos(datos) {
  const lista = datos && Array.isArray(datos.formatos) ? datos.formatos : [];
  const vistos = new Set();
  return lista
    .filter(f => f && FRECUENCIAS.includes(f.hz) && BITS.includes(f.bits))
    .map(f => ({ hz: f.hz, bits: f.bits }))
    .filter(f => {
      const clave = `${f.hz}:${f.bits}`;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .sort((a, b) => a.hz - b.hz || a.bits - b.bits);
}

// ¿Se puede volver a este formato desde MixxMatch? (PCM entero, frecuencia y bits de la lista)
const restaurable = formato => Boolean(formato) && !formato.flotante && FRECUENCIAS.includes(formato.hz) && BITS.includes(formato.bits);

/**
 * Crea el control de las salidas de audio.
 *  ayudante:  () => el ayudante abierto ({ pedir, pedirEstado }) o null si no está
 *  salidas:   () => las salidas de la última lista del ayudante ({ id, nombre, formato, ... })
 *  alCambiar: () => el estado del control cambió (main.js avisa a las ventanas)
 *  espera, programar, cancelar: tiempo y reloj para confirmar el formato (los tests los cambian)
 */
function crearControlDeAudio({
  ayudante, salidas, alCambiar = () => {}, espera = ESPERA_CONFIRMAR_MS, programar = setTimeout, cancelar = clearTimeout, ahora = Date.now
}) {
  let cambios = null;
  let motivoCambios = null;
  // Cambio de formato esperando confirmación: { salidaId, nombre, anterior, nuevo, vence }
  let pendiente = null;
  let temporizador = null;
  let ultimoError = null;

  // El ayudante abierto, o un error claro
  function abierto() {
    const a = ayudante();
    if (!a) throw new Error('El control de las salidas necesita el ayudante de audio de Windows, y no está andando.');
    return a;
  }

  // La salida con ese ID en la última lista del ayudante, o un error
  function salidaConocida(id) {
    const salida = typeof id === 'string' ? salidas().find(s => s.id === id) : null;
    if (!salida) throw new Error('Esa salida de audio ya no está conectada.');
    return salida;
  }

  // Salida predeterminada y formato solo si Windows deja hacerlos
  function exigirCambios() {
    if (cambios !== true) {
      throw new Error(motivoCambios || 'Windows no deja cambiar la salida predeterminada ni el formato desde MixxMatch. Podés hacerlo desde la configuración de sonido de Windows.');
    }
  }

  // Vuelve al formato anterior (por pedido del usuario, por tiempo o al salir)
  async function volverAlAnterior() {
    if (!pendiente) return;
    const cambio = pendiente;
    pendiente = null;
    cancelar(temporizador);
    temporizador = null;
    try {
      await abierto().pedir('formato', cambio.salidaId, cambio.anterior.hz, cambio.anterior.bits);
      ultimoError = null;
    } catch (error) {
      ultimoError = `No se pudo volver al formato anterior de «${cambio.nombre}»: ${mensaje(error)}`;
    }
    alCambiar();
  }

  return {
    // Lo que el control agrega al estado de la app
    estado() {
      return {
        control: Boolean(ayudante()),
        cambios: ayudante() ? cambios : false,
        motivoCambios: ayudante() ? motivoCambios : null,
        formatoPendiente: pendiente ? { ...pendiente, anterior: { ...pendiente.anterior }, nuevo: { ...pendiente.nuevo } } : null,
        ultimoError
      };
    },

    // El ayudante informó si se pueden hacer cambios (en cada estado)
    capacidades(nuevoCambios, nuevoMotivo) {
      const valor = typeof nuevoCambios === 'boolean' ? nuevoCambios : null;
      const motivo = typeof nuevoMotivo === 'string' ? nuevoMotivo : null;
      if (valor === cambios && motivo === motivoCambios) return;
      cambios = valor;
      motivoCambios = motivo;
      alCambiar();
    },

    // Formatos que acepta una salida
    async formatos(id) {
      salidaConocida(id);
      return limpiarFormatos(await abierto().pedir('formatos', id));
    },

    // Si otro programa tiene la salida en modo exclusivo (null = no se sabe)
    async exclusivo(id) {
      salidaConocida(id);
      const datos = await abierto().pedir('exclusivo', id);
      return datos && typeof datos.exclusivo === 'boolean' ? datos.exclusivo : null;
    },

    // Volumen de 0 a 100
    async volumen(id, valor) {
      salidaConocida(id);
      if (!Number.isInteger(valor) || valor < 0 || valor > 100) throw new Error('El volumen tiene que ir de 0 a 100.');
      await abierto().pedir('volumen', id, valor);
    },

    // Silencia la salida o le vuelve a dar sonido
    async silenciar(id, silencio) {
      salidaConocida(id);
      if (typeof silencio !== 'boolean') throw new Error('El silencio tiene que ser verdadero o falso.');
      await abierto().pedir('silenciar', id, silencio ? 1 : 0);
    },

    // Deja la salida como predeterminada de Windows
    async predeterminar(id) {
      salidaConocida(id);
      exigirCambios();
      await abierto().pedir('predeterminar', id);
    },

    // Cambia el formato de la salida y lo deja esperando confirmación
    async cambiarFormato(id, hz, bits) {
      const salida = salidaConocida(id);
      exigirCambios();
      if (!FRECUENCIAS.includes(hz) || !BITS.includes(bits)) throw new Error('Ese formato no está entre los que MixxMatch puede elegir.');
      if (pendiente) throw new Error('Primero confirmá o deshacé el cambio de formato anterior.');
      const anterior = salida.formato;
      if (!restaurable(anterior)) {
        throw new Error('El formato actual de esa salida no se puede restaurar desde MixxMatch, así que no se cambia desde acá. Podés hacerlo desde la configuración de sonido de Windows.');
      }
      if (anterior.hz === hz && anterior.bits === bits) return;
      await abierto().pedir('formato', id, hz, bits);
      ultimoError = null;
      pendiente = { salidaId: id, nombre: salida.nombre, anterior: { hz: anterior.hz, bits: anterior.bits }, nuevo: { hz, bits }, vence: ahora() + espera };
      temporizador = programar(() => { volverAlAnterior(); }, espera);
      alCambiar();
    },

    // El formato nuevo se escucha bien: queda
    confirmarFormato() {
      if (!pendiente) return;
      cancelar(temporizador);
      temporizador = null;
      pendiente = null;
      alCambiar();
    },

    // Vuelve ya al formato anterior
    deshacerFormato: volverAlAnterior,

    // Vuelve a leer las salidas
    async escanear() {
      await abierto().pedir('estado');
    },

    // Al cerrar la app: si quedó un formato sin confirmar, se manda la vuelta atrás (el ayudante la
    // atiende antes de terminar)
    alSalir() {
      if (!pendiente || !ayudante()) return;
      const cambio = pendiente;
      pendiente = null;
      cancelar(temporizador);
      ayudante().pedir('formato', cambio.salidaId, cambio.anterior.hz, cambio.anterior.bits).catch(() => {});
    }
  };
}

module.exports = { crearControlDeAudio, limpiarFormatos, FRECUENCIAS, BITS, ESPERA_CONFIRMAR_MS };
