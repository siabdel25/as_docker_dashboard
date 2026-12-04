# 📋 Cahier des charges + Prompt Claude Code

## Application SPA — Docker Monitoring Dashboard (Vue.js / Bootstrap)

---

# PARTIE 1 — CAHIER DES CHARGES

## 1. Contexte & objectifs

Créer une **Single Page Application** (SPA) composée de :
1. Une **landing page** marketing/présentation du produit.
2. Un **dashboard professionnel** permettant de superviser en temps réel l'activité Docker d'un serveur.

Le dashboard doit donner une vue d'ensemble (CPU, RAM, disque, statut) et permettre des actions de gestion (start/stop, up/down) et de nettoyage (prune) pour libérer de l'espace.

**Objectif business** : pilotage opérationnel rapide, gain d'espace disque, détection immédiate des pannes.

---

## 2. Périmètre

### Inclus
- Landing page responsive (hero, features, stats, CTA).
- Dashboard responsive avec 3 sections :
  - **Overview** (KPI cards + graphiques)
  - **Containers** (liste + actions)
  - **Images** (liste + actions prune)
- Connexion à l'API Docker Engine (via backend proxy).
- Polling temps réel (toutes les 3–5 s) ou WebSocket.
- Authentification simple (token / mot de passe).

### Exclus (V1)
- Multi-serveurs (une seule instance Docker par déploiement).
- Gestion des utilisateurs avancée (RBAC complet).
- Notifications email/Slack.
- Historique long terme (base de données).

---

## 3. Personas & cas d'usage

| Persona       | Cas d'usage                                                  |
| ------------- | ------------------------------------------------------------ |
| DevOps        | Voir l'état des containers, redémarrer un service en panne   |
| Admin serveur | Voir l'occupation CPU/RAM/DD, purger les images orphelines   |
| Développeur   | Identifier un container par image/path/description, consulter ses logs |

**User stories clés**
- En tant qu'admin, je veux voir d'un coup d'œil **combien de containers tournent / sont arrêtés / sont en erreur**.
- En tant que DevOps, je veux **démarrer/arrêter/redémarrer** un container en 1 clic.
- En tant qu'admin, je veux **pruner les images inutilisées** pour libérer du disque.
- En tant que DevOps, je veux **identifier un container** par son nom, image, chemin d'origine (labels), description.
- En tant qu'admin, je veux **être alerté visuellement** quand un container est en panne (`exited`, `unhealthy`, `restarting`).

---

## 4. Architecture technique

```
┌────────────────────────────────────────┐
│  Frontend SPA (Vue 3 + Vite + BS5)     │
│  - Landing (/), Dashboard (/dashboard) │
│  - Pinia store, Axios, Chart.js        │
└───────────────┬────────────────────────┘
                │ REST (JSON) + polling 3s
┌───────────────▼────────────────────────┐
│  Backend Node.js (Express)             │
│  - Proxy sécurisé vers Docker Engine   │
│  - Auth token (Bearer)                 │
│  - Endpoints /api/*                    │
└───────────────┬────────────────────────┘
                │ Unix socket /var/run/docker.sock
┌───────────────▼────────────────────────┐
│  Docker Engine (serveur hôte)          │
└────────────────────────────────────────┘
```

