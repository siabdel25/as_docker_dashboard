# Guide de déploiement — DockerWatch sur un VPS Hostinger

Procédure **réellement exécutée et vérifiée** le 2026-12-04 sur le VPS **K2**
(Hostinger KVM 2, Debian 13, Docker déjà installé) pour publier
`https://docker.dimatlas.com`.

> ⚠️ DockerWatch donne un accès équivalent à **root** sur le serveur qui l'héberge (socket Docker).
> Il ne surveille que les containers **du VPS où il tourne**. Ne l'exposez qu'en HTTPS, avec un token long.

## Architecture déployée

```
Internet ──443──► nginx (hôte K2, certbot) ──► 127.0.0.1:8095 ──► frontend (nginx, SPA + proxy /api)
                                                                       │ réseau Docker interne
                                                                       ▼
                                                              backend (Express) ──► /var/run/docker.sock (ro)
```

| Élément | Valeur (K2) |
|---|---|
| Domaine | `docker.dimatlas.com` (enregistrement DNS `A` → IP du VPS) |
| Sources sur le VPS | `/home/django/apps/dockerwatch` (clone Git) |
| Projet Compose | `dockerwatch` (2 services : `backend`, `frontend`) |
| Ports publiés | `127.0.0.1:8095` (frontend) et `127.0.0.1:3095` (backend), **jamais** sur `0.0.0.0` |
| HTTPS | nginx de l'hôte + certbot (`--nginx`) |
| Autres projets du VPS | non touchés (autres ports, autres noms de projet) |

## 0. Prérequis

- Un VPS Linux avec **Docker ≥ 24** et **Docker Compose v2**, `git`, `nginx`, `certbot` (plugin nginx).
- Un utilisateur SSH **membre du groupe `docker`** (ici `django`). `sudo` n'est nécessaire que pour nginx et certbot (étape 5).
- Le domaine géré chez Hostinger (zone DNS modifiable).
- Le code poussé sur un dépôt Git accessible depuis le VPS (ici public : `github.com/siabdel25/as_docker_dashboard`, branche `main`).

Vérifier ce qui occupe déjà le VPS **avant** de choisir les ports :

```bash
ssh -i ~/.ssh/<cle> django@<IP_VPS>
id                                   # doit afficher le groupe docker
getent group docker                  # noter le GID (989 sur K2)
ss -ltn                              # ports déjà pris (80/443 = nginx hôte, 8000, 8081…)
docker compose ls -a                 # projets Compose existants
ls /etc/nginx/sites-enabled/         # vhosts existants
```

## 1. DNS

Dans la zone DNS du domaine (hPanel → Domaines → DNS) :

```
Type A    Nom: docker    Valeur: <IP publique du VPS>    TTL: 300
```

Contrôle : `getent ahostsv4 docker.dimatlas.com` doit renvoyer l'IP du VPS.

## 2. Récupérer les sources sur le VPS

Convention de K2 : un dossier par application dans `~/apps/`.

```bash
cd ~/apps
git clone https://github.com/siabdel25/as_docker_dashboard.git dockerwatch
cd dockerwatch/docker-dashboard
```

## 3. Configuration (`.env` + surcharge Compose)

### 3.1 `.env` (secret, `chmod 600`, jamais commité)

```bash
umask 077
cat > .env <<EOF
API_TOKEN=$(openssl rand -hex 32)
FRONTEND_ORIGIN=https://docker.dimatlas.com
DOCKER_GID=989
FRONTEND_PORT=8095
BACKEND_PORT=3095
EOF
chmod 600 .env
```

| Variable | Rôle |
|---|---|
| `API_TOKEN` | Token demandé à la connexion du dashboard. Conservez-le dans un gestionnaire de mots de passe |
| `FRONTEND_ORIGIN` | URL publique (CORS), en `https` |
| `DOCKER_GID` | GID du groupe `docker` **de ce VPS** : `getent group docker \| cut -d: -f3` |
| `FRONTEND_PORT` / `BACKEND_PORT` | Ports **libres** sur le VPS (vérifiés à l'étape 0) |

### 3.2 `docker-compose.override.yml` (spécifique au VPS, non versionné)

Le `docker-compose.yml` du dépôt publie le frontend sur toutes les interfaces
(`"${FRONTEND_PORT}:8080"`). Sur un VPS public cela ouvrirait un accès **HTTP direct**
qui contourne le HTTPS. L'override le limite à `127.0.0.1` :

```bash
cat > docker-compose.override.yml <<'EOF'
# Spécifique au VPS : le frontend n'est joignable que par nginx (HTTPS)
services:
  frontend:
    ports: !override
      - "127.0.0.1:8095:8080"
EOF
```

Contrôle : les deux ports doivent apparaître avec `host_ip: 127.0.0.1`.

```bash
docker compose config --quiet && echo CONFIG_OK
docker compose config | grep -B1 -A3 host_ip
```

## 4. Construire et démarrer

```bash
docker compose build
docker compose up -d
docker compose ps          # attendre "healthy" sur les 2 services (~30 s)
```

Tests locaux sur le VPS (avant nginx) :

```bash
TOK=$(grep ^API_TOKEN .env | cut -d= -f2)
curl -s -o /dev/null -w "frontend %{http_code}\n" http://127.0.0.1:8095/             # 200
curl -s -o /dev/null -w "sans token %{http_code}\n" http://127.0.0.1:8095/api/health  # 401
curl -s -H "Authorization: Bearer $TOK" http://127.0.0.1:8095/api/health             # {"ok":true,...}
```

## 5. nginx + HTTPS (nécessite `sudo`)

### 5.1 Fichier vhost

Créez `~/docker.dimatlas.com.nginx` (calqué sur les autres vhosts de K2, certbot ajoute le bloc 443) :

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name docker.dimatlas.com;

    server_tokens off;
    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:8095;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;   # les prunes peuvent être longs
    }
}
```

### 5.2 Activation — **dans cet ordre**

```bash
sudo cp ~/docker.dimatlas.com.nginx /etc/nginx/sites-available/docker.dimatlas.com
ls -la /etc/nginx/sites-available/docker.dimatlas.com      # DOIT exister avant de continuer
sudo ln -s /etc/nginx/sites-available/docker.dimatlas.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d docker.dimatlas.com
```

## 6. Vérification de bout en bout

```bash
curl -s -o /dev/null -w "landing   %{http_code}\n" https://docker.dimatlas.com/            # 200
curl -s -o /dev/null -w "dashboard %{http_code}\n" https://docker.dimatlas.com/dashboard   # 200
curl -s -o /dev/null -w "sans token %{http_code}\n" https://docker.dimatlas.com/api/health # 401
curl -s -m 5 -o /dev/null -w "8095 public %{http_code}\n" http://<IP_VPS>:8095/            # 000 = fermé (attendu)
```

Puis ouvrir `https://docker.dimatlas.com/dashboard` et saisir le token : le dashboard doit
lister **les containers du VPS** (20 sur K2) et DockerWatch lui-même
(`dockerwatch-backend-1`, `dockerwatch-frontend-1`).

