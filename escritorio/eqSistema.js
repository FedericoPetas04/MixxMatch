// =========================================================================
// MIXXMATCH ESCRITORIO - EQ DEL SISTEMA: PERFILES, SALIDAS Y COMPARACIÓN
// Decide qué EQ suena en Equalizer APO y lo recuerda entre sesiones (la parte "eq" de ajustes.js):
//  - Perfiles guardados: cada EQ que se aplica al sistema queda guardado en la app con su nombre
//    (si ya había uno con ese nombre, se actualiza), para elegirlo después desde la bandeja.
//  - EQ automático por salida: lo que se elige mientras suena una salida de audio (auricular o DAC)
//    queda asociado a esa salida. Al cambiar de salida suena el perfil asociado. Si la salida no
//    tiene perfil, según la preferencia: ninguno, lo que venía sonando o el perfil por defecto.
//    Las salidas se reconocen por su ID fijo de Windows; las asociaciones guardadas solo con el
//    nombre (detección por Chromium) se reconocen por el nombre y pasan al ID cuando aparece.
//  - Encendido / apagado: apagar deja solo el preamp, para comparar con y sin EQ al mismo volumen.
//  - Al volver de la suspensión: si lo que hay en Equalizer APO no es lo que tiene que sonar (se
//    tocó el archivo o se sacó MixxMatch de su configuración), se vuelve a escribir.
// Si el EQ automático está activo lo dicen las preferencias (preferencias.js), que main.js le pasa.
// Las operaciones corren de a una y en orden. Si Equalizer APO no deja escribir, nada cambia y
// el error queda en el estado (ultimoError) para mostrarlo en la app.
// =========================================================================

const crypto = require('node:crypto');
const { MAXIMO_PERFILES, LARGO_NOMBRE, LARGO_SALIDA, normalizarEq } = require('./ajustes');
const { limpiarFormato } = require('./salidaDeAudio');

// Texto de un error para mostrar
const mensaje = error => (error instanceof Error ? error.message : String(error));

// Texto en una línea, sin espacios repetidos y con largo máximo
const enUnaLinea = (valor, largo) => (typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, largo) : '');

// Clave para comparar nombres de perfiles sin importar mayúsculas
const clave = nombre => enUnaLinea(nombre, LARGO_NOMBRE).toLowerCase();

// Preamp de un EQ, en dB, leído de su texto (null si no tiene)
function preampDe(textoApo) {
  const encontrado = /^Preamp:\s*(-?\d+(?:\.\d+)?)\s*dB\s*$/im.exec(typeof textoApo === 'string' ? textoApo : '');
  return encontrado ? Number(encontrado[1]) : null;
}

// Salida de audio con la forma { id, nombre, tipo, apo, formato, volumen, silencio } (null si no sirve)
function limpiarSalida(salida) {
  if (!salida || typeof salida !== 'object') return null;
  const id = enUnaLinea(salida.id, LARGO_SALIDA);
  if (!id) return null;
  return {
    id,
    nombre: enUnaLinea(salida.nombre, LARGO_SALIDA) || id,
    tipo: typeof salida.tipo === 'string' ? salida.tipo.slice(0, 40) : null,
    apo: typeof salida.apo === 'boolean' ? salida.apo : null,
    formato: limpiarFormato(salida.formato),
    volumen: Number.isInteger(salida.volumen) && salida.volumen >= 0 && salida.volumen <= 100 ? salida.volumen : null,
    silencio: typeof salida.silencio === 'boolean' ? salida.silencio : null
  };
}

/**
 * Crea el controlador del EQ del sistema.
 *  apo:          módulo equalizerApo (validarTextoApo, estado, aplicar, comparar, quitar)
 *  ajustes:      la parte "eq" de los ajustes leídos del disco
 *  guardar:      async (ajustes) => la guarda en el disco
 *  alCambiar:    (estado) => avisa a la ventana y a la bandeja
 *  eqAutomatico: () => true si la preferencia del EQ automático por salida está activa
 *  sinPerfil:    () => { regla, perfilPorDefecto }: qué suena en una salida sin perfil
 *                ('nada', 'mantener' lo que venía sonando o 'porDefecto' con ese perfil)
 *  extras:       () => datos que agrega main.js al estado (atajo, arranque, bandeja)
 */