### Stack imposée
- **Frontend** : Vue 3 (Composition API, `<script setup>`), Vite, Bootstrap 5, Bootstrap Icons, Pinia, Vue Router, Axios, Chart.js (via `vue-chartjs`).
- **Backend** : Node.js 20+, Express, `dockerode`, `dotenv`, `cors`.
- **Sécurité** : Bearer token simple (variable d'env), pas d'exposition directe du socket Docker.
- **Déploiement** : Docker Compose fourni.

---

## 5. Fonctionnalités détaillées

### 5.1 Landing page (`/`)

| Élément   | Détail                                                       |
| --------- | ------------------------------------------------------------ |
| Navbar    | Logo "DockerWatch" + liens (Features, Dashboard, GitHub)     |
| Hero      | Titre, sous-titre, CTA "Ouvrir le dashboard"                 |
| Stats     | 3–4 cards animées (containers monitorés, uptime, MB libérés, alertes) — valeurs fictives ou lues via API |
| Features  | Grid 6 cards : Suivi temps réel, Alertes pannes, Start/Stop, Prune disque, CPU/RAM/DD, Logs |
| CTA final | Bouton vers `/dashboard`                                     |
| Footer    | Mentions, version, copyright                                 |

### 5.2 Dashboard (`/dashboard`)

#### a) Barre supérieure
- Titre "Dashboard", timestamp dernière MAJ, indicateur connexion API (badge vert/rouge).
- Boutons : `Rafraîchir`, `Prune global`, `Déconnexion`.
- Filtre global (input recherche).

#### b) KPI Cards (5)
1. **Containers actifs** (running / total) + tendance
2. **Containers arrêtés**
3. **Containers en erreur** (exited, unhealthy, restarting) — couleur rouge, clignotant
4. **CPU moyen %**
5. **RAM utilisée / totale**
6. **Disque Docker utilisé / total** (bonus)

#### c) Graphiques
- **Line chart** : CPU % et RAM % des 30 dernières secondes (buffer local).
- **Doughnut** : répartition containers (running / stopped / exited / unhealthy).

#### d) Table Containers

Colonnes :

| Colonne               | Source                                                       |
| --------------------- | ------------------------------------------------------------ |
| Nom                   | `Names[0]`                                                   |
| Image                 | `Image`                                                      |
| ID court              | `Id[:12]`                                                    |
| Statut                | `State` + `Status` (badge coloré)                            |
| Health                | `State.Health.Status` si dispo                               |
| Uptime                | `State.StartedAt` → durée                                    |
| CPU %                 | `docker stats` — calcul                                      |
| RAM (usage / limit)   | `docker stats`                                               |
| Disk I/O (Read/Write) | `docker stats`                                               |
| Path d'origine        | label `com.docker.compose.project.working_dir` ou `origin.path` |
| Description           | label `description` ou fallback                              |
| Ports                 | `Ports` mapping                                              |
| Actions               | Start / Stop / Restart / Down (supprimer) / Logs             |

- **Lignes en erreur surlignées en rouge pâle** + icône ⚠.
- **Tri** par colonne, **recherche** par nom/image/description.
- **Pagination** (10/25/50 par page).
- **Bouton Start/Stop** : toggle selon `State`. Confirmation modale pour `stop` et `down`.

#### e) Table Images

| Colonne         | Source                            |
| --------------- | --------------------------------- |
| Repository:Tag  | `RepoTags`                        |
| ID              | `Id[:12]`                         |
| Taille          | `Size` (formaté MB/GB)            |
| Créée           | `Created` (date lisible)          |
| Dangling        | `dangling` (badge)                |
| Containers liés | count                             |
| Actions         | Supprimer image (si non utilisée) |

- **Boutons prune** :
  - `Prune dangling images` → `POST /api/images/prune`
  - `Prune all unused` (`-a`) avec confirmation
  - `Prune volumes` (bonus)
  - `Prune build cache` (bonus)
- **Affichage du gain** : avant/après + espace libéré (retour `SpaceReclaimed`).

#### f) Panneau Pannes / Alertes
- Liste des containers en état `exited != 0`, `unhealthy`, `restarting`.
- Message clair : nom, code de sortie, heure, bouton "Voir logs", bouton "Redémarrer".

#### g) Modale Logs
- Affichage `tail=200` lignes, monospace, scroll, bouton copier.

---

## 6. Contrat API backend (à créer)

| Méthode | Route                               | Description                                  |
| ------- | ----------------------------------- | -------------------------------------------- |
| GET     | `/api/health`                       | Ping API + info daemon                       |
| GET     | `/api/system`                       | Info système (CPU, RAM, disk usage via `df`) |
| GET     | `/api/containers`                   | Liste + stats CPU/RAM/IO                     |
| GET     | `/api/containers/:id/logs?tail=200` | Logs                                         |
| POST    | `/api/containers/:id/start`         | Démarrer                                     |
| POST    | `/api/containers/:id/stop`          | Arrêter                                      |
| POST    | `/api/containers/:id/restart`       | Redémarrer                                   |
| DELETE  | `/api/containers/:id`               | Down (force optionnel)                       |
| GET     | `/api/images`                       | Liste images                                 |
| DELETE  | `/api/images/:id`                   | Supprimer image                              |
| POST    | `/api/images/prune?all=true\|false` | Prune images                                 |
| POST    | `/api/volumes/prune`                | Prune volumes                                |
| POST    | `/api/builders/prune`               | Prune build cache                            |

Toutes les routes protégées par `Authorization: Bearer <TOKEN>`.

Format réponse : `{ ok: true, data: ... }` ou `{ ok: false, error: "..." }`.

---

## 7. UI/UX — Exigences

- **Responsive** : mobile-first, tableaux scrollables horizontalement < 768 px, cards en colonne.
- **Thème** : dark par défaut (compatible Docker), possibilité light via toggle (bonus).
- **Couleurs statut** :
  - running = `success`, exited = `secondary`, unhealthy/error = `danger`, restarting = `warning`, paused = `info`.
- **Feedback** : toasts Bootstrap pour succès/erreur de chaque action.
- **Loading** : skeletons sur les tables au premier chargement.
- **Accessibilité** : contrastes AA, `aria-label` sur boutons icônes.

---

## 8. Sécurité

- Backend **jamais** exposé sans token.
- Socket Docker monté en lecture seule côté backend, sauf pour actions (groupe `docker`).
- CORS restreint à l'origine du frontend.
- Rate limiting basique (`express-rate-limit`).
- Pas de secrets dans le frontend.

---

## 9. Livrables attendus

```
/docker-dashboard
├── README.md
├── docker-compose.yml
├── .env.example
├── /backend
│   ├── package.json
│   ├── server.js
│   ├── /routes
│   ├── /services (docker.js)
│   └── /middlewares (auth.js)
└── /frontend
    ├── package.json
    ├── vite.config.js
    ├── index.html
    ├── /src
    │   ├── main.js
    │   ├── App.vue
    │   ├── /router
    │   ├── /stores (docker.js)
    │   ├── /services (api.js)
    │   ├── /views (Landing.vue, Dashboard.vue)
    │   ├── /components
    │   │   ├── KpiCard.vue
    │   │   ├── ContainersTable.vue
    │   │   ├── ImagesTable.vue
    │   │   ├── AlertsPanel.vue
    │   │   ├── LogsModal.vue
    │   │   ├── CpuRamChart.vue
    │   │   └── ConfirmModal.vue
    │   └── /assets
```

---

## 10. Critères d'acceptation

- ✅ Landing page s'affiche correctement sur mobile / tablette / desktop.
- ✅ Dashboard charge les containers et images en < 2 s.
- ✅ Le polling met à jour les KPI toutes les 3 s sans clignotement.
- ✅ Start/Stop/Restart mettent à jour l'UI avec toast de succès.
- ✅ Prune affiche l'espace libéré (`SpaceReclaimed` formaté).
- ✅ Un container en `exited` apparaît en rouge et dans le panneau Alertes.
- ✅ Aucune action possible sans token valide (401 sinon).
- ✅ `docker-compose up` démarre tout et l'app est accessible.

---

# PARTIE 2 — PROMPT POUR CLAUDE CODE

> À coller tel quel dans Claude Code (ou Claude Code CLI) à la racine d'un dossier vide.

---

```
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
```

---

## 🧭 Conseils d'utilisation

1. Place-toi dans un dossier vide : `mkdir docker-dashboard && cd docker-dashboard`.
2. Lance `claude` (ou `claude code`) et colle le **prompt ci-dessus**.
3. Vérifie que le `backend` a bien accès à `/var/run/docker.sock` (utilisateur dans le groupe `docker`).
4. Teste d'abord en dev (`npm run dev` sur les deux projets), puis en prod (`docker compose up --build`).

Souhaites-tu que je te génère aussi **un mock backend** (données factices) pour pouvoir développer l'UI sans Docker à disposition ?