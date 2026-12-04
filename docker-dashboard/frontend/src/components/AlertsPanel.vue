<script setup>
/**
 * Panneau d'alertes : containers en panne (exit != 0, unhealthy, restarting, dead).
 */
defineProps({
  items: { type: Array, required: true },
  busy: { type: Set, required: true },
  loading: { type: Boolean, default: false },
});
const emit = defineEmits(['logs', 'restart']);

function reason(c) {
  if (c.health === 'unhealthy') return 'Healthcheck en échec (unhealthy)';
  if (c.state === 'restarting') return `Boucle de redémarrage (${c.restartCount} restarts)`;
  if (c.state === 'dead') return 'Container mort (dead)';
  return `Arrêté avec le code ${c.exitCode}`;
}
</script>

<template>
  <div class="dw-card h-100">
    <div class="dw-card-header">
      <h2 class="dw-card-title">
        <i class="bi bi-exclamation-octagon text-danger"></i> Alertes pannes
        <span class="badge badge-soft-danger" v-if="items.length">{{ items.length }}</span>
      </h2>
    </div>
    <div class="alerts-body">
      <div v-if="loading" class="p-3">
        <div v-for="i in 3" :key="i" class="skeleton mb-2" style="height: 3rem"></div>
      </div>
      <div v-else-if="!items.length" class="text-center text-muted py-5 px-3">
        <i class="bi bi-shield-check fs-1 text-success d-block mb-2"></i>
        Aucune panne détectée
      </div>
      <ul v-else class="list-unstyled m-0">
        <li v-for="c in items" :key="c.id" class="alert-row">
          <div class="d-flex align-items-start gap-2 min-w-0">
            <span class="dot mt-2"></span>
            <div class="min-w-0">
              <div class="fw-semibold text-truncate" :title="c.name">{{ c.name }}</div>
              <div class="small text-danger-emphasis">{{ reason(c) }}</div>
              <div class="small text-muted text-truncate" :title="c.status">{{ c.image }} · {{ c.status }}</div>
            </div>
          </div>
          <div class="d-flex gap-1 flex-shrink-0">
            <button class="btn btn-ghost btn-sm" @click="emit('logs', c)">
              <i class="bi bi-journal-text"></i><span class="d-none d-sm-inline ms-1">Logs</span>
            </button>
            <button class="btn btn-outline-primary btn-sm" :disabled="busy.has(c.id)" @click="emit('restart', c)">
              <span v-if="busy.has(c.id)" class="spinner-border spinner-border-sm"></span>
              <i v-else class="bi bi-arrow-clockwise"></i>
              <span class="d-none d-sm-inline ms-1">Redémarrer</span>
            </button>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.alerts-body { max-height: 320px; overflow: auto; }
.alert-row {
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  padding: 0.75rem 1.1rem; border-bottom: 1px solid var(--dw-border); transition: background 150ms ease;
}
.alert-row:last-child { border-bottom: 0; }
.alert-row:hover { background: rgba(239, 68, 68, 0.04); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--dw-danger); box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.18); flex-shrink: 0; }
.min-w-0 { min-width: 0; }
.text-danger-emphasis { color: #fca5a5 !important; }
</style>
