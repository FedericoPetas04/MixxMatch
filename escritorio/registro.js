// =========================================================================
// MIXXMATCH ESCRITORIO - REGISTRO LOCAL DE ERRORES
// Anota los errores y avisos de la app en la carpeta "registros" de sus datos (en Windows,
// %APPDATA%\MixxMatch\registros\mixxmatch.log), una línea JSON por entrada. Nada sale de la PC.
//  - El archivo rota al llegar al tamaño máximo (mixxmatch.log, .1.log, .2.log).
//  - Antes de escribir se sacan los datos personales: la carpeta del usuario, emails y tokens.
//  - Los textos se acortan y hay un tope de entradas por minuto, para que un error repetido no
//    llene el disco. Anotar nunca lanza: si no se puede escribir, la entrada se pierde.
// =========================================================================

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NOMBRE = 'mixxmatch';
const LARGO_ORIGEN = 40;
const LARGO_MENSAJE = 500;
const LARGO_DETALLE = 4000;

// Escapa un texto para usarlo dentro de una expresión regular
const escapar = texto => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Saca del texto la carpeta del usuario, los emails y los tokens de sesión
function ocultarDatos(texto, carpetaUsuario) {
  let limpio = texto;
  if (carpetaUsuario && carpetaUsuario.length > 3) {
    // La misma carpeta puede aparecer con / o con \ (rutas de Windows y direcciones file://)
    const variantes = new Set([carpetaUsuario, carpetaUsuario.replace(/\\/g, '/'), carpetaUsuario.replace(/\//g, '\\')]);
    for (const variante of variantes) limpio = limpio.replace(new RegExp(escapar(variante), 'gi'), '~');
  }
  return limpio
    .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/:*?"<>|\r\n]+/g, '$1[usuario]')
    .replace(/(\/(?:home|Users)\/)[^/\s:]+/g, '$1[usuario]')
    .replace(/eyJ[\w-]{5,}\.[\w-]+\.[\w-]+/g, '[token]')
    .replace(/(Bearer\s+)[\w.~+/=-]+/gi, '$1[token]')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]');
}

/**
 * Crea el registro.
 *  carpeta:         dónde se guardan los archivos
 *  maximoBytes:     tamaño al que rota el archivo
 *  archivos:        cuántos archivos se conservan (el actual más los anteriores)
 *  maximoPorMinuto: entradas por minuto; las que sobran se descartan y se anota cuántas fueron
 *  ahora:           () => fecha actual (para los tests)
 *  carpetaUsuario:  carpeta personal que se oculta en los textos
 */
function crearRegistro({ carpeta, maximoBytes = 1024 * 1024, archivos = 3, maximoPorMinuto = 120, ahora = () => new Date(), carpetaUsuario = os.homedir() }) {
  const actual = path.join(carpeta, `${NOMBRE}.log`);
  const anterior = numero => path.join(carpeta, `${NOMBRE}.${numero}.log`);
  let tamano = null;
  let minuto = 0;
  let enEsteMinuto = 0;
  let omitidas = 0;

  // Texto limpio y acortado ('' si no es texto)
  function limpiar(valor, largo) {
    if (typeof valor !== 'string') return '';
    return ocultarDatos(valor, carpetaUsuario).slice(0, largo);
  }

  // Corre los archivos un lugar: el más viejo se borra y el actual pasa a ser el .1
  function rotar() {
    fs.rmSync(anterior(archivos - 1), { force: true });
    for (let n = archivos - 2; n >= 1; n--) {
      if (fs.existsSync(anterior(n))) fs.renameSync(anterior(n), anterior(n + 1));
    }
    if (archivos > 1) fs.renameSync(actual, anterior(1));
    else fs.rmSync(actual, { force: true });
    tamano = 0;
  }

  // Agrega una línea al archivo, rotando antes si no entra
  function escribir(entrada) {
    const linea = `${JSON.stringify(entrada)}\n`;
    const bytes = Buffer.byteLength(linea);
    if (tamano === null) {
      fs.mkdirSync(carpeta, { recursive: true });
      tamano = fs.existsSync(actual) ? fs.statSync(actual).size : 0;
    }
    if (tamano > 0 && tamano + bytes > maximoBytes) rotar();
    fs.appendFileSync(actual, linea, 'utf8');
    tamano += bytes;
  }

  // Anota una entrada; devuelve false si se descartó o no se pudo escribir
  function anotar(nivel, origen, mensaje, detalle) {
    try {
      const fecha = ahora();
      const esteMinuto = Math.floor(fecha.getTime() / 60000);
      if (esteMinuto !== minuto) {
        if (omitidas > 0) {
          escribir({ t: fecha.toISOString(), nivel: 'aviso', origen: 'registro', mensaje: `Se omitieron ${omitidas} entradas repetidas en un minuto.` });
        }
        minuto = esteMinuto;
        enEsteMinuto = 0;
        omitidas = 0;
      }
      if (enEsteMinuto >= maximoPorMinuto) {
        omitidas += 1;
        return false;
      }
      enEsteMinuto += 1;

      const entrada = {
        t: fecha.toISOString(),
        nivel,
        origen: limpiar(String(origen), LARGO_ORIGEN) || 'app',
        mensaje: limpiar(typeof mensaje === 'string' ? mensaje : String(mensaje), LARGO_MENSAJE)
      };
      const textoDetalle = limpiar(detalle, LARGO_DETALLE);
      if (textoDetalle) entrada.detalle = textoDetalle;
      escribir(entrada);
      return true;
    } catch {
      return false;
    }
  }

  return {
    carpeta,
    info: (origen, mensaje, detalle) => anotar('info', origen, mensaje, detalle),
    aviso: (origen, mensaje, detalle) => anotar('aviso', origen, mensaje, detalle),
    error: (origen, mensaje, detalle) => anotar('error', origen, mensaje, detalle),

    // Las últimas entradas (de la más vieja a la más nueva), leyendo también los archivos anteriores
    ultimas(cantidad = 50) {
      const entradas = [];
      for (const archivo of [actual, ...Array.from({ length: Math.max(archivos - 1, 0) }, (_, i) => anterior(i + 1))]) {
        if (entradas.length >= cantidad) break;
        let lineas;
        try {
          lineas = fs.readFileSync(archivo, 'utf8').split('\n').filter(Boolean);
        } catch {
          continue;
        }
        for (let i = lineas.length - 1; i >= 0 && entradas.length < cantidad; i--) {
          try {
            entradas.push(JSON.parse(lineas[i]));
          } catch {
            // Una línea a medio escribir se saltea
          }
        }
      }
      return entradas.reverse();
    }
  };
}

module.exports = { crearRegistro, ocultarDatos };
