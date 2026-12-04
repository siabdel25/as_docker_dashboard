<script setup>
/**
 * Modale de confirmation générique (sans dépendre du JS Bootstrap).
 */
import { watch, nextTick, useTemplateRef } from 'vue';

const props = defineProps({
  show: { type: Boolean, default: false },
  title: { type: String, default: 'Confirmer' },
  message: { type: String, default: '' },
  confirmLabel: { type: String, default: 'Confirmer' },
  variant: { type: String, default: 'danger' },
});
const emit = defineEmits(['confirm', 'cancel']);
const confirmBtn = useTemplateRef('confirmBtn');

watch(() => props.show, async (v) => {
  if (v) {
    await nextTick();
    confirmBtn.value?.focus();
  }
});
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="show">
        <div class="dw-modal-backdrop" @click="emit('cancel')"></div>
        <div
          class="modal d-block dw-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirmTitle"
          @keydown.esc="emit('cancel')"
          @click.self="emit('cancel')"
        >
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
              <div class="modal-header">
                <h5 id="confirmTitle" class="modal-title d-flex align-items-center gap-2">
                  <i class="bi bi-exclamation-triangle" :class="`text-${variant}`"></i> {{ title }}
                </h5>
                <button type="button" class="btn-close btn-close-white" aria-label="Fermer" @click="emit('cancel')"></button>
              </div>
              <div class="modal-body" style="white-space: pre-line">{{ message }}</div>
              <div class="modal-footer">
                <button type="button" class="btn btn-ghost" @click="emit('cancel')">Annuler</button>
                <button ref="confirmBtn" type="button" class="btn" :class="`btn-${variant}`" @click="emit('confirm')">
                  {{ confirmLabel }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
