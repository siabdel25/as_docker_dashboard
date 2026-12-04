/**
 * Client HTTP : axios + interceptors (token Bearer, gestion 401, déballage {ok,data}).
 */
import axios from 'axios';

const TOKEN_KEY = 'dockerwatch.token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}
export function setToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* stockage indisponible (navigation privée) */
  }
}
export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
});

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (res) => res.data?.data,
  (err) => {
    const status = err.response?.status ?? 0;
    const message = err.response?.data?.error || (status === 0 ? 'API injoignable' : err.message);
    if (status === 401) {
      clearToken();
      // Redirection vers la connexion (hors page de login elle-même)
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      }
    }
    const e = new Error(message);
    e.status = status;
    return Promise.reject(e);
  },
);

/** Endpoints de l'API DockerWatch. */
export const api = {
  health: () => http.get('/health'),
  system: () => http.get('/system'),

  containers: () => http.get('/containers'),
  logs: (id, tail = 200) => http.get(`/containers/${encodeURIComponent(id)}/logs`, { params: { tail } }),
  start: (id) => http.post(`/containers/${encodeURIComponent(id)}/start`),
  stop: (id) => http.post(`/containers/${encodeURIComponent(id)}/stop`),
  restart: (id) => http.post(`/containers/${encodeURIComponent(id)}/restart`),
  down: (id, force = true) => http.delete(`/containers/${encodeURIComponent(id)}`, { params: { force } }),

  images: () => http.get('/images'),
  removeImage: (id) => http.delete(`/images/${encodeURIComponent(id)}`),
  pruneImages: (all = false) => http.post('/images/prune', { all }),
  pruneVolumes: (all = false) => http.post('/volumes/prune', { all }),
  pruneBuilders: () => http.post('/builders/prune'),
};
