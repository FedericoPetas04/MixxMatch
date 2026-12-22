// =========================================================================
// MIXXMATCH BACKEND - PUNTO DE ENTRADA DE LA API
// Arranca el servidor Express: carga el .env, aplica seguridad (helmet, CORS, límite de body),
// registra el log de pedidos, monta todas las rutas, expone /health y traduce los errores de
// PostgreSQL a respuestas HTTP claras en el manejador de errores global.
// =========================================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const app = express();
const PORT = process.env.PORT || 3000;
const { asegurarCuerpo } = require('./middlewares/bodyMiddleware');
const { requerirAutenticacion } = require('./middlewares/authMiddleware');
const { soloPropietario } = require('./middlewares/ownershipMiddleware');

if (!process.env.JWT_SECRET) {
	console.error('❌ Falta la variable JWT_SECRET en el archivo .env');
	process.exit(1);
}

// Importación de enrutadores
const usuariosRoutes = require('./routes/usuariosRoutes');
const dspProfilesRoutes = require('./routes/dspProfilesRoutes');
const headphonesRoutes = require('./routes/headphonesRoutes');
const customConfigsRoutes = require('./routes/customConfigsRoutes');
const setupsRoutes = require('./routes/setupsRoutes');
const sourcesRoutes = require('./routes/sourcesRoutes');
const targetCurvesRoutes = require ('./routes/targetCurvesRoutes');
const fuentesDatosRoutes = require('./routes/fuentesDatosRoutes');
const inventarioRoutes = require('./routes/inventarioRoutes');
const equiposPropiosRoutes = require('./routes/equiposPropiosRoutes');
const adminRoutes = require('./routes/adminRoutes');
const db = require('./db');
const { revisarAlArrancar } = require('./utils/email');

//Middlewares de seguridad, CORS y parseo de JSON
// La app de escritorio (Electron) carga el frontend desde app://mixxmatch y siempre está permitida
const ORIGEN_ESCRITORIO = 'app://mixxmatch';
const origenesPermitidos = [...new Set([
	...(process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map(o => o.trim()),
	ORIGEN_ESCRITORIO
])];
app.use(helmet());
app.use(cors({ origin: origenesPermitidos }));
app.use(express.json({ limit: '100kb' }));
app.use(asegurarCuerpo);

//Middleware de logs (sin query string para no registrar datos sensibles)
app.use((req,res,next) => {
	console.log(`[LOG] Petición recibida: ${req.method} en ${req.path}`);
	next();
});

//Colecciones principales
app.use('/usuarios', usuariosRoutes);
app.use('/headphones', headphonesRoutes);
app.use('/sources', sourcesRoutes);
app.use('/target-curves',targetCurvesRoutes);
app.use('/fuentes-datos', fuentesDatosRoutes);
app.use('/admin', adminRoutes);

//Sub-colecciones (solo el dueño del recurso o un admin pueden acceder)
app.use('/headphones/:headphoneId/dsp-profiles', dspProfilesRoutes);
app.use('/usuarios/:usuarioId/custom-configs', requerirAutenticacion, soloPropietario('usuarioId'), customConfigsRoutes);
app.use('/usuarios/:usuarioId/setups', requerirAutenticacion, soloPropietario('usuarioId'), setupsRoutes);
app.use('/usuarios/:usuarioId/inventario', requerirAutenticacion, soloPropietario('usuarioId'), inventarioRoutes);
app.use('/usuarios/:usuarioId/equipos', requerirAutenticacion, soloPropietario('usuarioId'), equiposPropiosRoutes);


//Ruta base
app.get('/', (req, res) => {
	res.status(200).send('API de MixxMatch activa.');
});

//Estado del servicio: responde 200 si la API y la base están disponibles (para monitoreo y para la app de escritorio)
app.get('/health', async (req, res) => {
	try {
		await db.query('SELECT 1');
		res.status(200).json({ estado: 'ok', base: 'ok', hora: new Date().toISOString() });
	} catch {
		res.status(503).json({ estado: 'degradado', base: 'sin conexión', hora: new Date().toISOString() });
	}
});

//Red para errores globales
const ERRORES_PG = {
	'22001': { status: 400, error: 'Algún texto supera el largo permitido.' },
	'22P02': { status: 400, error: 'Algún valor tiene un formato o una opción inválida.' },
	'23502': { status: 400, error: 'Falta un dato obligatorio.' },
	'23503': { status: 409, error: 'El recurso está en uso o hace referencia a algo que no existe.' },
	'23505': { status: 409, error: 'Ya existe un registro con esos datos.' },
	'23514': { status: 400, error: 'Algún valor está fuera del rango permitido.' }
};

app.use((err, req, res, next) => {
	if (err.type === 'entity.parse.failed') {
		return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
	}
	if (err.type === 'entity.too.large') {
		return res.status(413).json({ error: 'El cuerpo de la petición es demasiado grande.' });
	}
	// Errores de PostgreSQL que no manejó el controlador: son errores del cliente, no del servidor
	const errorPg = ERRORES_PG[err.code];
	if (errorPg) {
		return res.status(errorPg.status).json({ error: errorPg.error });
	}
	console.error('[ERROR]', err);
	res.status(500).json({ error: 'Error interno del servidor' });
});

//Iniciar servidor
app.listen(PORT, () => {
	console.log(`Servidor escuchando en el puerto ${PORT}`);
	// Avisa si el email de recuperación de contraseña no está listo (no frena el arranque)
	revisarAlArrancar();
});
