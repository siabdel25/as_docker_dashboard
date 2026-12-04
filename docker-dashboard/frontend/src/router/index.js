import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from '@/services/api';

const routes = [
  { path: '/', name: 'landing', component: () => import('@/views/Landing.vue') },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/Dashboard.vue'),
    meta: { requiresAuth: true },
  },
  { path: '/login', name: 'login', component: () => import('@/views/Login.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash, behavior: 'smooth', top: 72 };
    return { top: 0 };
  },
});

// Pas de token → page de connexion
router.beforeEach((to) => {
  if (to.meta.requiresAuth && !getToken()) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  return true;
});

export default router;
