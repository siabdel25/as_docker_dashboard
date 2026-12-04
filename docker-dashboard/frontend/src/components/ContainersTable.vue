<script setup>
/**
 * Tableau des containers : tri, recherche, filtre d'état, pagination, actions.
 */
import { ref, computed, watch } from 'vue';
import { formatBytes, formatUptime, stateBadge, healthBadge } from '@/utils/format';

const props = defineProps({
  containers: { type: Array, required: true },
  busy: { type: Set, required: true },
  loading: { type: Boolean, default: false },
});
const emit = defineEmits(['action', 'logs']);

const search = ref('');
const stateFilter = ref('all');
const sortKey = ref('state');
const sortDir = ref(1);
const pageSize = ref(10);
const page = ref(1);

const columns = [
  { key: 'name', label: 'Nom' },
  { key: 'image', label: 'Image' },
  { key: 'shortId', label: 'ID' },
  { key: 'state', label: 'Statut' },
  { key: 'health', label: 'Health' },
  { key: 'uptimeSec', label: 'Uptime' },
  { key: 'cpuPct', label: 'CPU %' },
  { key: 'memUsage', label: 'RAM' },
  { key: 'disk', label: 'Disk I/O' },
  { key: 'originPath', label: 'Path origine' },
  { key: 'description', label: 'Description' },
  { key: 'ports', label: 'Ports', sortable: false },
];

// Les containers running remontent en premier quand on trie par statut
const STATE_ORDER = { running: 0, restarting: 1, paused: 2, created: 3, exited: 4, dead: 5 };

function sortValue(c, key) {
  if (key === 'disk') return c.blockRead + c.blockWrite;
  if (key === 'state') return STATE_ORDER[c.state] ?? 9;
  return c[key];
}

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return props.containers.filter((c) => {
    if (stateFilter.value === 'running' && c.state !== 'running') return false;
    if (stateFilter.value === 'stopped' && c.state === 'running') return false;
    if (!q) return true;
    return [c.name, c.image, c.shortId, c.status, c.originPath, c.description, c.composeProject]
      .some((v) => v && v.toLowerCase().includes(q));
  });
});

const sorted = computed(() => {
  const key = sortKey.value;
  const dir = sortDir.value;
  return [...filtered.value].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir || a.name.localeCompare(b.name);
    return String(va ?? '').localeCompare(String(vb ?? '')) * dir || a.name.localeCompare(b.name);
  });
});

