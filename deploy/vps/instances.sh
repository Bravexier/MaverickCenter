#!/usr/bin/env bash
# Prépare les deux instances (serveur normal et serveur de test) et configure Caddy. À lancer en root, après outils.sh :
#   sudo bash instances.sh [--domaine maverick-jdr.com] [--regenerer-acces] [--bascule-2]
#
# Ce que fait le script (sûr à relancer, il ne touche ni au site, ni à db/, ni aux métriques déjà écrites) :
#   /srv/maverick-center        serveur normal : .env (port 127.0.0.1:8080, MAVERICK_INSTANCE=prod, MAVERICK_DOSSIER_METRIQUES=<normal>/metriques),
#                               .htpasswd, maintenance/ (annonce de maintenance des deux serveurs), metriques/ (prod.db et dev.db, une base par instance)
#   /srv/maverick-center-test   serveur de test : .env (port 127.0.0.1:8081, MAVERICK_BASE_TEST=conservee (sans effet, voir plus bas), MAVERICK_EDITION=1,
#                               MAVERICK_ADRESSE_PUBLIQUE=https://dev.<domaine>, MAVERICK_DOSSIER_MAINTENANCE=<normal>/maintenance,
#                               MAVERICK_INSTANCE=dev, MAVERICK_DOSSIER_METRIQUES=<normal>/metriques), .htpasswd, secrets/ (jeton de la page Mise à jour)
#   --bascule-2                 serveur qui reçoit un site déjà en bascule 2 (déménagement) : crée le dossier partagé paquets/ de la production et le monte dans le
#                               service du site de dev (MAVERICK_DOSSIER_PAQUETS=<normal>/paquets, MAVERICK_PAQUETS_OPTION= : lecture-écriture), comme « bascule.sh poser-bascule-2 ».
#                               Sans l'option, rien de cela n'est posé, sauf si le .env du site de dev porte déjà MAVERICK_DOSSIER_PAQUETS (relance après le déballage)
#   /etc/caddy/maverick.env     mot de passe interne de chaque instance (droits 600) ; /etc/caddy/Caddyfile : deploy/vps/Caddyfile
#   /usr/local/lib/maverick-center/volume.sh + minuteur systemd maverick-volume.timer : toutes les 15 minutes, la répartition du disque par type
#                               de données vue de l'hôte (l'autre instance, Docker, journaux…) dans metriques/volume-hote.json (jauge de la page Debug)
# Le site lui-même est posé ensuite par les installateurs (deploy/installateur/, voir README.md de ce dossier).
set -euo pipefail

# MAVERICK_ESSAI=1 : pour les tests seulement (client/test/deploy-vps.test.mjs) ; les dossiers ci-dessous se changent alors par MAVERICK_DIR_*.
[ "${MAVERICK_ESSAI:-0}" = 1 ] || [ "$(id -u)" -eq 0 ] || { echo "À lancer en root : sudo bash $0" >&2; exit 1; }
command -v caddy >/dev/null 2>&1 || { echo "Caddy est absent : lancez d'abord « sudo bash outils.sh »." >&2; exit 1; }
command -v openssl >/dev/null 2>&1 || { echo "openssl est absent (apt-get install openssl)." >&2; exit 1; }

DOMAINE=maverick-jdr.com
REGENERER=0
BASCULE_2=0
while [ $# -gt 0 ]; do
  case "$1" in
    --domaine) [ $# -ge 2 ] || { echo "--domaine demande une valeur" >&2; exit 2; }; DOMAINE=$2; shift 2 ;;
    --regenerer-acces) REGENERER=1; shift ;;
    --bascule-2) BASCULE_2=1; shift ;;
    *) echo "Usage : sudo bash $0 [--domaine <domaine>] [--regenerer-acces] [--bascule-2]" >&2; exit 2 ;;
  esac
done
case "$DOMAINE" in
  ""|*[!a-zA-Z0-9.-]*|.*|*.) echo "Domaine invalide : « $DOMAINE »" >&2; exit 2 ;;
esac

ici="$(cd "$(dirname "$0")" && pwd)"
NORMAL=${MAVERICK_DIR_NORMAL:-/srv/maverick-center}
TEST=${MAVERICK_DIR_TEST:-/srv/maverick-center-test}
ETC_CADDY=${MAVERICK_DIR_ETC_CADDY:-/etc/caddy}
ETC_SYSTEMD=${MAVERICK_DIR_ETC_SYSTEMD:-/etc/systemd/system}
OUTILS=${MAVERICK_DIR_OUTILS:-/usr/local/lib/maverick-center}
ENV_CADDY=$ETC_CADDY/maverick.env

# Pose CLE=valeur dans un fichier .env (remplace la ligne si elle existe). Le .env d'une instance n'est jamais écrasé par un installateur.
poser() {
  local fichier=$1 cle=$2 valeur=$3
  touch "$fichier"
  if grep -q "^$cle=" "$fichier"; then sed -i "s|^$cle=.*|$cle=$valeur|" "$fichier"; else echo "$cle=$valeur" >> "$fichier"; fi
}

