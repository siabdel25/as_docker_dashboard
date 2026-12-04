/**
 * DockerWatch — serveur API Express.
 */
const path = require('path');
// .env local au backend, sinon celui à la racine du projet
require('dotenv').config({ path: [path.join(__dirname, '.env'), path.join(__dirname, '..', '.env')] });

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const auth = require('./middlewares/auth');

const PORT = Number(process.env.PORT) || 3000;
const ORIGINS = (process.env.FRONTEND_ORIGIN || 'http://localhost:8080')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // derrière nginx

app.use(cors({ origin: ORIGINS, methods: ['GET', 'POST', 'DELETE'], allowedHeaders: ['Authorization', 'Content-Type'] }));
app.use(express.json({ limit: '10kb' }));

// Polling 3 s ≈ 40 req/min par onglet : limite généreuse mais bornée
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

// Sonde de vie non authentifiée (healthcheck du conteneur)
app.get('/healthz', (req, res) => res.json({ ok: true, data: 'up' }));

app.use('/api', auth);
app.use('/api', require('./routes/system'));
app.use('/api/containers', require('./routes/containers'));
app.use('/api/images', require('./routes/images'));

app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'Route inconnue' }));

// Gestion d'erreurs centralisée : propage le code HTTP du démon Docker (404, 409…)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const dockerStatus = Number(err.statusCode) || 500;
  // 304 = container déjà dans l'état demandé (déjà démarré / arrêté)
  const status = dockerStatus === 304 ? 409 : dockerStatus;
  const message = dockerStatus === 304
    ? 'Aucun changement : le container est déjà dans cet état'
    : err.json?.message || err.reason || err.message || 'Erreur interne';
  if (status >= 500) console.error('[api]', req.method, req.originalUrl, message);
  res.status(status).json({ ok: false, error: message });
});

app.listen(PORT, () => {
  if (!process.env.API_TOKEN) {
    console.warn('[dockerwatch] ATTENTION : API_TOKEN non défini, toutes les requêtes /api seront refusées');
  }
  console.info(`[dockerwatch] API à l'écoute sur :${PORT} (CORS: ${ORIGINS.join(', ')})`);
});
