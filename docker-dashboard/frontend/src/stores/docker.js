/**
 * Store Pinia : état Docker global (containers, images, système, historique).
 */
import { defineStore } from 'pinia';
import { ref, computed, shallowRef } from 'vue';
import { api } from '@/services/api';

const HISTORY_SIZE = 30;

/** Un container est "en erreur" s'il a planté, est unhealthy ou boucle en restart. */
export function isFailing(c) {
  return (
    (c.state === 'exited' && c.exitCode !== 0 && c.exitCode !== null) ||
    c.state === 'dead' ||
    c.state === 'restarting' ||
    c.health === 'unhealthy'
  );
}

export const useDockerStore = defineStore('docker', () => {
  const containers = shallowRef([]);
  const images = shallowRef([]);
  const system = shallowRef(null);
  const history = ref([]); // [{ t, cpu, ram }]

  const connected = ref(false);
  const loaded = ref(false); // premier chargement terminé (skeletons)
  const imagesLoaded = ref(false);
  const lastUpdate = ref(null);
  const lastError = ref('');
  const busy = ref(new Set()); // ids en cours d'action

  // ---- Getters
  const running = computed(() => containers.value.filter((c) => c.state === 'running'));
  const failing = computed(() => containers.value.filter(isFailing));
  const stopped = computed(() => containers.value.filter((c) => c.state !== 'running' && !isFailing(c)));

  const avgCpu = computed(() => {
    const r = running.value;
    return r.length ? r.reduce((s, c) => s + c.cpuPct, 0) / r.length : 0;
  });
  const totalMem = computed(() => running.value.reduce((s, c) => s + c.memUsage, 0));

  const stateBreakdown = computed(() => {
    const out = {};
    for (const c of containers.value) {
      const k = c.health === 'unhealthy' ? 'unhealthy' : c.state;
      out[k] = (out[k] || 0) + 1;
    }
    return out;
  });

  // ---- Actions
  let polling = false;
  async function poll() {
    if (polling) return; // évite les requêtes concurrentes si l'API est lente
    polling = true;
    try {
      const [c, s] = await Promise.all([api.containers(), api.system()]);
      containers.value = c;
      system.value = s;
      connected.value = true;
      lastError.value = '';
      lastUpdate.value = new Date();
      // Historique : CPU hôte (%) et RAM hôte (%)
      history.value.push({ t: lastUpdate.value, cpu: s.cpu.pct, ram: s.mem.pct });
      if (history.value.length > HISTORY_SIZE) history.value.splice(0, history.value.length - HISTORY_SIZE);
    } catch (e) {
      connected.value = false;
      lastError.value = e.message;
    } finally {
      loaded.value = true;
      polling = false;
    }
  }

  async function fetchImages() {
    try {
      images.value = await api.images();
    } finally {
      imagesLoaded.value = true;
    }
  }

  function setBusy(id, on) {
    const next = new Set(busy.value);
    if (on) next.add(id);
    else next.delete(id);
    busy.value = next;
  }

  /** Exécute une action (start|stop|restart|down) sur un container. */
  async function containerAction(id, action) {
    setBusy(id, true);
    try {
      if (action === 'down') await api.down(id, true);
      else await api[action](id);
    } finally {
      setBusy(id, false);
    }
    await poll();
  }

  async function removeImage(id) {
    await api.removeImage(id);
    await fetchImages();
  }

  /** kind: 'dangling' | 'all' | 'volumes' | 'builders' → résultat du prune. */
  async function prune(kind) {
    const actions = {
      dangling: () => api.pruneImages(false),
      all: () => api.pruneImages(true),
      volumes: () => api.pruneVolumes(false),
      builders: () => api.pruneBuilders(),
    };
    const r = await actions[kind]();
    await Promise.all([fetchImages(), poll()]);
    return r;
  }

  function reset() {
    containers.value = [];
    images.value = [];
    system.value = null;
    history.value = [];
    loaded.value = false;
    imagesLoaded.value = false;
    connected.value = false;
  }

  return {
    containers, images, system, history,
    connected, loaded, imagesLoaded, lastUpdate, lastError, busy,
    running, stopped, failing, avgCpu, totalMem, stateBreakdown,
    poll, fetchImages, containerAction, removeImage, prune, reset,
  };
});
