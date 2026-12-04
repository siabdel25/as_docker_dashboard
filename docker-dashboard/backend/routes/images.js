/**
 * Routes images : liste, suppression, prune.
 */
const express = require('express');
const { docker, formatBytes, invalidateDiskUsage } = require('../services/docker');
const { wrap, validateId } = require('./util');

const router = express.Router();

// GET /api/images
router.get('/', wrap(async (req, res) => {
  const [images, containers] = await Promise.all([
    docker.listImages({ all: false }),
    docker.listContainers({ all: true }),
  ]);
  // Nombre de containers (même arrêtés) utilisant chaque image
  const usage = new Map();
  for (const c of containers) usage.set(c.ImageID, (usage.get(c.ImageID) || 0) + 1);

  const data = images
    .map((img) => {
      const tags = (img.RepoTags || []).filter((t) => t !== '<none>:<none>');
      const dangling = tags.length === 0;
      return {
        id: img.Id,
        shortId: img.Id.replace('sha256:', '').slice(0, 12),
        tags: dangling ? ['<none>:<none>'] : tags,
        repoTag: dangling ? '<none>:<none>' : tags[0],
        size: img.Size,
        sizeHuman: formatBytes(img.Size),
        created: img.Created,
        dangling,
        containers: usage.get(img.Id) || 0,
        inUse: (usage.get(img.Id) || 0) > 0,
      };
    })
    .sort((a, b) => b.size - a.size);

  res.json({ ok: true, data });
}));

// POST /api/images/prune — body { all: bool }
router.post('/prune', wrap(async (req, res) => {
  // all=true ⇔ `docker image prune -a` : toutes les images non utilisées
  const opts = req.body?.all ? { filters: { dangling: ['false'] } } : { filters: { dangling: ['true'] } };
  const r = await docker.pruneImages(opts);
  invalidateDiskUsage();
  const reclaimed = r.SpaceReclaimed || 0;
  res.json({
    ok: true,
    data: { deleted: r.ImagesDeleted || [], spaceReclaimed: reclaimed, spaceReclaimedHuman: formatBytes(reclaimed) },
  });
}));

// DELETE /api/images/:id  (409 si utilisée par un container)
router.delete('/:id', validateId, wrap(async (req, res) => {
  await docker.getImage(req.params.id).remove({ force: false });
  invalidateDiskUsage();
  res.json({ ok: true, data: { id: req.params.id, removed: true } });
}));

module.exports = router;
