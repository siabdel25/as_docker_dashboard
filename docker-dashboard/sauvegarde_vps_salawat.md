# Sauvegarde du VPS K2 — Prière & Coran (`salawat`)

Notes et procédure issues de l'intervention du **2026-12-04** sur le VPS **K2**
(Hostinger KVM 2, Debian 13). Elles complètent `DEPLOY.md` (déploiement de DockerWatch)
et le `BACKUP.md` du projet Salawat (qui se trouve dans `/home/django/apps/salawat/`).

> Ce document décrit ce qui a été **constaté et exécuté**. La procédure de **restauration**
> n'a pas été testée pendant cette intervention : voir `BACKUP.md` du projet et la section « À faire ».

## 1. Contexte

| Élément | Valeur |
|---|---|
| Application | Prière & Coran — `salawat.dimatlas.com` |
| Projet Compose de prod | `dimatimeprayer-prod` (7 containers : backend, frontend, beat, worker, worker-default, db, redis) |
| Dossier du projet | `/home/django/apps/salawat` (lien symbolique depuis `/opt/salawat`) |
| Script de sauvegarde | `deploy/backup-db.sh` (`pg_dump` compressé + copie du `.env` + rotation) |
| Destination des sauvegardes | `/var/backups/salawat/` (réservé à root, `chmod 700`) |
| Rotation | 30 jours (`KEEP_DAYS`) |
| Planification | `/etc/cron.d/salawat-backup` : tous les jours à **04:00** (heure du serveur, UTC) |

Le script sauvegarde aussi le `.env` (clés VAPID, `SECRET_KEY`) : sans les clés VAPID, les
abonnements push des utilisateurs deviennent inutilisables après une restauration sur un autre
serveur. Les fichiers `env-*.bak` contiennent donc des **secrets** (droits `600`, root).

## 2. Problème constaté : la sauvegarde automatique ne tournait pas

**Symptômes**

- `/var/log/salawat-backup.log` n'existait pas.
- Aucune trace dans le journal de `cron`.
- Dans `/var/backups/salawat/`, seulement deux dumps, tous deux du **25 novembre** (faits à la main) : rien entre le 25 novembre et le 4 décembre.

**Cause** : le service `cron` n'était **pas installé** sur K2 (`systemctl is-active cron` → `inactive`,
`is-enabled` → `not-found`). Le fichier `/etc/cron.d/salawat-backup` était correct mais personne
ne l'exécutait. Ce problème **existait avant** le déplacement du dossier (section 3).

**Correction (par un utilisateur `sudo`)**

```bash
sudo apt install -y cron
sudo systemctl enable --now cron
systemctl is-active cron; systemctl is-enabled cron        # active / enabled
```

## 3. Déplacement de `/opt/salawat` vers `/home/django/apps/salawat`

Objectif : ranger le projet comme les autres applications (`~/apps/cmdb`, `~/apps/dimahotel`, `~/apps/dockerwatch`).

**Pourquoi la prudence** : ce dossier contient la **prod**, pas seulement le dev :

- le `.env` de prod, `docker-compose.prod.yml` / `docker-compose.vps.yml` et les sources qui servent à construire la prod ;
- les containers de prod y sont rattachés (label `com.docker.compose.project.working_dir=/opt/salawat`) ;
- le cron root appelle `/opt/salawat/deploy/backup-db.sh` : sans ce chemin, la sauvegarde échoue **sans prévenir** ;
- ce n'est **pas un dépôt Git** : pas d'historique pour revenir en arrière ;
- `/opt` appartient à `root` : `django` ne peut pas en retirer `/opt/salawat`, il faut `sudo`.

