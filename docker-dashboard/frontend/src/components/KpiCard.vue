<script setup>
/**
 * Carte KPI : icône, libellé, valeur, sous-texte, barre optionnelle.
 */
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: '—' },
  sub: { type: String, default: '' },
  icon: { type: String, default: 'bi-box' },
  variant: { type: String, default: 'primary' }, // primary | success | danger | warning | secondary
  progress: { type: Number, default: null }, // 0-100, null = pas de barre
  loading: { type: Boolean, default: false },
});
</script>

<template>
  <div class="dw-card kpi h-100" :class="`kpi-${variant}`">
    <div class="p-3">
      <div class="d-flex align-items-center justify-content-between mb-2">
        <span class="kpi-label">{{ label }}</span>
        <span class="kpi-icon"><i class="bi" :class="icon" aria-hidden="true"></i></span>
      </div>
      <template v-if="loading">
        <div class="skeleton" style="height: 1.9rem; width: 60%"></div>
        <div class="skeleton mt-2" style="height: 0.8rem; width: 40%"></div>
      </template>
      <template v-else>
        <div class="kpi-value tabular">{{ value }}</div>
        <div class="small text-muted text-truncate" :title="sub">{{ sub || ' ' }}</div>
        <div v-if="progress !== null" class="dw-bar mt-2">
          <span :style="{ width: `${Math.min(progress, 100)}%` }"></span>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.kpi { transition: transform 150ms ease, border-color 150ms ease; position: relative; overflow: hidden; }
.kpi:hover { transform: translateY(-2px); border-color: #2c3b5e; }
.kpi::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 2px; background: var(--kpi-c); opacity: 0.8; }
.kpi-label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--dw-muted); font-weight: 600; }
.kpi-icon {
  width: 2.1rem; height: 2.1rem; border-radius: 0.6rem; display: inline-flex; align-items: center; justify-content: center;
  color: var(--kpi-c); background: color-mix(in srgb, var(--kpi-c) 14%, transparent);
}
.kpi-value { font-size: 1.65rem; font-weight: 700; line-height: 1.2; }
.kpi .dw-bar > span { background: var(--kpi-c); }
.kpi-primary { --kpi-c: var(--dw-primary); }
.kpi-success { --kpi-c: var(--dw-success); }
.kpi-danger { --kpi-c: var(--dw-danger); }
.kpi-warning { --kpi-c: var(--dw-warning); }
.kpi-secondary { --kpi-c: var(--dw-muted); }
.kpi-danger .kpi-value { color: #f87171; }
</style>