preparer() {
  local dossier=$1 conteneur=$2 port=$3
  mkdir -p "$dossier"
  poser "$dossier/.env" MAVERICK_CONTENEUR "$conteneur"
  # 127.0.0.1:<port> : le port n'est joignable que depuis ce serveur (Docker contourne ufw : c'est ici qu'on ferme l'accès direct).
  poser "$dossier/.env" MAVERICK_PORT "127.0.0.1:$port"
}

preparer "$NORMAL" maverick-center 8080
preparer "$TEST" maverick-center-test 8081
# Serveur de test : l'installateur ne vide ni ne remplace jamais db/ (R274 : la base du site de dev fait foi, on y modifie les règles). Cette ligne n'a
# plus d'effet sur lui ; elle reste posée parce qu'un installateur plus ancien, lancé à la main, la respecte encore et laisse alors db/ en place.
poser "$TEST/.env" MAVERICK_BASE_TEST conservee
# Serveur de test : les règles s'y modifient depuis les pages (crayon, docs/serveur.md, « Édition » ; demande du propriétaire : le site de dev seulement).
poser "$TEST/.env" MAVERICK_EDITION 1
# Serveur de test : page « Mise à jour » (docs/serveur.md) — l'adresse où le workflow GitHub télécharge le lot figé, et le dossier du jeton qui
# déclenche ce workflow (secrets/github-actions-token, déposé à la main : README.md, « Page Mise à jour »).
poser "$TEST/.env" MAVERICK_ADRESSE_PUBLIQUE "https://dev.$DOMAINE"
mkdir -p "$TEST/secrets"
chmod 700 "$TEST/secrets"
# Maintenance pendant une mise à jour (docs/serveur.md) : le service du serveur de test (qui lance la mise à jour) publie l'annonce dans le dossier
# maintenance/ du serveur normal, que les deux montent (docker-compose.yml) ; chacun rouvre dès que la nouvelle version y tourne.
mkdir -p "$NORMAL/maintenance"
poser "$TEST/.env" MAVERICK_DOSSIER_MAINTENANCE "$NORMAL/maintenance"
# Métriques (docs/serveur.md, « Métriques et volume ») : un dossier PARTAGÉ, sur le modèle de celui de la maintenance, monté dans le conteneur
# « serveur » des deux instances (docker-compose.yml) ; chacune n'y écrit QUE sa base (prod.db, dev.db : deux jeux de données séparés, décision du
# propriétaire du 2026-10-15), et le site de dev y lit aussi celle de la production pour la page Debug. Hors de db/ : l'installateur de test, qui
# peut y copier la base de la production sur demande, ne les copie ni ne les efface. Ces dossiers sont à root à leur création : le service y écrit en root tant que l'instance n'a pas migré, et sous
# l'utilisateur maverick-service ensuite (« sudo sh <instance>/service-droits.sh poser », qui les lui donne : installateur/README.md).
mkdir -p "$NORMAL/metriques"
chmod 755 "$NORMAL/metriques"
poser "$NORMAL/.env" MAVERICK_INSTANCE prod
poser "$TEST/.env" MAVERICK_INSTANCE dev
poser "$NORMAL/.env" MAVERICK_DOSSIER_METRIQUES "$NORMAL/metriques"
poser "$TEST/.env" MAVERICK_DOSSIER_METRIQUES "$NORMAL/metriques"
# Paramètres communs aux deux sites (docs/serveur.md, « Paramètres communs ») : le dossier parametres/ du serveur normal est monté dans les deux services, en
# lecture-écriture pour le site de dev (MAVERICK_PARAMETRES_OPTION vide) et en lecture seule pour la production (option par défaut). Le service écrit dedans un
# fichier temporaire puis le renomme : le dossier doit appartenir à l'utilisateur du service du site de dev (root aujourd'hui, 755).
if [ -L "$NORMAL/parametres" ] || { [ -e "$NORMAL/parametres" ] && [ ! -d "$NORMAL/parametres" ]; }; then echo "$NORMAL/parametres n'est pas un dossier ordinaire : refus" >&2; exit 1; fi
mkdir -p "$NORMAL/parametres"
chmod 755 "$NORMAL/parametres"
poser "$NORMAL/.env" MAVERICK_DOSSIER_PARAMETRES "$NORMAL/parametres"
poser "$TEST/.env" MAVERICK_DOSSIER_PARAMETRES "$NORMAL/parametres"
poser "$TEST/.env" MAVERICK_PARAMETRES_OPTION ""
# Contenu de la production (docs/serveur.md, « Mise à jour (site de dev) ») : le serveur de test monte le site du serveur normal en lecture seule
# (docker-compose.yml) pour comparer ses règles à ce que la production publie.
poser "$TEST/.env" MAVERICK_DOSSIER_PRODUCTION "$NORMAL/site"
# Dossier partagé des paquets (bascule 2) : celui de la production, monté dans le service du site de dev en lecture-écriture (docker-compose.yml). Sans --bascule-2 ni réglage déjà
# posé, le .env ne le porte pas et le montage reste /dev/null en lecture seule. Un lien ou un fichier à sa place est refusé (comme bascule.sh).
if [ "$BASCULE_2" -eq 1 ] || grep -q '^MAVERICK_DOSSIER_PAQUETS=' "$TEST/.env" 2>/dev/null; then
  if [ -L "$NORMAL/paquets" ] || { [ -e "$NORMAL/paquets" ] && [ ! -d "$NORMAL/paquets" ]; }; then echo "$NORMAL/paquets n'est pas un dossier ordinaire : refus" >&2; exit 1; fi
  mkdir -p "$NORMAL/paquets"
  chmod 755 "$NORMAL/paquets"
  poser "$TEST/.env" MAVERICK_DOSSIER_PAQUETS "$NORMAL/paquets"
  poser "$TEST/.env" MAVERICK_PAQUETS_OPTION ""
