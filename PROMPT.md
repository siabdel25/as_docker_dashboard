Tu vas construire une application complète appelée "DockerWatch" en respectant
strictement le cahier des charges ci-dessous. Travaille par étapes, crée tous
les fichiers, et à la fin fournis un README + docker-compose fonctionnel.

## 🎯 Objectif
SPA Vue 3 + Bootstrap 5 avec :
- une landing page de présentation (/)
- un dashboard pro responsive (/dashboard) pour surveiller et piloter Docker

## 🧱 Stack imposée
Frontend : Vue 3 (Composition API, <script setup>), Vite, Bootstrap 5,
Bootstrap Icons, Pinia, Vue Router, Axios, Chart.js + vue-chartjs.
Backend : Node.js 20, Express, dockerode, dotenv, cors, express-rate-limit.
Déploiement : Docker Compose (frontend build servi par nginx, backend node).

## 📁 Structure à créer
docker-dashboard/
├── README.md
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── package.json
│   ├── server.js
│   ├── Dockerfile
│   ├── routes/
│   │   ├── system.js
│   │   ├── containers.js
│   │   └── images.js
│   ├── services/docker.js
│   └── middlewares/auth.js
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    ├── Dockerfile
    ├── nginx.conf
    └── src/
        ├── main.js
        ├── App.vue
        ├── router/index.js
        ├── services/api.js
        ├── stores/docker.js
        ├── assets/main.css
        ├── views/
        │   ├── Landing.vue
        │   └── Dashboard.vue
        └── components/
            ├── NavBar.vue
            ├── KpiCard.vue
            ├── CpuRamChart.vue
            ├── ContainersTable.vue
            ├── ImagesTable.vue
            ├── AlertsPanel.vue
            ├── LogsModal.vue
            └── ConfirmModal.vue

