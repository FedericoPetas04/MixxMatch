// =========================================================================
// MIXXMATCH BACKEND - DESCARGA DE DATASETS ABIERTOS
// Uso: npm run datos:descargar   (desde backend/)
//
// Baja a database/datos_fuente/ (carpeta ignorada por git):
//   * The Phone Path (temirowski/headphone-amp-database): specs de auriculares y fuentes, CC BY 4.0
//   * OPRA (opra-project/OPRA): productos y perfiles de EQ paramétrico, CC BY-SA 4.0
//   * AutoEq (jaakkopasanen/AutoEq): mediciones FR de algunos reviewers y curvas objetivo (clon parcial con git)
// y deja un manifest.json con el commit de cada fuente para poder citar la versión importada.
// =========================================================================

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { DIR_DATOS, REVIEWERS_AUTOEQ } = require('./config');

const AGENTE = { 'User-Agent': 'MixxMatch-importador' };

// Baja una URL a un archivo de la carpeta de datos
async function descargar(url, destino) {
    const res = await fetch(url, { headers: AGENTE });
    if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, Buffer.from(await res.arrayBuffer()));
    console.log(`  ✔ ${path.relative(DIR_DATOS, destino)}`);
}

// Último commit de un repositorio de GitHub (para registrar qué versión se bajó)
async function ultimoCommit(repo, rama) {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits/${rama}`, { headers: AGENTE });
    if (!res.ok) return null;
    const data = await res.json();
    return { sha: data.sha, fecha: data.commit?.committer?.date };
}

// Ejecuta git y devuelve su salida
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

// Baja cada dataset y escribe el manifiesto con fechas y commits
async function main() {
    fs.mkdirSync(DIR_DATOS, { recursive: true });
    const manifest = { descargado: new Date().toISOString(), fuentes: {} };

    console.log('📥 The Phone Path');
    const tpp = 'https://raw.githubusercontent.com/temirowski/headphone-amp-database/main';
    for (const archivo of ['data/headphones.csv', 'data/sources.csv', 'data/brands.csv', 'LICENSE']) {
        await descargar(`${tpp}/${archivo}`, path.join(DIR_DATOS, 'thephonepath', path.basename(archivo)));
    }
    manifest.fuentes.thephonepath = await ultimoCommit('temirowski/headphone-amp-database', 'main');

    console.log('📥 OPRA');
    // Para uso personal / no comercial OPRA pide usar su espejo; para uso comercial, cachear dist/ propio
    try {
        await descargar('https://opra.roonlabs.net/database_v1.jsonl', path.join(DIR_DATOS, 'opra', 'database_v1.jsonl'));
    } catch {
        await descargar('https://raw.githubusercontent.com/opra-project/OPRA/main/dist/database_v1.jsonl', path.join(DIR_DATOS, 'opra', 'database_v1.jsonl'));
    }
    manifest.fuentes.opra = await ultimoCommit('opra-project/OPRA', 'main');

    console.log('📥 AutoEq (clon parcial: curvas objetivo y mediciones de los reviewers elegidos)');
    const dirAutoEq = path.join(DIR_DATOS, 'autoeq');
    const rutas = ['/targets/*', ...REVIEWERS_AUTOEQ.map(r => `/measurements/${r.carpeta}/`)];
    if (!fs.existsSync(path.join(dirAutoEq, '.git'))) {
        git(['clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', 'https://github.com/jaakkopasanen/AutoEq.git', dirAutoEq]);
    } else {
        git(['fetch', '-q', '--depth', '1', 'origin', 'master'], dirAutoEq);
        git(['reset', '-q', '--hard', 'origin/master'], dirAutoEq);
    }
    git(['sparse-checkout', 'set', '--no-cone', ...rutas], dirAutoEq);
    manifest.fuentes.autoeq = { sha: git(['rev-parse', 'HEAD'], dirAutoEq), fecha: git(['log', '-1', '--format=%cI'], dirAutoEq) };
    console.log(`  ✔ autoeq @ ${manifest.fuentes.autoeq.sha.slice(0, 7)}`);

    fs.writeFileSync(path.join(DIR_DATOS, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log('\n✅ Descarga completa. Siguiente paso: npm run datos:importar');
}

main().catch(err => {
    console.error('❌ Error en la descarga:', err.message);
    process.exit(1);
});
