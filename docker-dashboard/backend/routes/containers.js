/**
 * Routes containers : liste + stats, logs, start/stop/restart, down (rm).
 */
const express = require('express');
const { docker, listContainersDetailed, getLogs, invalidateDiskUsage } = require('../services/docker');
const { wrap, validateId } = require('./util');

const router = express.Router();

// GET /api/containers
router.get('/', wrap(async (req, res) => {
  const data = await listContainersDetailed();
  res.json({ ok: true, data });
}));

// GET /api/containers/:id/logs?tail=200
router.get('/:id/logs', validateId, wrap(async (req, res) => {
  const tail = Math.min(Math.max(parseInt(req.query.tail, 10) || 200, 1), 5000);
  const logs = await getLogs(req.params.id, tail);
  res.json({ ok: true, data: logs });
}));

/** Fabrique une route d'action simple (start/stop/restart). */
function action(name, fn) {
  router.post(`/:id/${name}`, validateId, wrap(async (req, res) => {
    const c = docker.getContainer(req.params.id);
    await fn(c);
    res.json({ ok: true, data: { id: req.params.id, action: name } });
  }));
}

action('start', (c) => c.start());
action('stop', (c) => c.stop({ t: 10 }));
action('restart', (c) => c.restart({ t: 10 }));

// DELETE /api/containers/:id?force=true  → "down"
router.delete('/:id', validateId, wrap(async (req, res) => {
  const force = req.query.force === 'true';
  await docker.getContainer(req.params.id).remove({ force, v: false });
  invalidateDiskUsage();
  res.json({ ok: true, data: { id: req.params.id, removed: true } });
}));

module.exports = router;
