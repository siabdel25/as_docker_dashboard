<script setup>
/**
 * Dashboard : KPI, graphiques, alertes, containers, images, prune.
 */
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';

import KpiCard from '@/components/KpiCard.vue';
import CpuRamChart from '@/components/CpuRamChart.vue';
import StatesChart from '@/components/StatesChart.vue';
import AlertsPanel from '@/components/AlertsPanel.vue';
import ContainersTable from '@/components/ContainersTable.vue';
import ImagesTable from '@/components/ImagesTable.vue';
import LogsModal from '@/components/LogsModal.vue';
import ConfirmModal from '@/components/ConfirmModal.vue';

import { useDockerStore } from '@/stores/docker';
import { useToast } from '@/composables/useToast';
import { clearToken } from '@/services/api';
import { formatBytes, formatTime } from '@/utils/format';

const POLL_MS = 3000;
const IMAGES_POLL_MS = 30000;

const store = useDockerStore();
const {
  containers, images, system, history, connected, loaded, imagesLoaded, lastUpdate, busy,
  running, stopped, failing, avgCpu, totalMem, stateBreakdown,
} = storeToRefs(store);
const toast = useToast();
const router = useRouter();

const logsTarget = ref(null);
const refreshing = ref(false);
const pruning = ref('');
const removing = ref('');
const lastReclaimed = ref('');

// ---- Modale de confirmation (API promise)
const confirmState = reactive({ show: false, title: '', message: '', confirmLabel: '', variant: 'danger', resolve: null });
function ask({ title, message, confirmLabel = 'Confirmer', variant = 'danger' }) {
  return new Promise((resolve) => Object.assign(confirmState, { show: true, title, message, confirmLabel, variant, resolve }));
}
function answer(ok) {
  confirmState.show = false;
  confirmState.resolve?.(ok);
  confirmState.resolve = null;
}

// ---- KPI dérivés
const dockerDisk = computed(() => system.value?.docker);
const rootDisk = computed(() => system.value?.disks?.find((d) => d.mount === '/') || system.value?.disks?.[0]);

// ---- Actions containers
const LABELS = { start: 'démarré', stop: 'arrêté', restart: 'redémarré', down: 'supprimé' };

async function onAction(c, action) {
  if (action === 'stop') {
    const ok = await ask({ title: 'Arrêter le container', message: `Arrêter « ${c.name} » ?`, confirmLabel: 'Stop', variant: 'warning' });
    if (!ok) return;
  }
  if (action === 'down') {
    const ok = await ask({
      title: 'Supprimer le container (down)',
      message: `Supprimer définitivement « ${c.name} » ?\nLe container sera arrêté puis supprimé (les volumes nommés sont conservés).`,
      confirmLabel: 'Supprimer',
    });
    if (!ok) return;
  }
  try {
    await store.containerAction(c.id, action);
    toast.success(`${c.name} ${LABELS[action]}`);
  } catch (e) {
    toast.error(`${c.name} : ${e.message}`);
  }
}

// ---- Images & prune
async function onRemoveImage(img) {
  const ok = await ask({ title: 'Supprimer l\'image', message: `Supprimer ${img.repoTag} (${img.sizeHuman}) ?`, confirmLabel: 'Supprimer' });
  if (!ok) return;
  removing.value = img.id;
  try {
    await store.removeImage(img.id);
    toast.success(`Image ${img.repoTag} supprimée`);
  } catch (e) {
    toast.error(e.status === 409 ? `Image utilisée par un container : ${e.message}` : e.message);
  } finally {
    removing.value = '';
  }
}

const PRUNE_INFO = {
  dangling: { label: 'images dangling', confirm: null },
  all: {
    label: 'images inutilisées',
    confirm: 'Supprimer TOUTES les images non utilisées par un container (docker image prune -a) ?\nElles devront être re-téléchargées si besoin.',
  },
  volumes: {
    label: 'volumes orphelins',
    confirm: 'Supprimer les volumes anonymes non utilisés (docker volume prune) ?\nLes données qu\'ils contiennent seront perdues.',
  },
  builders: { label: 'cache de build', confirm: null },
};

async function onPrune(kind) {
  const info = PRUNE_INFO[kind];
  if (info.confirm) {
    const ok = await ask({ title: `Prune ${info.label}`, message: info.confirm, confirmLabel: 'Prune' });
    if (!ok) return;
  }
  pruning.value = kind;
  try {
    const r = await store.prune(kind);
    lastReclaimed.value = `${r.spaceReclaimedHuman} libérés (${info.label}, ${r.deleted?.length || 0} élément(s) supprimé(s))`;
    toast.success(`Prune ${info.label} : ${r.spaceReclaimedHuman} libérés`);
  } catch (e) {
    toast.error(`Prune ${info.label} : ${e.message}`);
  } finally {
    pruning.value = '';
  }
}