fi

mkdir -p "$ETC_CADDY"
if [ "$REGENERER" -eq 1 ] || [ ! -f "$ENV_CADDY" ] || [ ! -f "$NORMAL/.htpasswd" ] || [ ! -f "$TEST/.htpasswd" ]; then
  echo "== Mots de passe internes (nginx de chaque instance ; Caddy les présente aux visiteurs)"
  mdp_normal=$(openssl rand -hex 24)
  mdp_test=$(openssl rand -hex 24)
  printf 'invite:%s\n' "$(openssl passwd -apr1 "$mdp_normal")" > "$NORMAL/.htpasswd"
  printf 'invite:%s\n' "$(openssl passwd -apr1 "$mdp_test")" > "$TEST/.htpasswd"
  chmod 644 "$NORMAL/.htpasswd" "$TEST/.htpasswd" # simple empreinte, lue par le conteneur nginx
  umask 077
  {
    echo "MAVERICK_DOMAINE=$DOMAINE"
    echo "MAVERICK_ACCES_NORMAL=$(printf 'invite:%s' "$mdp_normal" | base64 -w0)"
    echo "MAVERICK_ACCES_TEST=$(printf 'invite:%s' "$mdp_test" | base64 -w0)"
  } > "$ENV_CADDY"
  chmod 600 "$ENV_CADDY"
  umask 022
else
  poser "$ENV_CADDY" MAVERICK_DOMAINE "$DOMAINE"
  echo "== Mots de passe internes déjà en place : conservés (--regenerer-acces pour les refaire)"
fi

echo "== Caddy"
install -m 644 "$ici/Caddyfile" "$ETC_CADDY/Caddyfile"
mkdir -p "$ETC_SYSTEMD/caddy.service.d"
# ExecStart est redéfini sans « --environ » : l'unité de la distribution le passe à Caddy, qui écrirait alors tout son environnement,
# donc les mots de passe internes, dans le journal (journalctl -u caddy).
cat > "$ETC_SYSTEMD/caddy.service.d/maverick.conf" <<CONF
[Service]
EnvironmentFile=$ENV_CADDY
ExecStart=
ExecStart=$(command -v caddy) run --config $ETC_CADDY/Caddyfile
CONF
systemctl daemon-reload
# Les variables sont données par l'environnement, pas par « --envfile » : le Caddy des paquets Ubuntu (2.6) ne connaît pas cette option.
(set -a; . "$ENV_CADDY"; set +a; caddy validate --config "$ETC_CADDY/Caddyfile" --adapter caddyfile)
systemctl enable caddy
systemctl restart caddy

echo "== Répartition du disque (jauge de la page Debug)"
# Le service de chaque instance ne voit, de son conteneur, que son site, sa base et le dossier des métriques ; volume.sh mesure le reste depuis
# l'hôte (l'autre instance, Docker, les journaux, les restes d'installation) et l'écrit dans metriques/volume-hote.json, que les deux instances
# lisent (docs/serveur.md, « Jauge de l'espace disque »). Lecture seule, à basse priorité, toutes les 15 minutes ; une première fois tout de suite.
mkdir -p "$OUTILS"
install -m 755 "$ici/volume.sh" "$OUTILS/volume.sh"
cat > "$ETC_SYSTEMD/maverick-volume.service" <<UNITE
[Unit]
Description=Maverick Center : répartition du disque par type de données (docs/serveur.md)
After=docker.service

[Service]
Type=oneshot
ExecStart=/bin/bash $OUTILS/volume.sh $NORMAL $TEST
Nice=19
IOSchedulingClass=idle
NoNewPrivileges=yes
ProtectSystem=full
ProtectHome=read-only
UNITE
cat > "$ETC_SYSTEMD/maverick-volume.timer" <<UNITE
[Unit]
Description=Maverick Center : répartition du disque, toutes les 15 minutes

[Timer]
OnCalendar=*:0/15
RandomizedDelaySec=60

[Install]
WantedBy=timers.target
UNITE
systemctl daemon-reload
systemctl enable --now maverick-volume.timer
systemctl start --no-block maverick-volume.service

echo
echo "Terminé. Instances prêtes : $NORMAL et $TEST (sans site pour l'instant)."
echo "Étape suivante : poser le site avec les installateurs, puis « sudo docker compose up -d » dans chaque dossier (voir README.md)."
