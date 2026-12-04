<script setup>
/**
 * Landing page : présentation de DockerWatch.
 * Les KPI utilisent les vraies données si un token est présent, sinon des valeurs de démo.
 */
import { ref, onMounted, onUnmounted } from 'vue';
import NavBar from '@/components/NavBar.vue';
import { api, getToken } from '@/services/api';

const kpis = ref([
  { key: 'containers', label: 'Containers suivis', icon: 'bi-boxes', target: 42, decimals: 0, suffix: '', color: 'primary' },
  { key: 'uptime', label: 'Uptime surveillé', icon: 'bi-activity', target: 99.9, decimals: 1, suffix: ' %', color: 'success' },
  { key: 'reclaim', label: 'Libérables', icon: 'bi-hdd', target: 1280, decimals: 0, suffix: ' MB', color: 'warning' },
]);
const display = ref({ containers: 0, uptime: 0, reclaim: 0 });
const live = ref(false);
let raf = 0;

/** Animation "count-up" easeOutCubic sur 1.2 s. */
function animate() {
  cancelAnimationFrame(raf);
  const start = performance.now();
  const step = (now) => {
    const p = Math.min((now - start) / 1200, 1);
    const e = 1 - (1 - p) ** 3;
    for (const k of kpis.value) display.value[k.key] = k.target * e;
    if (p < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

const features = [
  { icon: 'bi-broadcast', title: 'Suivi temps réel', text: 'État, uptime, ports et health de chaque container, rafraîchis toutes les 3 secondes.' },
  { icon: 'bi-exclamation-octagon', title: 'Alertes pannes', text: 'Détection immédiate des containers crashés, unhealthy ou en boucle de redémarrage.' },
  { icon: 'bi-power', title: 'Start / Stop', text: 'Démarrez, arrêtez, redémarrez ou supprimez un container en un clic, avec confirmation.' },
  { icon: 'bi-trash3', title: 'Prune disque', text: 'Nettoyez images dangling, images inutilisées, volumes orphelins et cache de build.' },
  { icon: 'bi-cpu', title: 'CPU / RAM / DD', text: 'Consommation par container calculée comme docker stats, plus les ressources de l\'hôte.' },
  { icon: 'bi-journal-code', title: 'Logs', text: 'Consultez les derniers logs de n\'importe quel container, avec suivi en direct.' },
];

onMounted(async () => {
  animate();
  if (!getToken()) return;
  try {
    const [containers, system] = await Promise.all([api.containers(), api.system()]);
    const running = containers.filter((c) => c.state === 'running').length;
    kpis.value[0].target = containers.length;
    kpis.value[1].target = containers.length ? (running / containers.length) * 100 : 100;
    kpis.value[1].label = 'Containers actifs';
    kpis.value[2].target = Math.round((system.docker?.reclaimable || 0) / 1024 ** 2);
    live.value = true;
    animate();
  } catch {
    /* API non joignable : on garde les valeurs de démo */
  }
});
onUnmounted(() => cancelAnimationFrame(raf));

const year = new Date().getFullYear();
</script>

<template>
  <div class="landing">
    <NavBar />

    <!-- Hero -->
    <header class="hero">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="container position-relative py-5">
        <div class="row align-items-center g-5 py-lg-5">
          <div class="col-lg-6 text-center text-lg-start">
            <span class="badge badge-soft-primary mb-3 px-3 py-2"><i class="bi bi-lightning-charge-fill me-1"></i> Supervision Docker self-hosted</span>
            <h1 class="display-4 fw-bold lh-sm mb-3">
              Gardez un œil sur <span class="grad">chaque container</span> de votre serveur.
            </h1>
            <p class="lead text-muted mb-4">
              DockerWatch centralise l'état, les ressources et les pannes de vos containers et images Docker,
              et vous permet d'agir immédiatement : start, stop, logs, prune.
            </p>
            <div class="d-flex flex-wrap gap-2 justify-content-center justify-content-lg-start">
              <RouterLink to="/dashboard" class="btn btn-primary btn-lg px-4">
                <i class="bi bi-speedometer2 me-2"></i>Ouvrir le dashboard
              </RouterLink>
              <a href="#features" class="btn btn-ghost btn-lg px-4">Découvrir</a>
            </div>
          </div>
          <div class="col-lg-6">
            <!-- Aperçu stylisé type terminal -->
            <div class="dw-card terminal mx-auto" aria-hidden="true">
              <div class="term-bar"><span></span><span></span><span></span><small class="ms-2 text-muted">dockerwatch — live</small></div>
              <div class="p-3 font-mono small">
                <div><span class="text-success">●</span> api-gateway <span class="float-end text-muted">CPU 2.1% · 128 MB</span></div>
                <div><span class="text-success">●</span> postgres-16 <span class="float-end text-muted">CPU 0.8% · 312 MB</span></div>
                <div><span class="text-warning">●</span> worker-queue <span class="float-end text-warning">restarting</span></div>
                <div><span class="text-danger">●</span> legacy-cron <span class="float-end text-danger">exited (1)</span></div>
                <div><span class="text-success">●</span> nginx-proxy <span class="float-end text-muted">CPU 0.1% · 14 MB</span></div>
                <div class="mt-3 text-primary">$ docker image prune -a</div>
                <div class="text-success">Total reclaimed space: 1.28 GB</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>

    <!-- KPI animés -->
    <section id="kpis" class="container py-5">
      <div class="row g-3">
        <div v-for="k in kpis" :key="k.key" class="col-12 col-md-4">
          <div class="dw-card p-4 text-center kpi-land h-100" :class="`kpi-${k.color}`">
            <i class="bi fs-2 d-block mb-2" :class="k.icon"></i>
            <div class="display-6 fw-bold tabular">{{ display[k.key].toFixed(k.decimals) }}{{ k.suffix }}</div>
            <div class="text-muted">{{ k.label }}</div>
          </div>
        </div>
      </div>
      <p class="text-center small text-muted mt-3 mb-0">
        <i class="bi me-1" :class="live ? 'bi-broadcast text-success' : 'bi-info-circle'"></i>
        {{ live ? 'Données en direct de votre serveur' : 'Valeurs d\'exemple — connectez-vous pour voir vos données' }}
      </p>
    </section>

    <!-- Features -->
    <section id="features" class="container py-5">
      <div class="text-center mb-5">
        <h2 class="fw-bold">Tout ce qu'il faut pour piloter Docker</h2>
        <p class="text-muted mb-0">Une seule interface, responsive, pensée pour l'exploitation au quotidien.</p>
      </div>
      <div class="row g-3">
        <div v-for="f in features" :key="f.title" class="col-12 col-sm-6 col-lg-4">
          <div class="dw-card p-4 h-100 feature">
            <span class="f-icon mb-3"><i class="bi" :class="f.icon"></i></span>
            <h3 class="h5 fw-semibold">{{ f.title }}</h3>
            <p class="text-muted mb-0">{{ f.text }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- CTA final -->
    <section id="cta" class="container py-5">
      <div class="dw-card cta p-4 p-md-5 text-center">
        <h2 class="fw-bold mb-2">Prêt à reprendre le contrôle de vos containers ?</h2>
        <p class="text-muted mb-4">Un <code>docker compose up -d</code> et votre tableau de bord est en ligne.</p>
        <RouterLink to="/dashboard" class="btn btn-primary btn-lg px-4">
          <i class="bi bi-rocket-takeoff me-2"></i>Accéder au dashboard
        </RouterLink>
      </div>
    </section>

    <footer class="border-top py-4 mt-4">
      <div class="container d-flex flex-column flex-md-row justify-content-between align-items-center gap-2 small text-muted">
        <span><i class="bi bi-box-seam text-primary me-1"></i> DockerWatch © {{ year }}</span>
        <span>Vue 3 · Bootstrap 5 · Express · dockerode</span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.hero { position: relative; overflow: hidden; border-bottom: 1px solid var(--dw-border); }
.hero-glow {
  position: absolute; inset: -40% -10% auto auto; width: 70vw; height: 70vw; max-width: 900px; max-height: 900px;
  background: radial-gradient(circle, rgba(34, 211, 238, 0.16), rgba(34, 197, 94, 0.06) 45%, transparent 70%);
  pointer-events: none;
}
.grad { background: linear-gradient(90deg, var(--dw-primary), var(--dw-success)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.terminal { max-width: 520px; }
.term-bar { display: flex; align-items: center; gap: 6px; padding: 0.6rem 0.9rem; border-bottom: 1px solid var(--dw-border); }
.term-bar span { width: 10px; height: 10px; border-radius: 50%; }
.term-bar span:nth-child(1) { background: #ef4444; }
.term-bar span:nth-child(2) { background: #f59e0b; }
.term-bar span:nth-child(3) { background: #22c55e; }
.terminal .font-mono > div { padding: 2px 0; }

.kpi-land { transition: transform 150ms ease; }
.kpi-land:hover { transform: translateY(-3px); }
.kpi-primary i { color: var(--dw-primary); }
.kpi-success i { color: var(--dw-success); }
.kpi-warning i { color: var(--dw-warning); }

.feature { transition: transform 150ms ease, border-color 150ms ease; }
.feature:hover { transform: translateY(-3px); border-color: rgba(34, 211, 238, 0.4); }
.f-icon {
  width: 2.75rem; height: 2.75rem; border-radius: 0.75rem; display: inline-flex; align-items: center; justify-content: center;
  font-size: 1.3rem; color: var(--dw-primary); background: rgba(34, 211, 238, 0.12);
}
.cta { background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), rgba(34, 197, 94, 0.06)), var(--dw-card); }
code { color: var(--dw-primary); }
</style>