## 🔌 Backend — endpoints à implémenter
Auth : Authorization: Bearer <API_TOKEN> (variable d'env).
Réponse standard : { ok: true, data } ou { ok: false, error }.

- GET  /api/health                      → { daemon: info, version }
- GET  /api/system                      → CPU/RAM de l'hôte (os module) + df -h
- GET  /api/containers                  → liste + stats temps réel
      Utilise dockerode listContainers({all:true}) puis stats one-shot
      pour chaque container running. Calcule CPU% et MEM% comme docker CLI.
      Inclut : name, id, image, state, status, health, startedAt, uptimeSec,
      cpuPct, memUsage, memLimit, memPct, netIO, blockRead, blockWrite,
      ports, labels (dont origin.path + description), exitCode.
- GET  /api/containers/:id/logs?tail=200 → string logs
- POST /api/containers/:id/start
- POST /api/containers/:id/stop
- POST /api/containers/:id/restart
- DELETE /api/containers/:id?force=true  → "down" (supprime)
- GET  /api/images                       → liste avec taille formatée + dangling
- DELETE /api/images/:id                 → suppression (409 si utilisée)
- POST /api/images/prune                 → body { all: bool } → SpaceReclaimed
- POST /api/volumes/prune
- POST /api/builders/prune

Le middleware auth.js renvoie 401 si le Bearer ne correspond pas à API_TOKEN.

## 🎨 Frontend — Landing.vue
Sections : Navbar sticky, Hero (titre + CTA vers /dashboard), 3 KPI cards
animées (containers suivis, uptime 99.9%, MB libérables), 6 feature cards
(Suivi temps réel, Alertes pannes, Start/Stop, Prune disque, CPU/RAM/DD, Logs),
CTA final, Footer. Thème dark (bg #0b1220, accents cyan/vert), Bootstrap utility
classes + petites classes CSS custom. 100% responsive.

## 🎨 Frontend — Dashboard.vue
1. Topbar : titre, badge "API connectée" (vert) / "Déconnectée" (rouge),
   dernière MAJ, bouton Rafraîchir, bouton "Prune global", bouton Déconnexion.
2. Grille de 6 KPI cards : Containers running, Stopped, Errors (rouge),
   CPU moyen, RAM utilisée, Disque Docker.
3. 2 graphiques côte à côte : Line (CPU% + RAM% sur 30 points, buffer local,
   rafraîchi à chaque poll) et Doughnut (répartition états).
4. AlertsPanel : liste des containers en erreur (exited!=0, unhealthy,
   restarting) avec boutons "Logs" et "Redémarrer".
5. ContainersTable : colonnes Nom / Image / ID court / Statut (badge coloré) /
   Health / Uptime / CPU% / RAM (usage/limit) / Disk I/O / Path origine /
   Description / Ports / Actions (Start, Stop, Restart, Down, Logs).
   Tri par colonne, recherche, pagination (10/25/50), confirmation modale
   pour Stop et Down.
6. ImagesTable : Repository:Tag / ID / Taille / Créée / Dangling /
   Actions (Supprimer). Barre d'actions : "Prune dangling",
   "Prune all unused" (-a, avec confirmation), "Prune volumes",
   "Prune build cache". Affiche "X MB libérés" après chaque prune.
7. Polling global : setInterval 3s sur /api/containers + /api/system.
   Nettoyer l'interval dans onUnmounted.
8. Toasts Bootstrap pour succès/erreurs de chaque action (composable useToast).
9. Skeleton loaders sur premier chargement.

## 🎨 Design system
- Thème sombre par défaut. Palette :
  bg #0b1220, card #131c2e, border #1f2a44, texte #e6edf7, muted #8b9bb4,
  primary #22d3ee (cyan), success #22c55e, warning #f59e0b, danger #ef4444.
- Boutons ronds (border-radius .6rem), ombres douces, transitions 150ms.
- Tableaux avec hover row, entêtes sticky, scroll horizontal mobile.
- Badges statut : success / secondary / danger / warning / info.

## 🔐 Sécurité
- Backend lit API_TOKEN depuis .env.
- Frontend : token stocké dans localStorage, ajouté à chaque requête
  via interceptor axios. Page de "connexion" simple (input token) si 401.
- Socket Docker monté en lecture/écriture côté backend uniquement via dockerode.
- CORS limité à FRONTEND_ORIGIN.

## 🐳 docker-compose.yml
Services :
- backend : build ./backend, volumes: /var/run/docker.sock:/var/run/docker.sock:ro
  (ro, on n'a pas besoin d'écrire le socket, dockerode appelle l'API),
  port 3000, env API_TOKEN + FRONTEND_ORIGIN.
- frontend : build ./frontend (multi-stage node build → nginx),
  port 8080, dépend de backend, proxy /api → backend:3000 via nginx.conf.

## ✅ Livrables finaux
1. Tous les fichiers créés et fonctionnels (npm install + npm run dev doit marcher
   pour front et back séparément, ET docker compose up pour le tout).
2. README.md : description, prérequis, variables d'env, lancement dev,
   lancement prod (compose), capture d'écran textuelle des endpoints.
3. .env.example avec API_TOKEN=change-me et FRONTEND_ORIGIN=http://localhost:8080.
4. Code commenté, pas de console.log oubliés en prod, gestion d'erreurs propre.

## 🚦 Ordre d'exécution recommandé
1. Initialise les deux projets (backend/, frontend/) + package.json.
2. Backend : services/docker.js (helpers stats CPU/RAM), middlewares/auth.js,
   routes, server.js. Teste avec curl mentalement.
3. Frontend : main.js, router, api.js (axios + interceptor), store Pinia.
4. Landing.vue puis Dashboard.vue + composants un par un.
5. docker-compose + Dockerfiles + nginx.conf.
6. README + .env.example.

Commence maintenant. À chaque étape, montre les commandes shell à exécuter
(npm init, npm i …) et crée réellement les fichiers avec leur contenu complet.
Ne me demande pas de confirmation, exécute tout d'un bloc jusqu'aux livrables.