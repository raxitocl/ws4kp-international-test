const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const express = require('express');

const app = express();
const port = process.env.WS4KP_PORT ?? 8080;
const pwsPassword = process.env.PWS_PASSWORD;

// In-memory store for the latest pushed data (keeps things simple for local runs)
let latestWeather = null;

// SSE clients set
const sseClients = new Set();

// version
const { version } = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));

// template engine
app.set('view engine', 'ejs');

const index = (req, res) => {
	res.render(path.join(__dirname, 'views/index'), {
		production: false,
		version,
	});
};

const isPasswordValid = (provided) => {
	if (!pwsPassword) return true;
	if (typeof provided !== 'string') return false;
	const a = Buffer.from(provided);
	const b = Buffer.from(pwsPassword);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
};

async function startServer() {
	const [validatorModule, mapperModule] = await Promise.all([
		import('./server/scripts/modules/utils/requestValidator.mjs'),
		import('./server/scripts/modules/utils/weatherUndergroundPwsMapper.mjs'),
	]);

	const RequestValidator = validatorModule.default || validatorModule;
	const WeatherUndergroundPwsMapper = mapperModule.default || mapperModule;

	app.get('/v1/pws', (req, res) => {
		const payload = req.query;

		if (!RequestValidator.isValidWuPwsRequest(payload)) {
			const gotKeys = Object.keys(payload || {}).join(', ');
			const requiredKeys = RequestValidator.validPwsRequestKeys.join(', ');

			res.status(400)
				.setHeader('Content-Type', 'application/json')
				.json({
					status: 'error',
					message: 'Invalid weather data query params. It must be url encoded with requiredKeys.',
					gotKeys,
					requiredKeys,
				});
			return;
		}

		if (!isPasswordValid(payload.PASSWORD)) {
			res.status(401)
				.setHeader('Content-Type', 'application/json')
				.json({ status: 'error', message: 'Unauthorized' });
			return;
		}

		// store latest data so newly loaded pages can bootstrap it
		latestWeather = WeatherUndergroundPwsMapper.mapsPWSRequestToWeatherBody(payload);

		// broadcast to connected SSE clients and prune broken connections
		const dataString = JSON.stringify({ type: 'weather-update', payload: latestWeather });
		sseClients.forEach((clientRes) => {
			try {
				clientRes.write(`data: ${dataString}\n\n`);
			} catch (e) {
				sseClients.delete(clientRes);
				try {
					clientRes.end();
				} catch (_) {
					// already closed
				}
			}
		});

		res.setHeader('Content-Type', 'text/plain');
		res.send('success');
	});

	// Server-Sent Events endpoint for pushing updates to the webapp
	app.get('/events', (req, res) => {
		res.writeHead(200, {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			Connection: 'keep-alive',
		});

		res.write(': connected\n\n');

		if (latestWeather !== null) {
			const initString = JSON.stringify({ type: 'weather-update', payload: latestWeather });
			res.write(`data: ${initString}\n\n`);
		}

		sseClients.add(res);

		req.on('close', () => {
			sseClients.delete(res);
		});
	});

	// static files & index
	if (process.env?.DIST === '1') {
		app.use('/', express.static(path.join(__dirname, './docs')));
	} else {
		app.get('/index.html', index);
		app.get('/', index);
		app.use(express.static(path.join(__dirname, './server')));
	}

	const server = app.listen(port, () => {
		console.log(`Server listening on port ${port}`);
	});

	const gracefulShutdown = () => {
		sseClients.forEach((clientRes) => {
			try {
				clientRes.end();
			} catch (_) {
				// ignore already-closed response
			}
		});
		sseClients.clear();

		server.close(() => {
			console.log('Server closed');
			process.exit(0);
		});
	};

	process.on('SIGINT', gracefulShutdown);
	process.on('SIGTERM', gracefulShutdown);
}

startServer().catch((err) => {
	console.error('Failed to start server:', err);
	process.exit(1);
});
