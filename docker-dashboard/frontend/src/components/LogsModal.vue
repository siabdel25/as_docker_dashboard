<script setup>
/**
 * Modale de logs d'un container (tail configurable, rafraîchissement auto optionnel).
 */
import { ref, watch, onUnmounted, nextTick, useTemplateRef } from 'vue';
import { api } from '@/services/api';

const props = defineProps({
  container: { type: Object, default: null }, // null = fermée
});
const emit = defineEmits(['close']);

const logs = ref('');
const loading = ref(false);
const error = ref('');
const tail = ref(200);
const follow = ref(false);
const pre = useTemplateRef('pre');
let timer = null;

async function load() {
  if (!props.container) return;
  loading.value = !logs.value;
  error.value = '';
  try {
    logs.value = (await api.logs(props.container.id, tail.value)) || '(aucun log)';
    await nextTick();
    if (pre.value) pre.value.scrollTop = pre.value.scrollHeight;
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

function stopFollow() {
  clearInterval(timer);
  timer = null;
}

watch(() => props.container, (c) => {
  logs.value = '';
  follow.value = false;
  stopFollow();
  if (c) load();
});
watch(tail, load);
watch(follow, (on) => {
  stopFollow();
  if (on) timer = setInterval(load, 3000);
});

async function copy() {
  try {
    await navigator.clipboard.writeText(logs.value);
  } catch {
    /* presse-papiers indisponible */
  }
}

function close() {
  stopFollow();
  emit('close');
}

onUnmounted(stopFollow);
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="container">
        <div class="dw-modal-backdrop" @click="close"></div>
        <div class="modal d-block dw-modal" role="dialog" aria-modal="true" aria-labelledby="logsTitle" @keydown.esc="close" @click.self="close">
          <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable modal-fullscreen-md-down">
            <div class="modal-content">
              <div class="modal-header flex-wrap gap-2">
                <h5 id="logsTitle" class="modal-title d-flex align-items-center gap-2 me-auto text-truncate">
                  <i class="bi bi-journal-text text-primary"></i>
                  Logs — <span class="font-mono">{{ container.name }}</span>
                </h5>
                <div class="d-flex align-items-center gap-2">
                  <select v-model.number="tail" class="form-select form-select-sm" style="width: auto" aria-label="Nombre de lignes">
                    <option :value="100">100 lignes</option>
                    <option :value="200">200 lignes</option>
                    <option :value="500">500 lignes</option>
                    <option :value="1000">1000 lignes</option>
                  </select>
                  <div class="form-check form-switch m-0">
                    <input id="follow" v-model="follow" class="form-check-input" type="checkbox" />
                    <label class="form-check-label small" for="follow">Suivre</label>
                  </div>
                  <button class="btn btn-ghost btn-sm btn-icon" title="Rafraîchir" @click="load"><i class="bi bi-arrow-clockwise"></i></button>
                  <button class="btn btn-ghost btn-sm btn-icon" title="Copier" @click="copy"><i class="bi bi-clipboard"></i></button>
                  <button type="button" class="btn-close btn-close-white ms-1" aria-label="Fermer" @click="close"></button>
                </div>
              </div>
              <div class="modal-body p-0">
                <div v-if="loading" class="p-4 text-center text-muted">
                  <span class="spinner-border spinner-border-sm me-2"></span> Chargement des logs…
                </div>
                <div v-else-if="error" class="p-4 text-danger"><i class="bi bi-x-octagon me-2"></i>{{ error }}</div>
                <pre v-else ref="pre" class="logs m-0">{{ logs }}</pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.logs {
  background: #070c16; color: #cbd5e1; font-size: 0.78rem; line-height: 1.5; padding: 1rem;
  max-height: 65vh; overflow: auto; white-space: pre-wrap; word-break: break-all;
}
</style>
