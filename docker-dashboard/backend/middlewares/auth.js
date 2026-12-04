/**
 * Middleware d'authentification Bearer.
 * Compare le token reçu à API_TOKEN en temps constant (hash SHA-256).
 */
const crypto = require('crypto');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

module.exports = function auth(req, res, next) {
  const expected = process.env.API_TOKEN;
  if (!expected) {
    return res.status(500).json({ ok: false, error: 'API_TOKEN non configuré côté serveur' });
  }
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token || !safeEqual(token, expected)) {
    return res.status(401).json({ ok: false, error: 'Non autorisé' });
  }
  return next();
};