**Procédure exécutée** (même disque : le déplacement est instantané, aucun container n'est coupé) :

```bash
# 1. Filet de sécurité
tar czf ~/salawat-avant-deplacement.tgz -C /opt salawat

# 2. Déplacer, puis laisser un lien à l'ancien emplacement (cron et prod continuent de fonctionner)
sudo mv /opt/salawat /home/django/apps/salawat
sudo ln -s /home/django/apps/salawat /opt/salawat

# 3. Contrôles
ls -ld /opt/salawat && ls /opt/salawat/deploy/backup-db.sh
docker ps --filter label=com.docker.compose.project=dimatimeprayer-prod --format '{{.Names}} {{.Status}}'
sudo /opt/salawat/deploy/backup-db.sh
```

**Résultat constaté** : 7 containers de prod `Up`, `127.0.0.1:8081` → 200,
`salawat.dimatlas.com` → 200, script résolu vers `/home/django/apps/salawat/deploy/backup-db.sh`,
dossiers `.env`, `docker-compose.prod.yml`, `docker-compose.vps.yml`, `backend/`, `frontend/` présents.

> Les containers déjà démarrés gardent l'ancien chemin dans leurs labels : sans conséquence tant que
> le lien `/opt/salawat` existe. **Ne supprimez pas ce lien** sans avoir modifié `/etc/cron.d/salawat-backup`
> et recréé les containers depuis le nouveau chemin.

## 4. Test manuel de la sauvegarde (constaté)

```bash
sudo /opt/salawat/deploy/backup-db.sh
sudo ls -la /var/backups/salawat/
```

Sortie obtenue le 2026-12-04 : `OK db-20261204-162025-389.sql.gz (16K) — 4 sauvegarde(s) conservée(s)`,
avec un `env-20261204.bak` créé en même temps (droits `600`, propriétaire root).

## 5. Vérification quotidienne

Le lendemain d'une exécution du cron :

```bash
sudo ls -la /var/backups/salawat/         # un db-AAAAMMJJ-0400….sql.gz daté de la nuit
sudo tail -3 /var/log/salawat-backup.log  # ligne « OK db-… »
systemctl is-active cron                  # active
```

Si aucun dump de 04:00 n'apparaît : vérifier `cron`, puis exécuter le script à la main pour lire
l'erreur (`set -euo pipefail` : il s'arrête au premier échec).

## 6. Le projet de dev supprimé (même dossier)

Le projet Compose `dimatimeprayer` (fichier `docker-compose.yml`, décrit comme « Environnement de
développement local ») bouclait en `Restarting` : ses containers tournaient avec `user: 1000:1001`
alors que `django` a l'UID **1001** et que le code est en `600` → `PermissionError`.
Il a été **arrêté puis ses 6 containers supprimés** (`docker compose -p dimatimeprayer -f docker-compose.yml rm -f`).
**Conservés** : les volumes `dimatimeprayer_postgres_data`, `dimatimeprayer_redis_data`,
`dimatimeprayer_frontend_node_modules` et les images.

Pour le relancer un jour : ajouter `DOCKER_UID=1001` dans `/opt/salawat/.env`, puis
`docker compose -p dimatimeprayer -f docker-compose.yml up -d`.

## 7. À faire (recommandations)

- [ ] **Copie hors serveur** : les sauvegardes sont sur le même disque que la prod (`/var/backups/salawat`). Elles protègent d'une erreur de manipulation, pas de la perte du VPS. Les sauvegardes hebdomadaires Hostinger du VPS servent de filet, moins fin. Envisager `rclone`/`rsync` vers un stockage externe.
- [ ] **Tester une restauration** sur une base jetable et noter la procédure vérifiée (non testée ici).
- [ ] **Surveiller l'âge du dernier dump** (alerte si > 26 h).
- [ ] Décider du sort des 3 volumes du projet dev (`docker volume rm …` seulement après vérification qu'ils ne servent plus).
- [ ] Supprimer `~/salawat-avant-deplacement.tgz` (33 Mo) une fois la stabilité confirmée.

## Check-list

- [ ] `systemctl is-active cron` → `active`, `is-enabled` → `enabled`
- [ ] `/etc/cron.d/salawat-backup` présent et pointe sur `/opt/salawat/deploy/backup-db.sh`
- [ ] Lien `/opt/salawat` → `/home/django/apps/salawat` intact
- [ ] Un dump récent (< 26 h) dans `/var/backups/salawat/`
- [ ] Les 7 containers `dimatimeprayer-prod-*` sont `Up`
