/**
 * Routes système : santé du démon, ressources de l'hôte, prune volumes/build.
 */
const express = require('express');
const os = require('os');
const { execFile } = require('child_process');
const { docker, formatBytes, getDiskUsage, invalidateDiskUsage, pruneBuilder } = require('../services/docker');
const { wrap } = require('./util');

const router = express.Router();

/** Échantillon CPU précédent pour calculer un % sur l'intervalle de polling. */
let lastCpu = null;
function hostCpuPct() {
  const totals = os.cpus().reduce(
    (acc, c) => {
      const t = Object.values(c.times).reduce((s, v) => s + v, 0);
      return { idle: acc.idle + c.times.idle, total: acc.total + t };
    },
    { idle: 0, total: 0 },
  );
  const prev = lastCpu;
  lastCpu = totals;
  if (!prev) return 0;
  const dTotal = totals.total - prev.total;
  const dIdle = totals.idle - prev.idle;
  return dTotal > 0 ? +(((dTotal - dIdle) / dTotal) * 100).toFixed(1) : 0;
}

/** Équivalent `df -h` (sortie POSIX en Ko) parsé en JSON. */
function diskFree() {
  return new Promise((resolve) => {
    execFile('df', ['-kP'], { timeout: 3000 }, (err, stdout) => {
      if (err) return resolve([]);
      const rows = stdout.trim().split('\n').slice(1).map((line) => {
        const p = line.trim().split(/\s+/);
        const size = Number(p[1]) * 1024;
        const used = Number(p[2]) * 1024;
        const avail = Number(p[3]) * 1024;
        return {
          filesystem: p[0],
          size,
          used,
          avail,
          usePct: parseInt(p[4], 10) || 0,
          mount: p.slice(5).join(' '),
          sizeHuman: formatBytes(size),
          usedHuman: formatBytes(used),
          availHuman: formatBytes(avail),
        };
      });
      // On ignore les pseudo-fs (tmpfs, shm, udev…), les bind-mounts de fichiers
      // injectés par Docker (/etc/hosts…) et on déduplique par périphérique.
      const seen = new Set();
      return resolve(rows.filter((r) => {
        if (r.size <= 0 || /^(tmpfs|devtmpfs|shm|none|udev|efivarfs)$/.test(r.filesystem)) return false;
        if (/^\/etc\/(hostname|hosts|resolv\.conf)$/.test(r.mount)) return false;
        if (seen.has(r.filesystem)) return false;
        seen.add(r.filesystem);
        return true;
      }));
    });
  });
}

// GET /api/health
router.get('/health', wrap(async (req, res) => {
  const [info, version] = await Promise.all([docker.info(), docker.version()]);
  res.json({
    ok: true,
    data: {
      daemon: {
        name: info.Name,
        os: info.OperatingSystem,
        kernel: info.KernelVersion,
        cpus: info.NCPU,
        memTotal: info.MemTotal,
        containers: info.Containers,
        running: info.ContainersRunning,
        paused: info.ContainersPaused,
        stopped: info.ContainersStopped,
        images: info.Images,
        storageDriver: info.Driver,
        dockerRootDir: info.DockerRootDir,
      },
      version: { docker: version.Version, api: version.ApiVersion, go: version.GoVersion },
    },
  });
}));

// GET /api/system
router.get('/system', wrap(async (req, res) => {
  const total = os.totalmem();
  const free = os.freemem();
  const [disks, dockerDisk, info] = await Promise.all([
    diskFree(),
    getDiskUsage().catch(() => null),
    docker.info().catch(() => null),
  ]);
  res.json({
    ok: true,
    data: {
      // Dans un conteneur, os.hostname() renvoie l'ID du conteneur : on préfère le nom du démon
      hostname: info?.Name || os.hostname(),
      platform: `${os.type()} ${os.release()}`,
      uptimeSec: Math.floor(os.uptime()),
      loadAvg: os.loadavg(),
      cpu: { cores: os.cpus().length, model: os.cpus()[0]?.model || '', pct: hostCpuPct() },
      mem: {
        total,
        used: total - free,
        free,
        pct: +(((total - free) / total) * 100).toFixed(1),
        totalHuman: formatBytes(total),
        usedHuman: formatBytes(total - free),
      },
      disks,
      docker: dockerDisk,
    },
  });
}));

// POST /api/volumes/prune — body { all: bool } (all = aussi les volumes nommés, API >= 1.42)
router.post('/volumes/prune', wrap(async (req, res) => {
  const opts = req.body?.all ? { filters: { all: ['true'] } } : {};
  const r = await docker.pruneVolumes(opts);
  invalidateDiskUsage();
  const reclaimed = r.SpaceReclaimed || 0;
  res.json({
    ok: true,
    data: { deleted: r.VolumesDeleted || [], spaceReclaimed: reclaimed, spaceReclaimedHuman: formatBytes(reclaimed) },
  });
}));

// POST /api/builders/prune
router.post('/builders/prune', wrap(async (req, res) => {
  const r = (await pruneBuilder()) || {};
  invalidateDiskUsage();
  const reclaimed = r.SpaceReclaimed || 0;
  res.json({
    ok: true,
    data: { deleted: r.CachesDeleted || [], spaceReclaimed: reclaimed, spaceReclaimedHuman: formatBytes(reclaimed) },
  });
}));

module.exports = router;
