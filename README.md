# as_docker_dashboard — DockerWatch

Dashboard **self-hosted** pour surveiller et piloter Docker sur un serveur :
containers (état, health, uptime, CPU, RAM, I/O disque, ports, chemin d'origine, description),
images, alertes de pannes, logs, actions **start / stop / restart / down** et **prune**
(images dangling, images inutilisées, volumes, cache de build) pour libérer de l'espace disque.

**Stack** : Vue 3 · Vite · Bootstrap 5 · Pinia · Chart.js — Node.js 20 · Express · dockerode — Docker Compose + nginx

## Contenu du dépôt

| Chemin | Description |
|---|---|
| [`docker-dashboard/`](docker-dashboard/) | Code source de l'application (backend + frontend + compose) |
| [`docker-dashboard/README.md`](docker-dashboard/README.md) | Documentation complète : variables d'env, endpoints, sécurité |
| [`docker-dashboard/DEPLOY.md`](docker-dashboard/DEPLOY.md) | Guide de déploiement sur un VPS Hostinger (DNS, Compose, nginx, HTTPS) |
| [`docker-dashboard/sauvegarde_vps_salawat.md`](docker-dashboard/sauvegarde_vps_salawat.md) | Sauvegarde de la base de prod du VPS K2 (cron, déplacement, vérifications) |
| `📋 Cahier des charges + Prompt Claude Code.md` | Cahier des charges du projet |
| `PROMPT.md` | Prompt de génération |

## Démarrage rapide

```bash
cd docker-dashboard
cp .env.example .env
sed -i "s/^API_TOKEN=.*/API_TOKEN=$(openssl rand -hex 32)/" .env
sed -i "s/^DOCKER_GID=.*/DOCKER_GID=$(getent group docker | cut -d: -f3)/" .env

docker compose up -d --build
```

Ouvrir `http://localhost:8080` (ou le `FRONTEND_PORT` choisi), cliquer sur **Dashboard** puis saisir la valeur de `API_TOKEN`.

### Développement

```bash
cd docker-dashboard/backend  && npm install && npm run dev   # API  → :3000
cd docker-dashboard/frontend && npm install && npm run dev   # SPA  → :8080 (proxy /api)
```

## Fonctionnalités

- Landing page responsive + dashboard sombre (KPI, graphiques CPU/RAM et états, alertes)
- Tableau des containers : tri, recherche, filtre, pagination, actions avec confirmation
- Tableau des images : suppression, prune dangling / all / volumes / build cache, avec affichage de l'espace libéré
- Logs en modale avec suivi en direct
- Authentification par token Bearer et polling toutes les 3 s

> ⚠️ L'accès au socket Docker équivaut à un accès root sur l'hôte : ne pas exposer l'application publiquement sans HTTPS et authentification en amont.