/** Prune global : images dangling + cache de build (opérations sans perte de données). */
async function onGlobalPrune() {
  const ok = await ask({
    title: 'Prune global',
    message: 'Nettoyer les images dangling et le cache de build ?\n(Les images utilisées, volumes et containers ne sont pas touchés.)',
    confirmLabel: 'Lancer le prune',
    variant: 'warning',
  });
  if (!ok) return;
  pruning.value = 'global';
  try {
    const a = await store.prune('dangling');
    const b = await store.prune('builders');
    const total = (a.spaceReclaimed || 0) + (b.spaceReclaimed || 0);
    lastReclaimed.value = `${formatBytes(total)} libérés (prune global : images dangling + cache de build)`;
    toast.success(`Prune global : ${formatBytes(total)} libérés`);
  } catch (e) {
    toast.error(`Prune global : ${e.message}`);
  } finally {
    pruning.value = '';
  }
}

// ---- Rafraîchissement & polling
async function refresh() {
  refreshing.value = true;
  try {
    await Promise.all([store.poll(), store.fetchImages()]);
    if (!connected.value) toast.error('API injoignable');
  } catch (e) {
    toast.error(e.message);
  } finally {
    refreshing.value = false;
  }
}

function logout() {
  clearToken();
  store.reset();
  router.push('/');
}

async function restartFromAlert(c) {
  await onAction(c, 'restart');
}

let pollTimer = null;
let imagesTimer = null;
onMounted(() => {
  store.poll();
  store.fetchImages().catch((e) => toast.error(`Images : ${e.message}`));
  pollTimer = setInterval(() => {
    if (!document.hidden) store.poll(); // pause quand l'onglet est masqué
  }, POLL_MS);
  imagesTimer = setInterval(() => {
    if (!document.hidden) store.fetchImages().catch(() => {});
  }, IMAGES_POLL_MS);
});
onUnmounted(() => {
  clearInterval(pollTimer);
  clearInterval(imagesTimer);
});
</script>

