# 🐳 DockerWatch

Dashboard **self-hosted** pour surveiller et piloter le démon Docker d'un serveur :
containers (état, health, uptime, CPU, RAM, I/O disque, ports, chemin d'origine, description),
images (taille, dangling, utilisation), alertes de pannes, logs, actions **start / stop / restart / down**
et **prune** (images dangling, images inutilisées, volumes, cache de build).

- **Frontend** : Vue 3 (`<script setup>`), Vite, Bootstrap 5, Bootstrap Icons, Pinia, Vue Router, Axios, Chart.js + vue-chartjs
- **Backend** : Node.js 20, Express, dockerode, dotenv, cors, express-rate-limit
- **Déploiement** : Docker Compose (build Vite servi par nginx + API Node)

```
docker-dashboard/
├── docker-compose.yml   .env.example   README.md
├── backend/   server.js · routes/{system,containers,images}.js · services/docker.js · middlewares/auth.js
└── frontend/  src/{views,components,stores,services,router,composables,utils,assets} · nginx.conf
```

---

## Prérequis

| Outil | Version |
|---|---|
| Docker Engine | ≥ 24 (API ≥ 1.42 pour le prune des volumes nommés) |
| Docker Compose | v2 (`docker compose`) |
| Node.js (dev uniquement) | ≥ 20 |

L'utilisateur qui lance le backend en dev doit pouvoir lire `/var/run/docker.sock` (groupe `docker`).

## Variables d'environnement

Copier `.env.example` en `.env` à la racine :

| Variable | Défaut | Rôle |
|---|---|---|
| `API_TOKEN` | `change-me` | Token Bearer exigé par l'API. **À changer** : `openssl rand -hex 32` |
| `FRONTEND_ORIGIN` | `http://localhost:8080` | Origine autorisée par CORS (plusieurs possibles, séparées par des virgules) |
| `DOCKER_GID` | `999` | GID du groupe `docker` de l'hôte : `getent group docker \| cut -d: -f3` |
| `FRONTEND_PORT` | `8080` | Port publié du frontend |
| `BACKEND_PORT` | `3000` | Port du backend publié sur `127.0.0.1` uniquement |
| `PORT` (backend, dev) | `3000` | Port d'écoute de l'API |
| `VITE_API_TARGET` (front, dev) | `http://localhost:3000` | Cible du proxy `/api` de Vite |

## Lancement en production (Compose)

```bash
cp .env.example .env
sed -i "s/^API_TOKEN=.*/API_TOKEN=$(openssl rand -hex 32)/" .env
sed -i "s/^DOCKER_GID=.*/DOCKER_GID=$(getent group docker | cut -d: -f3)/" .env

docker compose up -d --build
docker compose ps
```

Ouvrir `http://localhost:8080` → **Dashboard** → saisir la valeur de `API_TOKEN`.

nginx sert la SPA et proxifie `/api` vers `backend:3000`. Le navigateur reste donc sur la même origine.
Le backend tourne en utilisateur non-root, avec un système de fichiers en lecture seule et `no-new-privileges`.

> 🌐 **Déploiement sur un VPS public (DNS, HTTPS, nginx)** : voir [DEPLOY.md](DEPLOY.md).

## Lancement en développement

```bash
# Terminal 1 — API (lit backend/.env puis ../.env)
cd backend
npm install
npm run dev            # http://localhost:3000

# Terminal 2 — SPA (proxy /api → localhost:3000)
cd frontend
npm install
npm run dev            # http://localhost:8080
```

Build de production du front : `npm run build` (sortie dans `frontend/dist`).

## Endpoints

Toutes les routes `/api/*` exigent `Authorization: Bearer <API_TOKEN>`.
Réponse : `{ "ok": true, "data": … }` ou `{ "ok": false, "error": "…" }`.

| Méthode | Route | Description |
|---|---|---|
| GET | `/api/health` | Infos démon (`daemon`) + `version` |
| GET | `/api/system` | CPU/RAM de l'hôte, `df` (disques), usage disque Docker (`docker system df`, cache 30 s) |
| GET | `/api/containers` | Liste complète + stats temps réel |
| GET | `/api/containers/:id/logs?tail=200` | Logs (stdout + stderr, horodatés) |
| POST | `/api/containers/:id/start` | Démarrer (up) |
| POST | `/api/containers/:id/stop` | Arrêter (timeout 10 s) |
| POST | `/api/containers/:id/restart` | Redémarrer |
| DELETE | `/api/containers/:id?force=true` | **Down** : supprime le container (volumes nommés conservés) |
| GET | `/api/images` | Images + taille formatée, `dangling`, nb de containers utilisateurs |
| DELETE | `/api/images/:id` | Supprimer une image (**409** si utilisée) |
| POST | `/api/images/prune` | `{ "all": false }` = dangling · `{ "all": true }` = `prune -a` |
| POST | `/api/volumes/prune` | Volumes anonymes inutilisés (`{ "all": true }` = aussi les nommés) |
| POST | `/api/builders/prune` | Cache de build |
| GET | `/healthz` | Sonde de vie (sans auth) |

### Aperçu textuel

```text
$ curl -s localhost:8080/api/health
{"ok":false,"error":"Non autorisé"}                                     # HTTP 401

$ curl -s -H "Authorization: Bearer $API_TOKEN" localhost:8080/api/health
{"ok":true,"data":{"daemon":{"name":"srv-01","os":"Debian GNU/Linux 13","cpus":16,"containers":82,
 "running":39,"stopped":43,"images":65,...},"version":{"docker":"29.1","api":"1.52"}}}

$ curl -s -H "Authorization: Bearer $API_TOKEN" localhost:8080/api/containers | jq '.data[0]'
{
  "id": "6c8bed117102…", "shortId": "6c8bed117102", "name": "agentfactory-db-1",
  "image": "pgvector/pgvector:0.8.0-pg16", "state": "running", "status": "Up 49 minutes (healthy)",
  "health": "healthy", "startedAt": "2026-12-04T07:28:11Z", "uptimeSec": 2940, "exitCode": 0,
  "cpuPct": 1.8, "memUsage": 36280320, "memLimit": 25126096896, "memPct": 0.14,
  "netIO": { "rx": 10240, "tx": 2048, "human": "10.0 KB / 2.0 KB" },
  "blockRead": 26003456, "blockWrite": 303104,
  "ports": [{ "ip": "0.0.0.0", "privatePort": 5432, "publicPort": 5433, "type": "tcp" }],
  "originPath": "/srv/projects/agentfactory", "description": "Base PostgreSQL + pgvector",
  "labels": { "com.docker.compose.project": "agentfactory", "...": "..." }
}

$ curl -s -X POST -H "Authorization: Bearer $API_TOKEN" -H 'Content-Type: application/json' \
       -d '{"all":false}' localhost:8080/api/images/prune
{"ok":true,"data":{"deleted":[…],"spaceReclaimed":392167424,"spaceReclaimedHuman":"374.0 MB"}}

$ curl -s -X DELETE -H "Authorization: Bearer $API_TOKEN" localhost:8080/api/images/postgres:16
{"ok":false,"error":"conflict: unable to remove repository reference … is using its referenced image"}   # HTTP 409
```

## Chemin d'origine & description d'un container

Le dashboard lit ces labels (par ordre de priorité) :

| Champ | Labels |
|---|---|
| Path origine | `origin.path` → `com.docker.compose.project.working_dir` (renseigné automatiquement par Compose) |
| Description | `description` → `org.opencontainers.image.description` → `org.opencontainers.image.title` |

```yaml
services:
  api:
    labels:
      origin.path: "/srv/projects/mon-api"
      description: "API REST de facturation"
```

## Calcul des métriques

- **CPU %** : `(Δ cpu container / Δ cpu système) × nb CPUs × 100`, comme `docker stats`. Les stats sont lues en `one-shot`, ce qui est rapide (~0,2 s pour 80 containers). Le delta se calcule donc avec l'échantillon du poll précédent : la valeur est à 0 au tout premier relevé.
- **RAM** : `usage − inactive_file` (cgroup v2) ou `− cache` (cgroup v1), rapportée à `memory_stats.limit`.
- **Disk I/O** : somme de `blkio_stats.io_service_bytes_recursive` (read / write).
- **En panne** : `exited` avec code ≠ 0, `dead`, `restarting`, ou healthcheck `unhealthy` sur un container en cours d'exécution.
- Le polling (3 s) se met en pause quand l'onglet est masqué. La liste des images est rafraîchie toutes les 30 s et après chaque action.

## Sécurité

- ⚠️ L'accès au socket Docker équivaut à un accès **root** sur l'hôte. Utilisez un token long et n'exposez pas le frontend publiquement sans reverse-proxy HTTPS (et idéalement un VPN ou une authentification en amont).
- Le token est comparé en temps constant. Rate-limit : 300 req/min par IP sur `/api`. Les IDs sont validés par regex.
- Le `:ro` sur le socket empêche seulement de remplacer le fichier socket ; les appels à l'API Docker restent possibles, et c'est voulu. Pour restreindre davantage les droits, placez un proxy comme `tecnativa/docker-socket-proxy` devant le backend.
- Le token est stocké dans le `localStorage` du navigateur et envoyé par un intercepteur axios. Toute réponse 401 purge le token et renvoie vers `/login`.