const pageCount = computed(() => Math.max(Math.ceil(sorted.value.length / pageSize.value), 1));
const pageItems = computed(() => sorted.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pages = computed(() => {
  // Fenêtre de 5 pages autour de la page courante
  const start = Math.max(1, Math.min(page.value - 2, pageCount.value - 4));
  return Array.from({ length: Math.min(5, pageCount.value) }, (_, i) => start + i);
});

watch([search, stateFilter, pageSize], () => { page.value = 1; });
watch(pageCount, (n) => { if (page.value > n) page.value = n; });

function toggleSort(key) {
  if (sortKey.value === key) sortDir.value *= -1;
  else { sortKey.value = key; sortDir.value = ['cpuPct', 'memUsage', 'disk', 'uptimeSec'].includes(key) ? -1 : 1; }
}

function formatPorts(ports) {
  // Déduplique IPv4/IPv6 et n'affiche que les ports publiés si présents
  const seen = new Set();
  const out = [];
  for (const p of ports) {
    const s = p.publicPort ? `${p.publicPort}→${p.privatePort}/${p.type}` : `${p.privatePort}/${p.type}`;
    if (!seen.has(s)) { seen.add(s); out.push(s); }
  }
  return out;
}

function shortPath(p) {
  if (!p) return '';
  const parts = p.split('/').filter(Boolean);
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : p;
}
</script>

<template>
  <div class="dw-card">
    <div class="dw-card-header">
      <h2 class="dw-card-title">
        <i class="bi bi-boxes text-primary"></i> Containers
        <span class="badge badge-soft-secondary">{{ filtered.length }}</span>
      </h2>
      <div class="d-flex flex-wrap gap-2 toolbar">
        <div class="btn-group btn-group-sm" role="group" aria-label="Filtre d'état">
          <button
            v-for="f in [{ k: 'all', l: 'Tous' }, { k: 'running', l: 'Actifs' }, { k: 'stopped', l: 'Arrêtés' }]"
            :key="f.k" type="button" class="btn btn-ghost" :class="{ active: stateFilter === f.k }" @click="stateFilter = f.k"
          >{{ f.l }}</button>
        </div>
        <div class="input-group input-group-sm search">
          <span class="input-group-text"><i class="bi bi-search"></i></span>
          <input v-model="search" type="search" class="form-control" placeholder="Rechercher nom, image, path…" aria-label="Rechercher un container" />
        </div>
      </div>
    </div>

    <div class="dw-table-wrap">
      <table class="table dw-table table-hover align-middle">
        <thead>
          <tr>
            <th
              v-for="col in columns" :key="col.key"
              :class="{ sortable: col.sortable !== false }"
              :aria-sort="sortKey === col.key ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'"
              @click="col.sortable !== false && toggleSort(col.key)"
            >
              {{ col.label }}
              <i v-if="sortKey === col.key" class="bi" :class="sortDir === 1 ? 'bi-caret-up-fill' : 'bi-caret-down-fill'"></i>
            </th>
            <th class="text-end sticky-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          <template v-if="loading">
            <tr v-for="i in 6" :key="`sk${i}`">
              <td v-for="j in columns.length + 1" :key="j"><div class="skeleton" style="height: 0.9rem"></div></td>
            </tr>
          </template>
          <tr v-else-if="!pageItems.length">
            <td :colspan="columns.length + 1" class="text-center text-muted py-5">
              <i class="bi bi-inbox fs-2 d-block mb-2"></i>Aucun container ne correspond
            </td>
          </tr>
          <template v-else>
          <tr v-for="c in pageItems" :key="c.id">
            <td class="fw-semibold"><span class="truncate" :title="c.name">{{ c.name }}</span></td>
            <td><span class="truncate text-muted" :title="c.image" style="max-width: 180px">{{ c.image }}</span></td>
            <td class="font-mono text-muted">{{ c.shortId }}</td>
            <td>
              <span class="badge" :class="`badge-soft-${stateBadge(c)}`" :title="c.status">
                {{ c.state }}<template v-if="c.state === 'exited'"> ({{ c.exitCode }})</template>
              </span>
            </td>
            <td>
              <span v-if="c.health !== 'none'" class="badge" :class="`badge-soft-${healthBadge(c.health)}`">{{ c.health }}</span>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="tabular">{{ formatUptime(c.uptimeSec) }}</td>
            <td class="tabular" style="min-width: 90px">
              <template v-if="c.state === 'running'">
                {{ c.cpuPct.toFixed(1) }} %
                <div class="dw-bar mt-1"><span :style="{ width: `${Math.min(c.cpuPct, 100)}%` }"></span></div>
              </template>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="tabular">
              <template v-if="c.state === 'running'">
                {{ formatBytes(c.memUsage) }} <span class="text-muted">/ {{ formatBytes(c.memLimit, 0) }}</span>
                <div class="dw-bar mt-1"><span :style="{ width: `${Math.min(c.memPct, 100)}%`, background: 'var(--dw-success)' }"></span></div>
              </template>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="tabular small">
              <template v-if="c.state === 'running'">
                <i class="bi bi-arrow-down text-info"></i>{{ formatBytes(c.blockRead) }}
                <i class="bi bi-arrow-up text-warning ms-1"></i>{{ formatBytes(c.blockWrite) }}
              </template>
              <span v-else class="text-muted">—</span>
            </td>
            <td>
              <span v-if="c.originPath" class="truncate font-mono text-muted" :title="c.originPath" style="max-width: 200px">{{ shortPath(c.originPath) }}</span>
              <span v-else class="text-muted">—</span>
            </td>
            <td>
              <span v-if="c.description" class="truncate small" :title="c.description" style="max-width: 200px">{{ c.description }}</span>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="small">
              <template v-if="c.ports.length">
                <span v-for="p in formatPorts(c.ports).slice(0, 2)" :key="p" class="badge badge-soft-primary me-1 font-mono">{{ p }}</span>
                <span v-if="formatPorts(c.ports).length > 2" class="text-muted" :title="formatPorts(c.ports).join(', ')">+{{ formatPorts(c.ports).length - 2 }}</span>
              </template>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="text-end sticky-col">
              <div class="d-inline-flex gap-1">
                <span v-if="busy.has(c.id)" class="spinner-border spinner-border-sm text-primary my-auto mx-2" role="status" aria-label="Action en cours"></span>
                <template v-else>
                  <button v-if="c.state !== 'running'" class="btn btn-ghost btn-sm btn-icon text-success" title="Start (up)" @click="emit('action', c, 'start')"><i class="bi bi-play-fill"></i></button>
                  <button v-else class="btn btn-ghost btn-sm btn-icon text-warning" title="Stop" @click="emit('action', c, 'stop')"><i class="bi bi-stop-fill"></i></button>
                  <button class="btn btn-ghost btn-sm btn-icon" title="Restart" @click="emit('action', c, 'restart')"><i class="bi bi-arrow-clockwise"></i></button>
                  <button class="btn btn-ghost btn-sm btn-icon" title="Logs" @click="emit('logs', c)"><i class="bi bi-journal-text"></i></button>
                  <button class="btn btn-ghost btn-sm btn-icon text-danger" title="Down (supprimer)" @click="emit('action', c, 'down')"><i class="bi bi-trash3"></i></button>
                </template>
              </div>
            </td>
          </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-top">
      <div class="d-flex align-items-center gap-2 small text-muted">
        <span>Afficher</span>
        <select v-model.number="pageSize" class="form-select form-select-sm" style="width: auto" aria-label="Lignes par page">
          <option :value="10">10</option>
          <option :value="25">25</option>
          <option :value="50">50</option>
        </select>
        <span>
          {{ sorted.length ? (page - 1) * pageSize + 1 : 0 }}–{{ Math.min(page * pageSize, sorted.length) }} sur {{ sorted.length }}
        </span>
      </div>
      <nav aria-label="Pagination containers">
        <ul class="pagination pagination-sm m-0">
          <li class="page-item" :class="{ disabled: page === 1 }">
            <button class="page-link" aria-label="Précédent" @click="page--"><i class="bi bi-chevron-left"></i></button>
          </li>
          <li v-for="p in pages" :key="p" class="page-item" :class="{ active: p === page }">
            <button class="page-link" @click="page = p">{{ p }}</button>
          </li>
          <li class="page-item" :class="{ disabled: page === pageCount }">
            <button class="page-link" aria-label="Suivant" @click="page++"><i class="bi bi-chevron-right"></i></button>
          </li>
        </ul>
      </nav>
    </div>
  </div>
</template>

<style scoped>
.search { width: 260px; }
@media (max-width: 575.98px) {
  .toolbar, .search { width: 100%; }
}
.btn-group .btn.active { background: rgba(34, 211, 238, 0.14); color: var(--dw-primary); border-color: rgba(34, 211, 238, 0.4); }
.sticky-col { position: sticky; right: 0; background: var(--dw-card); }
thead .sticky-col { background: var(--dw-card-2); z-index: 3; }
tbody tr:hover .sticky-col { background: #152034; }
</style>
