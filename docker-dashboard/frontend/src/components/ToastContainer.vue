<script setup>
import { useToast } from '@/composables/useToast';

const { toasts, dismiss } = useToast();
const icons = {
  success: 'bi-check-circle-fill text-success',
  danger: 'bi-x-octagon-fill text-danger',
  warning: 'bi-exclamation-triangle-fill text-warning',
  info: 'bi-info-circle-fill text-info',
};
</script>

<template>
  <div class="toast-container position-fixed bottom-0 end-0 p-3" style="z-index: 1080" aria-live="polite">
    <TransitionGroup name="fade">
      <div v-for="t in toasts" :key="t.id" class="toast dw-toast show mb-2" role="status">
        <div class="d-flex align-items-start gap-2 p-3">
          <i class="bi fs-5 lh-1" :class="icons[t.variant]" aria-hidden="true"></i>
          <div class="flex-grow-1 small">{{ t.message }}</div>
          <button type="button" class="btn-close btn-close-white btn-sm" aria-label="Fermer" @click="dismiss(t.id)"></button>
        </div>
      </div>
    </TransitionGroup>
  </div>
</template>