function crearControlador({
  apo, ajustes: iniciales, guardar = async () => {}, alCambiar = () => {}, eqAutomatico = () => true,
  sinPerfil = () => ({ regla: 'nada', perfilPorDefecto: null }), extras = () => ({})
}) {
  let ajustes = normalizarEq(iniciales);
  let salidaActual = null;
  let salidas = [];
  let ultimoError = null;
  let cola = Promise.resolve();

  // Ejecuta las operaciones de a una, en el orden en que llegan
  function enCola(tarea) {
    const resultado = cola.then(tarea);
    cola = resultado.catch(() => {});
    return resultado;
  }

  // Perfil guardado con ese id (o null)
  const buscarPerfil = id => ajustes.perfiles.find(p => p.id === id) || null;

  // ¿La asignación es de esa salida? Por el ID, o por el nombre si se guardó sin ID fijo
  const esDeSalida = (a, s) => a.salidaId === s.id || a.salidaId === s.nombre || (s.id === s.nombre && a.nombre === s.nombre);

  // Asignación de una salida (null si no tiene); primero la que coincide por ID
  function asignacionDe(s) {
    return ajustes.asignaciones.find(a => a.salidaId === s.id) || ajustes.asignaciones.find(a => esDeSalida(a, s)) || null;
  }

  // Perfil que suena al pasar a una salida que no tiene uno asociado, según la preferencia
  function perfilSinAsignacion() {
    const { regla, perfilPorDefecto } = sinPerfil();
    if (regla === 'mantener') return ajustes.perfilActivo;
    if (regla === 'porDefecto' && buscarPerfil(perfilPorDefecto)) return perfilPorDefecto;
    return null;
  }

  // Con el EQ automático, la elección actual queda asociada a la salida que está sonando
  function recordarParaSalida(a) {
    if (!eqAutomatico() || !salidaActual) return a;
    const resto = a.asignaciones.filter(x => !esDeSalida(x, salidaActual));
    return {
      ...a,
      asignaciones: a.perfilActivo ? [...resto, { salidaId: salidaActual.id, nombre: salidaActual.nombre, perfilId: a.perfilActivo }] : resto
    };
  }

  // Con demasiados perfiles se descartan los más viejos que no suenan ni están asociados a una salida
  function recortar(a, protegido) {
    let perfiles = a.perfiles;
    while (perfiles.length > MAXIMO_PERFILES) {
      const enUso = new Set([protegido, a.perfilActivo, ...a.asignaciones.map(x => x.perfilId)]);
      const libres = perfiles.filter(p => !enUso.has(p.id));
      const opciones = libres.length ? libres : perfiles.filter(p => p.id !== protegido && p.id !== a.perfilActivo);
      const masViejo = opciones.reduce((x, y) => (Date.parse(y.actualizado) < Date.parse(x.actualizado) ? y : x));
      perfiles = perfiles.filter(p => p.id !== masViejo.id);
    }
    const ids = new Set(perfiles.map(p => p.id));
    return { ...a, perfiles, asignaciones: a.asignaciones.filter(x => ids.has(x.perfilId)) };
  }

  // Escribe en Equalizer APO lo que dicen los ajustes
  function sonar(a) {
    const perfil = a.perfiles.find(p => p.id === a.perfilActivo);
    if (!perfil) return apo.quitar();
    return a.encendido ? apo.aplicar(perfil.textoApo, perfil.nombre) : apo.comparar(perfil.textoApo, perfil.nombre);
  }

  // Estado para la ventana y la bandeja (sin el texto de los EQ)
  async function estado() {
    const estadoApo = await Promise.resolve()
      .then(() => apo.estado())
      .catch(error => ({ disponible: false, motivo: mensaje(error) }));
    const activo = buscarPerfil(ajustes.perfilActivo);
    return {
      apo: estadoApo,
      perfiles: ajustes.perfiles.map(({ id, nombre, actualizado }) => ({ id, nombre, actualizado })),
      perfilActivo: ajustes.perfilActivo,
      encendido: ajustes.encendido,
      // Preamp del perfil que suena (queda puesto también con el EQ apagado para comparar)
      preampDb: activo ? preampDe(activo.textoApo) : null,
      eqAutomatico: eqAutomatico(),
      asignaciones: ajustes.asignaciones.map(a => ({ ...a })),
      salidaActual: salidaActual ? { ...salidaActual } : null,
      salidas: salidas.map(s => ({ ...s })),
      ultimoError,
      ...extras()
    };
  }

  // Manda el estado a la ventana y a la bandeja
  async function avisar() {
    try {
      alCambiar(await estado());
    } catch (error) {
      console.warn('MixxMatch: no se pudo avisar el estado', error);
    }
  }

  // Pasa a los ajustes nuevos. Con "escribir", primero los hace sonar: si Equalizer APO falla, no cambia nada.
  async function cambiar(nuevos, escribir) {
    if (escribir) {
      try {
        await sonar(nuevos);
        ultimoError = null;
      } catch (error) {
        ultimoError = mensaje(error);
        await avisar();
        throw error;
      }
    }
    ajustes = normalizarEq(nuevos);
    try {
      await guardar(ajustes);
    } catch (error) {
      console.warn('MixxMatch: no se pudieron guardar los ajustes', error);
    }
    await avisar();
  }

  return {
    estado,

    // Copia de lo guardado del EQ (perfiles, cuál suena, encendido y asignaciones)
    leer: () => ({ ...ajustes }),

    // Nombre y texto de un perfil guardado (para subirlo a la cuenta); null si no existe
    textoDePerfil(id) {
      const perfil = buscarPerfil(id);
      return perfil ? { nombre: perfil.nombre, textoApo: perfil.textoApo } : null;
    },

    // Vuelve a mandar el estado (por ejemplo, cuando cambia algo que maneja main.js)
    notificar: () => enCola(avisar),

    // Guarda el EQ que llega del frontend (o actualiza el del mismo nombre) y lo hace sonar
    aplicarTexto: (textoApo, nombre) => enCola(async () => {
      const texto = apo.validarTextoApo(textoApo);
      const nombreLimpio = enUnaLinea(nombre, LARGO_NOMBRE) || 'EQ de MixxMatch';
      const existente = ajustes.perfiles.find(p => clave(p.nombre) === clave(nombreLimpio));
      const perfil = {
        id: existente ? existente.id : crypto.randomUUID(),
        nombre: nombreLimpio,
        textoApo: texto,
        actualizado: new Date().toISOString()
      };
      const perfiles = existente
        ? ajustes.perfiles.map(p => (p.id === perfil.id ? perfil : p))
        : [...ajustes.perfiles, perfil];
      const nuevos = recordarParaSalida({ ...ajustes, perfiles, perfilActivo: perfil.id, encendido: true });
      await cambiar(recortar(nuevos, perfil.id), true);
    }),

    // Hace sonar un perfil guardado (null = sin EQ)
    usarPerfil: id => enCola(async () => {
      if (id !== null && !buscarPerfil(id)) throw new Error('Ese perfil ya no está guardado en la app.');
      await cambiar(recordarParaSalida({ ...ajustes, perfilActivo: id, encendido: true }), true);
    }),

    // Enciende o apaga el EQ que suena (apagado = solo el preamp)
    encender: valor => enCola(async () => {
      if (!buscarPerfil(ajustes.perfilActivo)) throw new Error('No hay ningún EQ sonando para encender o apagar.');
      if (ajustes.encendido === Boolean(valor)) return;
      await cambiar({ ...ajustes, encendido: Boolean(valor) }, true);
    }),

    // Atajo de teclado: invierte encendido y apagado. Devuelve cómo quedó (null si no hay EQ sonando)
    alternar: () => enCola(async () => {
      if (!buscarPerfil(ajustes.perfilActivo)) return null;
      await cambiar({ ...ajustes, encendido: !ajustes.encendido }, true);
      return ajustes.encendido;
    }),

    // Atajos de teclado: pasa al perfil guardado siguiente (1) o anterior (-1), dando la vuelta.
    // Devuelve el nombre del que quedó sonando (null si no hay perfiles guardados).
    rotar: sentido => enCola(async () => {
      const total = ajustes.perfiles.length;
      if (total === 0) return null;
      const actual = ajustes.perfiles.findIndex(p => p.id === ajustes.perfilActivo);
      const paso = sentido < 0 ? -1 : 1;
      const destino = actual === -1 ? (paso > 0 ? 0 : total - 1) : (actual + paso + total) % total;
      const perfil = ajustes.perfiles[destino];
      if (perfil.id !== ajustes.perfilActivo || !ajustes.encendido) {
        await cambiar(recordarParaSalida({ ...ajustes, perfilActivo: perfil.id, encendido: true }), true);
      }
      return perfil.nombre;
    }),

    // Borra un perfil guardado; si sonaba, queda sin EQ
    borrarPerfil: id => enCola(async () => {
      if (!buscarPerfil(id)) return;
      const sonaba = ajustes.perfilActivo === id;
      await cambiar({
        ...ajustes,
        perfiles: ajustes.perfiles.filter(p => p.id !== id),
        asignaciones: ajustes.asignaciones.filter(a => a.perfilId !== id),
        perfilActivo: sonaba ? null : ajustes.perfilActivo,
        encendido: sonaba ? true : ajustes.encendido
      }, sonaba);
    }),

    // Asocia un perfil a una salida (null = sin EQ), por su ID. Si es la salida actual y el EQ
    // automático está activo, suena ya.
    asignar: (salidaId, id) => enCola(async () => {
      const idSalida = enUnaLinea(salidaId, LARGO_SALIDA);
      if (!idSalida) throw new Error('Falta la salida de audio.');
      const conocida = [salidaActual, ...salidas].find(s => s && s.id === idSalida) || null;
      const guardada = ajustes.asignaciones.find(a => a.salidaId === idSalida) || null;
      if (!conocida && !guardada) throw new Error('Esa salida de audio no está conectada.');
      if (id !== null && !buscarPerfil(id)) throw new Error('Ese perfil ya no está guardado en la app.');

      const nombre = conocida ? conocida.nombre : guardada.nombre;
      const resto = ajustes.asignaciones.filter(a => (conocida ? !esDeSalida(a, conocida) : a.salidaId !== idSalida));
      let nuevos = { ...ajustes, asignaciones: id ? [...resto, { salidaId: idSalida, nombre, perfilId: id }] : resto };
      const sonarYa = eqAutomatico() && Boolean(salidaActual) && salidaActual.id === idSalida && id !== ajustes.perfilActivo;
      if (sonarYa) nuevos = { ...nuevos, perfilActivo: id, encendido: true };
      await cambiar(nuevos, sonarYa);
    }),

    // Al activar el EQ automático, lo que suena queda asociado a la salida actual: no cambia nada de golpe
    asociarSalidaActual: () => enCola(async () => {
      await cambiar(recordarParaSalida(ajustes), false);
    }),

    // Al volver de la suspensión o al desbloquear: si Equalizer APO no tiene lo que tiene que sonar
    // (filtros de más o de menos, o MixxMatch fuera de su configuración), lo vuelve a escribir.
    // Devuelve true si escribió. Sin Equalizer APO no hace nada; un error queda en ultimoError.
    reaplicar: () => enCola(async () => {
      const info = await Promise.resolve().then(() => apo.estado()).catch(() => null);
      if (!info || !info.disponible) return false;
      const perfil = buscarPerfil(ajustes.perfilActivo);
      const conFiltros = Boolean(perfil) && ajustes.encendido;
      if (Boolean(info.activo) === conFiltros && (!perfil || info.incluido)) return false;
      try {
        await cambiar(ajustes, true);
      } catch {
        // El error queda en ultimoError y se muestra en la app
      }
      return true;
    }),

    // Llega la salida predeterminada y las conectadas ({ id, nombre, tipo, apo }). Si cambió la
    // salida y el EQ automático está activo, suena el perfil asociado a la nueva (o ninguno).
    cambioDeSalida: (actual, conectadas = []) => enCola(async () => {
      const lista = (Array.isArray(conectadas) ? conectadas : []).map(limpiarSalida).filter(Boolean);
      const nueva = limpiarSalida(actual);
      const cambioLista = JSON.stringify(lista) !== JSON.stringify(salidas);
      salidas = lista;

      // Misma salida (o no se sabe cuál): solo pueden haber cambiado sus datos o la lista
      if (!nueva || (salidaActual && nueva.id === salidaActual.id)) {
        const cambioDatos = Boolean(nueva) && JSON.stringify(nueva) !== JSON.stringify(salidaActual);
        if (cambioDatos) salidaActual = nueva;
        if (cambioLista || cambioDatos) await avisar();
        return;
      }

      salidaActual = nueva;
      const asignacion = asignacionDe(nueva);
      const destino = asignacion ? asignacion.perfilId : perfilSinAsignacion();
      // Una asignación guardada con el nombre pasa a usar el ID fijo (y el nombre actual) de la salida
      let nuevos = ajustes;
      if (asignacion && nueva.id !== nueva.nombre && (asignacion.salidaId !== nueva.id || asignacion.nombre !== nueva.nombre)) {
        nuevos = {
          ...ajustes,
          asignaciones: ajustes.asignaciones.map(a => (a === asignacion ? { ...a, salidaId: nueva.id, nombre: nueva.nombre } : a))
        };
      }

      if (eqAutomatico() && destino !== ajustes.perfilActivo) {
        try {
          await cambiar({ ...nuevos, perfilActivo: destino, encendido: true }, true);
        } catch {
          // El error queda en ultimoError y se muestra en la app
        }
        return;
      }
      if (nuevos !== ajustes) await cambiar(nuevos, false);
      else await avisar();
    })
  };
}

module.exports = { crearControlador, preampDe };
