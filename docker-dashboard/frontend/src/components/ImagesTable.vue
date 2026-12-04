<script setup>
/**
 * Tableau des images + barre d'actions prune.
 */
import { ref, computed } from 'vue';
import { formatBytes, formatDate } from '@/utils/format';

const props = defineProps({
  images: { type: Array, required: true },
  loading: { type: Boolean, default: false },
  pruning: { type: String, default: '' }, // type de prune en cours
  lastReclaimed: { type: String, default: '' }, // message "X MB libérés"
  removing: { type: String, default: '' }, // id d'image en suppression
});
const emit = defineEmits(['remove', 'prune']);

const search = ref('');
const onlyDangling = ref(false);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return props.images.filter((i) => {
    if (onlyDangling.value && !i.dangling) return false;
    return !q || i.tags.some((t) => t.toLowerCase().includes(q)) || i.shortId.includes(q);
  });
});

const totalSize = computed(() => props.images.reduce((s, i) => s + i.size, 0));
const danglingSize = computed(() => props.images.filter((i) => i.dangling).reduce((s, i) => s + i.size, 0));
const unusedSize = computed(() => props.images.filter((i) => !i.inUse).reduce((s, i) => s + i.size, 0));

const pruneActions = [
  { kind: 'dangling', label: 'Prune dangling', icon: 'bi-trash', cls: 'btn-outline-primary' },
  { kind: 'all', label: 'Prune all unused', icon: 'bi-trash3-fill', cls: 'btn-outline-danger' },
  { kind: 'volumes', label: 'Prune volumes', icon: 'bi-hdd-stack', cls: 'btn-outline-warning' },
  { kind: 'builders', label: 'Prune build cache', icon: 'bi-hammer', cls: 'btn-outline-secondary' },
];
</script>

<template>
  <div class="dw-card">
    <div class="dw-card-header">
      <h2 class="dw-card-title">
        <i class="bi bi-layers text-primary"></i> Images
        <span class="badge badge-soft-secondary">{{ images.length }}</span>
        <span class="small text-muted fw-normal d-none d-md-inline">
          · {{ formatBytes(totalSize) }} au total · {{ formatBytes(unusedSize) }} inutilisées · {{ formatBytes(danglingSize) }} dangling
        </span>
      </h2>
      <div class="d-flex flex-wrap gap-2">
        <button
          v-for="a in pruneActions" :key="a.kind"
          class="btn btn-sm" :class="a.cls" :disabled="!!pruning"
          @click="emit('prune', a.kind)"
        >
          <span v-if="pruning === a.kind" class="spinner-border spinner-border-sm me-1"></span>
          <i v-else class="bi me-1" :class="a.icon"></i>{{ a.label }}
        </button>
      </div>
    </div>

    <Transition name="fade">
      <div v-if="lastReclaimed" class="reclaimed px-3 py-2 small">
        <i class="bi bi-check2-circle me-1"></i>{{ lastReclaimed }}
      </div>
    </Transition>

    <div class="d-flex flex-wrap align-items-center gap-3 px-3 pt-3">
      <div class="input-group input-group-sm" style="max-width: 280px">
        <span class="input-group-text"><i class="bi bi-search"></i></span>
        <input v-model="search" type="search" class="form-control" placeholder="Repository, tag ou ID…" aria-label="Rechercher une image" />
      </div>
      <div class="form-check form-switch m-0">
        <input id="onlyDangling" v-model="onlyDangling" class="form-check-input" type="checkbox" />
        <label class="form-check-label small" for="onlyDangling">Dangling uniquement</label>
      </div>
    </div>

    <div class="dw-table-wrap mt-2">
      <table class="table dw-table table-hover align-middle">
        <thead>
          <tr>
            <th>Repository:Tag</th>
            <th>ID</th>
            <th class="text-end">Taille</th>
            <th>Créée</th>
            <th>Utilisation</th>
            <th>Dangling</th>
            <th class="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          <template v-if="loading">
            <tr v-for="i in 5" :key="i"><td v-for="j in 7" :key="j"><div class="skeleton" style="height: 0.9rem"></div></td></tr>
          </template>
          <tr v-else-if="!filtered.length">
            <td colspan="7" class="text-center text-muted py-5"><i class="bi bi-inbox fs-2 d-block mb-2"></i>Aucune image</td>
          </tr>
          <template v-else>
          <tr v-for="img in filtered" :key="img.id">
            <td>
              <span class="truncate fw-semibold" :class="{ 'text-muted': img.dangling }" :title="img.tags.join('\n')" style="max-width: 320px">{{ img.repoTag }}</span>
              <span v-if="img.tags.length > 1" class="badge badge-soft-secondary ms-1">+{{ img.tags.length - 1 }}</span>
            </td>
            <td class="font-mono text-muted">{{ img.shortId }}</td>
            <td class="text-end tabular">{{ img.sizeHuman }}</td>
            <td class="text-muted">{{ formatDate(img.created) }}</td>
            <td>
              <span v-if="img.inUse" class="badge badge-soft-success">{{ img.containers }} container{{ img.containers > 1 ? 's' : '' }}</span>
              <span v-else class="badge badge-soft-secondary">inutilisée</span>
            </td>
            <td>
              <span v-if="img.dangling" class="badge badge-soft-warning">dangling</span>
              <span v-else class="text-muted">—</span>
            </td>
            <td class="text-end">
              <button
                class="btn btn-ghost btn-sm btn-icon text-danger"
                :title="img.inUse ? 'Image utilisée par un container' : 'Supprimer'"
                :disabled="removing === img.id"
                @click="emit('remove', img)"
              >
                <span v-if="removing === img.id" class="spinner-border spinner-border-sm"></span>
                <i v-else class="bi bi-trash3"></i>
              </button>
            </td>
          </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.reclaimed { background: rgba(34, 197, 94, 0.1); color: #4ade80; border-bottom: 1px solid rgba(34, 197, 94, 0.25); }
.dw-table-wrap { max-height: 480px; }
</style>
