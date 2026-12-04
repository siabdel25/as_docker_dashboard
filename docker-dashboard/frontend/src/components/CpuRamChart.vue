<script setup>
/**
 * Graphique ligne CPU% / RAM% de l'hôte sur les 30 derniers polls.
 */
import { computed } from 'vue';
import { Line } from 'vue-chartjs';
import {
  Chart as ChartJS, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend,
} from 'chart.js';

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend);

const props = defineProps({
  history: { type: Array, required: true }, // [{ t: Date, cpu, ram }]
});

const chartData = computed(() => ({
  labels: props.history.map((p) => p.t.toLocaleTimeString('fr-FR')),
  datasets: [
    {
      label: 'CPU %',
      data: props.history.map((p) => p.cpu),
      borderColor: '#22d3ee',
      backgroundColor: 'rgba(34,211,238,0.12)',
      fill: true,
      tension: 0.35,
      pointRadius: 0,
      borderWidth: 2,
    },
    {
      label: 'RAM %',
      data: props.history.map((p) => p.ram),
      borderColor: '#22c55e',
      backgroundColor: 'rgba(34,197,94,0.08)',
      fill: true,
      tension: 0.35,
      pointRadius: 0,
      borderWidth: 2,
    },
  ],
}));

const options = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300 },
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { position: 'top', align: 'end', labels: { color: '#8b9bb4', boxWidth: 10, boxHeight: 10, usePointStyle: true } },
    tooltip: {
      backgroundColor: '#131c2e', borderColor: '#1f2a44', borderWidth: 1, titleColor: '#e6edf7', bodyColor: '#e6edf7',
      callbacks: { label: (ctx) => ` ${ctx.dataset.label} : ${ctx.parsed.y.toFixed(1)} %` },
    },
  },
  scales: {
    x: { ticks: { color: '#5b6b86', maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false } },
    y: {
      min: 0, max: 100,
      ticks: { color: '#5b6b86', stepSize: 25, callback: (v) => `${v}%` },
      grid: { color: 'rgba(31,42,68,0.6)' }, border: { display: false },
    },
  },
};
</script>

<template>
  <div class="chart-box">
    <Line :data="chartData" :options="options" aria-label="Évolution CPU et RAM de l'hôte" role="img" />
  </div>
</template>

<style scoped>
.chart-box { position: relative; height: 260px; }
</style>
