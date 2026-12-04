/** Helpers de formatage partagés par les composants. */

export function formatBytes(bytes, digits = 1) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function formatUptime(sec) {
  if (!sec) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}j ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${sec}s`;
}

export function formatDate(unixSec) {
  if (!unixSec) return '—';
  return new Date(unixSec * 1000).toLocaleDateString('fr-FR', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function formatTime(d) {
  return d ? d.toLocaleTimeString('fr-FR') : '—';
}

/** Variante de badge selon l'état du container. */
export function stateBadge(c) {
  if (c.health === 'unhealthy') return 'danger';
  switch (c.state) {
    case 'running': return 'success';
    case 'restarting': return 'warning';
    case 'paused': return 'info';
    case 'dead': return 'danger';
    case 'exited': return c.exitCode ? 'danger' : 'secondary';
    default: return 'secondary';
  }
}

export function healthBadge(h) {
  return { healthy: 'success', unhealthy: 'danger', starting: 'warning' }[h] || 'secondary';
}
