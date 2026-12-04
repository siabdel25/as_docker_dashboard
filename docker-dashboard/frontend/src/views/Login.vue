<script setup>
/**
 * Connexion simple : saisie du token API, vérifié via /api/health.
 */
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, setToken, clearToken } from '@/services/api';

const route = useRoute();
const router = useRouter();
const token = ref('');
const show = ref(false);
const loading = ref(false);
const error = ref('');

async function submit() {
  if (!token.value.trim()) return;
  loading.value = true;
  error.value = '';
  setToken(token.value.trim());
  try {
    await api.health();
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : '/dashboard';
    router.replace(redirect);
  } catch (e) {
    clearToken();
    error.value = e.status === 401 ? 'Token invalide.' : e.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="min-vh-100 d-flex align-items-center justify-content-center p-3">
    <div class="dw-card p-4 p-md-5 w-100" style="max-width: 420px">
      <RouterLink to="/" class="d-inline-flex align-items-center gap-2 fw-bold text-decoration-none mb-4" style="color: var(--dw-text)">
        <i class="bi bi-box-seam text-primary fs-4"></i> <span>Docker<span class="text-primary">Watch</span></span>
      </RouterLink>
      <h1 class="h4 fw-bold mb-1">Connexion</h1>
      <p class="text-muted small mb-4">Saisissez le token API défini dans la variable <code>API_TOKEN</code> du serveur.</p>
      <form @submit.prevent="submit">
        <label for="token" class="form-label small">Token API</label>
        <div class="input-group mb-3">
          <input
            id="token" v-model="token" :type="show ? 'text' : 'password'" class="form-control"
            autocomplete="current-password" placeholder="••••••••" required autofocus
          />
          <button type="button" class="btn btn-ghost" :aria-label="show ? 'Masquer' : 'Afficher'" @click="show = !show">
            <i class="bi" :class="show ? 'bi-eye-slash' : 'bi-eye'"></i>
          </button>
        </div>
        <div v-if="error" class="alert alert-danger py-2 small" role="alert"><i class="bi bi-x-octagon me-1"></i>{{ error }}</div>
        <button type="submit" class="btn btn-primary w-100" :disabled="loading">
          <span v-if="loading" class="spinner-border spinner-border-sm me-2"></span>Se connecter
        </button>
      </form>
    </div>
  </main>
</template>

<style scoped>
code { color: var(--dw-primary); }
.alert-danger { background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.3); color: #fca5a5; }
</style>
