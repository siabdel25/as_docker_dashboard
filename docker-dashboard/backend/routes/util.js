/**
 * Helpers partagés par les routes.
 */

/** Enveloppe un handler async pour transmettre les erreurs à Express. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Un ID / nom docker valide (hex, nom de container, ou sha256:…). */
const ID_RE = /^(sha256:)?[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;

function validateId(req, res, next) {
  if (!ID_RE.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: 'Identifiant invalide' });
  }
  return next();
}

module.exports = { wrap, validateId };
