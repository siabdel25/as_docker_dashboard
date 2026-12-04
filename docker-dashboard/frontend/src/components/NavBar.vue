<script setup>
import { ref } from 'vue';

const open = ref(false);
const links = [
  { href: '#features', label: 'Fonctionnalités' },
  { href: '#kpis', label: 'Chiffres' },
  { href: '#cta', label: 'Démarrer' },
];
</script>

<template>
  <nav class="navbar navbar-expand-md sticky-top dw-nav" aria-label="Navigation principale">
    <div class="container">
      <RouterLink to="/" class="navbar-brand d-flex align-items-center gap-2 fw-bold">
        <span class="brand-logo"><i class="bi bi-box-seam"></i></span>
        <span>Docker<span class="text-primary">Watch</span></span>
      </RouterLink>
      <button
        class="navbar-toggler border-0"
        type="button"
        :aria-expanded="open"
        aria-controls="dwNav"
        aria-label="Menu"
        @click="open = !open"
      >
        <i class="bi" :class="open ? 'bi-x-lg' : 'bi-list'" style="font-size: 1.5rem"></i>
      </button>
      <div id="dwNav" class="collapse navbar-collapse" :class="{ show: open }">
        <ul class="navbar-nav ms-auto align-items-md-center gap-md-2">
          <li v-for="l in links" :key="l.href" class="nav-item">
            <a class="nav-link" :href="l.href" @click="open = false">{{ l.label }}</a>
          </li>
          <li class="nav-item ms-md-2 mt-2 mt-md-0">
            <RouterLink to="/dashboard" class="btn btn-primary btn-sm px-3">
              <i class="bi bi-speedometer2 me-1"></i> Dashboard
            </RouterLink>
          </li>
        </ul>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.dw-nav {
  background: rgba(11, 18, 32, 0.82);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--dw-border);
}
.navbar-brand { color: var(--dw-text); }
.brand-logo {
  width: 2rem; height: 2rem; border-radius: 0.55rem; display: inline-flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, var(--dw-primary), var(--dw-success)); color: #04212a;
}
.nav-link { color: var(--dw-muted); transition: color 150ms ease; }
.nav-link:hover { color: var(--dw-text); }
.navbar-toggler { color: var(--dw-text); }
.navbar-toggler:focus { box-shadow: none; }
</style>
