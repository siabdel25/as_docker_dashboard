/**
 * Service Docker : encapsule dockerode et fournit les helpers de calcul
 * (CPU%, MEM%, I/O) identiques à ceux de la CLI `docker stats`.
 */
const Docker = require('dockerode');

const docker = new Docker({
  socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
});

/** Cache des derniers échantillons CPU par container (pour stats one-shot). */
const prevCpu = new Map();

/** Formate un nombre d'octets en chaîne lisible (1024-based, comme docker). */
function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/**
 * CPU% calculé comme la CLI docker :
 * (Δ container cpu / Δ system cpu) * nb CPUs * 100.
 * Avec `one-shot`, precpu_stats est vide : on utilise alors l'échantillon
 * précédent mis en cache pour ce container (donc 0 au tout premier poll).
 */
function computeCpuPct(id, stats) {
  const cpu = stats.cpu_stats || {};
  const total = cpu.cpu_usage?.total_usage ?? 0;
  const system = cpu.system_cpu_usage ?? 0;
  const onlineCpus = cpu.online_cpus || cpu.cpu_usage?.percpu_usage?.length || 1;

  const pre = stats.precpu_stats;
  let preTotal = pre?.cpu_usage?.total_usage ?? 0;
  let preSystem = pre?.system_cpu_usage ?? 0;
  if (!preSystem) {
    const cached = prevCpu.get(id);
    preTotal = cached?.total ?? 0;
    preSystem = cached?.system ?? 0;
  }
  prevCpu.set(id, { total, system });

  const cpuDelta = total - preTotal;
  const sysDelta = system - preSystem;
  if (!preSystem || cpuDelta <= 0 || sysDelta <= 0) return 0;
  return +((cpuDelta / sysDelta) * onlineCpus * 100).toFixed(2);
}

/** Mémoire utilisée hors page cache (cgroup v2 `inactive_file` / v1 `cache`). */
function computeMem(stats) {
  const mem = stats.memory_stats || {};
  const usage = mem.usage ?? 0;
  const cache = mem.stats?.inactive_file ?? mem.stats?.total_inactive_file ?? mem.stats?.cache ?? 0;
  const used = Math.max(usage - cache, 0);
  const limit = mem.limit ?? 0;
  return { used, limit, pct: limit ? +((used / limit) * 100).toFixed(2) : 0 };
}

/** Cumule le trafic réseau de toutes les interfaces. */
function computeNet(stats) {
  let rx = 0;
  let tx = 0;
  for (const n of Object.values(stats.networks || {})) {
    rx += n.rx_bytes || 0;
    tx += n.tx_bytes || 0;
  }
  return { rx, tx };
}

/** Cumule lectures / écritures disque (blkio). */
function computeBlock(stats) {
  let read = 0;
  let write = 0;
  for (const e of stats.blkio_stats?.io_service_bytes_recursive || []) {
    const op = (e.op || '').toLowerCase();
    if (op === 'read') read += e.value;
    if (op === 'write') write += e.value;
  }
  return { read, write };
}

/** Stats instantanées d'un container running (null si échec). */
async function getStats(id) {
  try {
    const stats = await docker.getContainer(id).stats({ stream: false, 'one-shot': true });
    const mem = computeMem(stats);
    const net = computeNet(stats);
    const blk = computeBlock(stats);
    return {
      cpuPct: computeCpuPct(id, stats),
      memUsage: mem.used,
      memLimit: mem.limit,
      memPct: mem.pct,
      netIO: { rx: net.rx, tx: net.tx, human: `${formatBytes(net.rx)} / ${formatBytes(net.tx)}` },
      blockRead: blk.read,
      blockWrite: blk.write,
    };
  } catch {
    return null;
  }
}