<template>
  <div class="dashboard">
    <!-- 1. Topbar -->
    <header class="topbar sticky-top">
      <div class="container-fluid px-3 px-lg-4 py-2 d-flex flex-wrap align-items-center gap-2">
        <RouterLink to="/" class="d-flex align-items-center gap-2 fw-bold text-decoration-none me-2 brand">
          <span class="brand-logo"><i class="bi bi-box-seam"></i></span>
          <span class="d-none d-sm-inline">Docker<span class="text-primary">Watch</span></span>
        </RouterLink>
        <span class="badge" :class="connected ? 'badge-soft-success' : 'badge-soft-danger'">
          <i class="bi bi-circle-fill me-1" style="font-size: 0.5rem; vertical-align: middle"></i>
          {{ connected ? 'API connectée' : 'Déconnectée' }}
        </span>
        <span class="small text-muted d-none d-md-inline">
          <i class="bi bi-clock me-1"></i>MAJ {{ formatTime(lastUpdate) }}
          <template v-if="system"> · {{ system.hostname }}</template>
        </span>
        <div class="ms-auto d-flex gap-2">
          <button class="btn btn-ghost btn-sm" :disabled="refreshing" title="Rafraîchir" @click="refresh">
            <i class="bi bi-arrow-clockwise" :class="{ spin: refreshing }"></i><span class="d-none d-md-inline ms-1">Rafraîchir</span>
          </button>
          <button class="btn btn-outline-primary btn-sm" :disabled="!!pruning" title="Prune global" @click="onGlobalPrune">
            <span v-if="pruning === 'global'" class="spinner-border spinner-border-sm"></span>
            <i v-else class="bi bi-stars"></i><span class="d-none d-md-inline ms-1">Prune global</span>
          </button>
          <button class="btn btn-ghost btn-sm" title="Déconnexion" @click="logout">
            <i class="bi bi-box-arrow-right"></i><span class="d-none d-md-inline ms-1">Déconnexion</span>
          </button>
        </div>
      </div>
    </header>

    <main class="container-fluid px-3 px-lg-4 py-4">
      <!-- 2. KPI -->
      <section class="row g-3 mb-4" aria-label="Indicateurs clés">
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="Running" icon="bi-play-circle" variant="success" :loading="!loaded"
            :value="running.length" :sub="`sur ${containers.length} containers`" />
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="Stopped" icon="bi-stop-circle" variant="secondary" :loading="!loaded"
            :value="stopped.length" sub="arrêtés proprement" />
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="Errors" icon="bi-exclamation-octagon" :variant="failing.length ? 'danger' : 'success'" :loading="!loaded"
            :value="failing.length" :sub="failing.length ? 'containers en panne' : 'aucune panne'" />
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="CPU moyen" icon="bi-cpu" variant="primary" :loading="!loaded"
            :value="`${avgCpu.toFixed(1)} %`" :sub="system ? `hôte ${system.cpu.pct} % · ${system.cpu.cores} cœurs` : ''"
            :progress="system?.cpu.pct ?? 0" />
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="RAM utilisée" icon="bi-memory" variant="success" :loading="!loaded"
            :value="formatBytes(totalMem)" :sub="system ? `hôte ${system.mem.usedHuman} / ${system.mem.totalHuman}` : ''"
            :progress="system?.mem.pct ?? 0" />
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <KpiCard label="Disque Docker" icon="bi-hdd" variant="warning" :loading="!loaded"
            :value="dockerDisk?.totalHuman || '—'"
            :sub="rootDisk ? `${dockerDisk ? dockerDisk.reclaimableHuman + ' libérables · ' : ''}${rootDisk.availHuman} libres` : ''"
            :progress="rootDisk?.usePct ?? null" />
        </div>
      </section>

      <!-- 3. Graphiques -->
      <section class="row g-3 mb-4">
        <div class="col-12 col-lg-8">
          <div class="dw-card h-100">
            <div class="dw-card-header">
              <h2 class="dw-card-title"><i class="bi bi-graph-up text-primary"></i> CPU &amp; RAM de l'hôte</h2>
              <span class="small text-muted">30 derniers relevés · {{ POLL_MS / 1000 }} s</span>
            </div>
            <div class="p-3">
              <div v-if="!loaded" class="skeleton" style="height: 260px"></div>
              <CpuRamChart v-else :history="history" />
            </div>
          </div>
        </div>
        <div class="col-12 col-lg-4">
          <div class="dw-card h-100">
            <div class="dw-card-header">
              <h2 class="dw-card-title"><i class="bi bi-pie-chart text-primary"></i> États</h2>
            </div>
            <div class="p-3">
              <div v-if="!loaded" class="skeleton mx-auto" style="height: 260px"></div>
              <StatesChart v-else :breakdown="stateBreakdown" />
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Alertes + disques -->
      <section class="row g-3 mb-4">
        <div class="col-12 col-xl-8">
          <AlertsPanel :items="failing" :busy="busy" :loading="!loaded" @logs="logsTarget = $event" @restart="restartFromAlert" />
        </div>
        <div class="col-12 col-xl-4">
          <div class="dw-card h-100">
            <div class="dw-card-header">
              <h2 class="dw-card-title"><i class="bi bi-device-hdd text-primary"></i> Stockage</h2>
            </div>
            <div class="p-3">
              <template v-if="!loaded">
                <div v-for="i in 4" :key="i" class="skeleton mb-3" style="height: 2rem"></div>
              </template>
              <template v-else>
                <div v-for="d in system?.disks || []" :key="d.mount" class="mb-3">
                  <div class="d-flex justify-content-between small">
                    <span class="font-mono text-truncate me-2" :title="d.filesystem">{{ d.mount }}</span>
                    <span class="text-muted tabular">{{ d.usedHuman }} / {{ d.sizeHuman }} ({{ d.usePct }} %)</span>
                  </div>
                  <div class="dw-bar mt-1">
                    <span :style="{ width: `${d.usePct}%`, background: d.usePct > 90 ? 'var(--dw-danger)' : d.usePct > 75 ? 'var(--dw-warning)' : 'var(--dw-primary)' }"></span>
                  </div>
                </div>
                <div v-if="dockerDisk" class="row g-2 small mt-1">
                  <div class="col-6"><div class="stat"><span class="text-muted">Images</span><strong>{{ formatBytes(dockerDisk.imagesSize) }}</strong></div></div>
                  <div class="col-6"><div class="stat"><span class="text-muted">Containers</span><strong>{{ formatBytes(dockerDisk.containersSize) }}</strong></div></div>
                  <div class="col-6"><div class="stat"><span class="text-muted">Volumes</span><strong>{{ formatBytes(dockerDisk.volumesSize) }}</strong></div></div>
                  <div class="col-6"><div class="stat"><span class="text-muted">Build cache</span><strong>{{ formatBytes(dockerDisk.buildCacheSize) }}</strong></div></div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </section>

      <!-- 5. Containers -->
      <section class="mb-4">
        <ContainersTable :containers="containers" :busy="busy" :loading="!loaded" @action="onAction" @logs="logsTarget = $event" />
      </section>

      <!-- 6. Images -->
      <section class="mb-4">
        <ImagesTable
          :images="images" :loading="!imagesLoaded" :pruning="pruning" :removing="removing" :last-reclaimed="lastReclaimed"
          @remove="onRemoveImage" @prune="onPrune"
        />
      </section>
    </main>

    <LogsModal :container="logsTarget" @close="logsTarget = null" />
    <ConfirmModal
      :show="confirmState.show" :title="confirmState.title" :message="confirmState.message"
      :confirm-label="confirmState.confirmLabel" :variant="confirmState.variant"
      @confirm="answer(true)" @cancel="answer(false)"
    />
  </div>
</template>

<style scoped>
.topbar { background: rgba(11, 18, 32, 0.88); backdrop-filter: blur(10px); border-bottom: 1px solid var(--dw-border); }
.brand { color: var(--dw-text); }
.brand-logo {
  width: 1.9rem; height: 1.9rem; border-radius: 0.55rem; display: inline-flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, var(--dw-primary), var(--dw-success)); color: #04212a;
}
.stat { display: flex; justify-content: space-between; padding: 0.5rem 0.65rem; border: 1px solid var(--dw-border); border-radius: var(--dw-radius); background: var(--dw-bg); }
.spin { display: inline-block; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
