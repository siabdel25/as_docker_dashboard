<script setup>
/**
 * Doughnut : répartition des containers par état.
 */
import { computed } from 'vue';
import { Doughnut } from 'vue-chartjs';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';

ChartJS.register(ArcElement, Tooltip, Legend);

const props = defineProps({
  breakdown: { type: Object, required: true }, // { running: 12, exited: 3, ... }
});

const COLORS = {
  running: '#22c55e',
  exited: '#64748b',
  created: '#8b9bb4',
  paused: '#38bdf8',
  restarting: '#f59e0b',
  unhealthy: '#ef4444',
  dead: '#b91c1c',
  removing: '#a78bfa',
};
const LABELS = {
  running: 'Running', exited: 'Exited', created: 'Created', paused: 'Paused',
  restarting: 'Restarting', unhealthy: 'Unhealthy', dead: 'Dead', removing: 'Removing',
};

const entries = computed(() => Object.entries(props.breakdown).sort((a, b) => b[1] - a[1]));
const total = computed(() => entries.value.reduce((s, [, v]) => s + v, 0));

const chartData = computed(() => ({
  labels: entries.value.map(([k]) => LABELS[k] || k),
  datasets: [{
    data: entries.value.map(([, v]) => v),
    backgroundColor: entries.value.map(([k]) => COLORS[k] || '#8b9bb4'),
    borderColor: '#131c2e',
    borderWidth: 3,
    hoverOffset: 6,
  }],
}));

const options = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '68%',
  animation: { duration: 300 },
  plugins: {
    legend: { position: 'bottom', labels: { color: '#8b9bb4', boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 12 } },
    tooltip: { backgroundColor: '#131c2e', borderColor: '#1f2a44', borderWidth: 1 },
  },
};
</script>

<template>
  <div class="chart-box">
    <Doughnut :data="chartData" :options="options" aria-label="Répartition des containers par état" role="img" />
    <div class="center-label">
      <div class="fs-3 fw-bold tabular">{{ total }}</div>
      <div class="small text-muted">containers</div>
    </div>
  </div>
</template>

<style scoped>
.chart-box { position: relative; height: 260px; }
.center-label {
  position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); text-align: center; pointer-events: none;
}
</style>