/** Liste complète des containers enrichie (inspect + stats). */
async function listContainersDetailed() {
  const list = await docker.listContainers({ all: true });
  const liveIds = new Set(list.map((c) => c.Id));
  // Purge du cache CPU pour les containers disparus
  for (const id of prevCpu.keys()) if (!liveIds.has(id)) prevCpu.delete(id);

  return Promise.all(
    list.map(async (c) => {
      const [info, stats] = await Promise.all([
        docker.getContainer(c.Id).inspect().catch(() => null),
        c.State === 'running' ? getStats(c.Id) : Promise.resolve(null),
      ]);
      const labels = c.Labels || {};
      const state = info?.State || {};
      const startedAt = state.StartedAt && !state.StartedAt.startsWith('0001') ? state.StartedAt : null;
      const uptimeSec = c.State === 'running' && startedAt
        ? Math.max(Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000), 0)
        : 0;

      return {
        id: c.Id,
        shortId: c.Id.slice(0, 12),
        name: (c.Names?.[0] || '').replace(/^\//, ''),
        image: c.Image,
        imageId: c.ImageID,
        command: c.Command,
        created: c.Created,
        state: c.State, // running | exited | paused | restarting | created | dead
        status: c.Status, // ex. "Up 2 hours (healthy)"
        // healthy | unhealthy | starting | none — un container arrêté garde son dernier
        // statut de healthcheck : on ne le considère que s'il tourne encore.
        health: c.State === 'running' || c.State === 'restarting' ? state.Health?.Status || 'none' : 'none',
        restartCount: info?.RestartCount ?? 0,
        exitCode: state.ExitCode ?? null,
        error: state.Error || '',
        startedAt,
        uptimeSec,
        cpuPct: stats?.cpuPct ?? 0,
        memUsage: stats?.memUsage ?? 0,
        memLimit: stats?.memLimit ?? 0,
        memPct: stats?.memPct ?? 0,
        netIO: stats?.netIO ?? { rx: 0, tx: 0, human: '—' },
        blockRead: stats?.blockRead ?? 0,
        blockWrite: stats?.blockWrite ?? 0,
        ports: (c.Ports || []).map((p) => ({
          ip: p.IP,
          privatePort: p.PrivatePort,
          publicPort: p.PublicPort,
          type: p.Type,
        })),
        labels,
        // Chemin d'origine : label explicite, sinon dossier du projet compose
        originPath: labels['origin.path'] || labels['com.docker.compose.project.working_dir'] || '',
        description:
          labels.description ||
          labels['org.opencontainers.image.description'] ||
          labels['org.opencontainers.image.title'] ||
          '',
        composeProject: labels['com.docker.compose.project'] || '',
      };
    }),
  );
}

/** Démultiplexe un flux de logs docker (header 8 octets par trame) en texte. */
function demuxLogs(buffer) {
  if (!Buffer.isBuffer(buffer)) return String(buffer || '');
  // Container avec TTY : logs non multiplexés
  if (buffer.length < 8 || ![0, 1, 2].includes(buffer[0])) return buffer.toString('utf8');
  const chunks = [];
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const size = buffer.readUInt32BE(offset + 4);
    chunks.push(buffer.subarray(offset + 8, offset + 8 + size));
    offset += 8 + size;
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function getLogs(id, tail = 200) {
  const buf = await docker.getContainer(id).logs({ stdout: true, stderr: true, tail, timestamps: true });
  return demuxLogs(buf);
}

/** Cache de `docker system df` (appel coûteux, 30 s). */
let dfCache = { at: 0, data: null };
async function getDiskUsage(maxAgeMs = 30_000) {
  if (dfCache.data && Date.now() - dfCache.at < maxAgeMs) return dfCache.data;
  const df = await docker.df();
  const sum = (arr, key) => (arr || []).reduce((s, x) => s + Math.max(x[key] || 0, 0), 0);
  const imagesSize = sum(df.Images, 'Size');
  const containersSize = sum(df.Containers, 'SizeRw');
  const volumesSize = (df.Volumes || []).reduce((s, v) => s + Math.max(v.UsageData?.Size || 0, 0), 0);
  const buildCacheSize = sum(df.BuildCache, 'Size');
  // Estimation récupérable : images sans container + cache build inutilisé
  const reclaimableImages = (df.Images || []).filter((i) => i.Containers === 0).reduce((s, i) => s + i.Size, 0);
  const reclaimableBuild = (df.BuildCache || []).filter((b) => !b.InUse).reduce((s, b) => s + b.Size, 0);
  const total = imagesSize + containersSize + volumesSize + buildCacheSize;
  const reclaimable = reclaimableImages + reclaimableBuild;
  const data = {
    imagesSize,
    containersSize,
    volumesSize,
    buildCacheSize,
    total,
    totalHuman: formatBytes(total),
    reclaimable,
    reclaimableHuman: formatBytes(reclaimable),
  };
  dfCache = { at: Date.now(), data };
  return data;
}

function invalidateDiskUsage() {
  dfCache = { at: 0, data: null };
}

/** POST /build/prune — non exposé directement par dockerode. */
function pruneBuilder() {
  return new Promise((resolve, reject) => {
    docker.modem.dial(
      { path: '/build/prune?', method: 'POST', options: {}, statusCodes: { 200: true, 500: 'server error' } },
      (err, data) => (err ? reject(err) : resolve(data)),
    );
  });
}

module.exports = {
  docker,
  formatBytes,
  listContainersDetailed,
  getLogs,
  getDiskUsage,
  invalidateDiskUsage,
  pruneBuilder,
};
