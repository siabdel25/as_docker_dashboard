/**
 * Toasts globaux (état partagé au niveau module, rendu par ToastContainer).
 */
import { ref } from 'vue';

const toasts = ref([]);
let seq = 0;

function dismiss(id) {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

function push(message, variant = 'success', timeout = 4000) {
  const id = ++seq;
  toasts.value.push({ id, message, variant });
  if (timeout) setTimeout(() => dismiss(id), timeout);
  return id;
}

export function useToast() {
  return {
    toasts,
    dismiss,
    success: (m) => push(m, 'success'),
    error: (m) => push(m, 'danger', 7000),
    info: (m) => push(m, 'info'),
    warning: (m) => push(m, 'warning', 5000),
  };
}