## 7. Mise à jour

```bash
cd ~/apps/dockerwatch && git pull
cd docker-dashboard && docker compose up -d --build
```

Changer le token : éditer `.env`, puis `docker compose up -d` (les sessions existantes
reçoivent un 401 et sont renvoyées vers la page de connexion).

## 8. Retour arrière / arrêt

```bash
docker compose stop            # arrêt, rien n'est supprimé
docker compose down            # supprime les containers (les images restent)
git checkout <commit>          # revenir à une version précédente, puis up -d --build
```

Pour désactiver aussi l'accès public : `sudo rm /etc/nginx/sites-enabled/docker.dimatlas.com && sudo nginx -t && sudo systemctl reload nginx`.

## Alternative : Docker Manager de Hostinger (connecteur / hPanel)

Hostinger peut créer le projet depuis un `docker-compose.yml` (`vps_docker_create`).
Cela fonctionne, mais avec des limites constatées :

- Le projet est rangé dans **`/docker/<projet>/`**, dossier lisible **uniquement par root** : pas de sources, pas de `git pull` en SSH.
- Avec un `build.context` en URL Git, la **première création a échoué silencieusement** (action `success` mais aucun container). Il a fallu construire les images en SSH, puis relancer la création. L'action « start » seule ne crée rien si le projet n'existe pas.
- Un projet **supprimé** puis recréé entre en conflit de ports et de noms avec un projet identique ailleurs : supprimer l'ancien d'abord.

C'est pourquoi la procédure retenue est le **clone Git + `docker compose` en SSH** (sections 2 à 4).

## Dépannage (problèmes réellement rencontrés)

| Symptôme | Cause | Solution |
|---|---|---|
| `nginx: open() "/etc/nginx/sites-enabled/docker…" failed (2: No such file)` — `nginx -t` et certbot échouent, **tous** les sites sont impactés | Le lien dans `sites-enabled` a été créé, mais le `cp` vers `sites-available` n'a pas abouti : lien cassé | Refaire le `cp`, vérifier avec `ls -la` que le fichier existe, **sans recréer le lien**, puis `nginx -t` |
| `sudo: a password is required` | L'utilisateur SSH n'a pas de `sudo` sans mot de passe | Exécuter les commandes nginx/certbot soi-même dans un terminal SSH |
| Port déjà utilisé (`3000`, `8080` pris en local) | Autres projets sur la machine | Choisir `FRONTEND_PORT` / `BACKEND_PORT` libres (`ss -ltn`) |
| `permission denied` sur `/var/run/docker.sock` (API en 500) | `DOCKER_GID` ne correspond pas au groupe `docker` du VPS | `getent group docker`, corriger `.env`, `docker compose up -d` |
| Le dashboard est joignable en `http://IP:8095` | Override absent : le port est publié sur `0.0.0.0` | Ajouter `docker-compose.override.yml` (3.2) et relancer |
| Un autre projet boucle en `Restarting` avec `PermissionError` | Container lancé avec `user: 1000:1001` alors que l'utilisateur du VPS a l'UID 1001 (fichiers en `600`) | Renseigner `DOCKER_UID=1001` dans le `.env` de ce projet, ou l'arrêter s'il est inutile. Sans rapport avec DockerWatch, mais l'alerte apparaît dans le dashboard |
| Alerte « Errors » sur un container arrêté | Un container `Exited` avec un code ≠ 0 est compté en panne | `docker compose rm -f` du projet concerné pour retirer les containers arrêtés |

> Sauvegardes de la base de prod du VPS (cron, déplacement de dossier, dépannage) :
> voir [sauvegarde_vps_salawat.md](sauvegarde_vps_salawat.md).

## Check-list finale

- [ ] DNS `A` créé et résolu vers l'IP du VPS
- [ ] `.env` en `chmod 600`, `API_TOKEN` fort, `DOCKER_GID` = celui du VPS
- [ ] `docker-compose.override.yml` présent, ports en `127.0.0.1`
- [ ] 2 containers `healthy`
- [ ] vhost nginx actif, certificat Let's Encrypt émis (renouvellement automatique par certbot)
- [ ] `https://…/` → 200, `/api/health` sans token → 401, port 8095 fermé depuis Internet
- [ ] Token noté dans un gestionnaire de mots de passe, non partagé en clair
