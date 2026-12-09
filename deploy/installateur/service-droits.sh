#!/bin/sh
# Le service des personnages sous un utilisateur du système, sans root (chantier sécurité 7, étape 4 ; docs/serveur.md, « Hébergement »).
# Une commande lancée en root, sur l'instance où elle est livrée (production et site de dev : le même script, à la racine de chaque instance) :
#
#   sudo sh /srv/maverick-center/service-droits.sh poser [--sans-relance]        (production)
#   sudo sh /srv/maverick-center-test/service-droits.sh poser [--sans-relance]   (site de dev)
#
#   poser   crée l'utilisateur système « maverick-service » (le même pour les deux instances : metriques/, maintenance/ et paquets/ sont partagés, donc
#           le geste vaut pour les deux instances ensemble : il arrête, pose et relance celle-ci ET l'autre si elle n'a pas migré ; refus, rien changé, si l'autre
#           n'a pas le service-droits.sh de cette version),
#           arrête le service, lui donne ses dossiers (db/, metriques/, maintenance/, paquets/ et parametres/ quand l'instance les écrit, atelier/depot/),
#           ouvre secrets/ à son groupe (750, fichiers en 640 : lecture seule), écrit MAVERICK_SERVICE_UID et MAVERICK_SERVICE_GID dans le .env de
#           l'instance, puis relance « docker compose up -d » (le service repart sous cet utilisateur). --sans-relance : tout sauf l'arrêt et la relance.
#   retour  le geste inverse, lui aussi pour les deux instances : arrête le service, rend ses dossiers à root, retire les deux variables du .env, relance (le service repart en root).
#   etat    dit si le service tourne sous un utilisateur du système et lequel.
#
# Deux commandes internes, appelées par les autres scripts de root (installateur, activation, bascule, accès, Discord) après qu'ils ont écrit dans un
# dossier du service ; sans MAVERICK_SERVICE_UID dans le .env de l'instance, elles ne font rien :
#   rendre <chemin>…   donne au service ce qui n'est pas déjà à lui (propriétaire et groupe seuls ; modes inchangés), sous chaque chemin
#   secret <fichier>…  fichier de secrets lisible par le groupe du service (640), pour que le service non root le lise
#
# docker-compose.yml : « user: "${MAVERICK_SERVICE_UID:-0}:${MAVERICK_SERVICE_GID:-0}" ». Sans ces variables, le service tourne en root comme avant
# (il garde ses droits de propriétaire sur les dossiers de root, qui l'est), si bien qu'une instance non migrée n'est jamais cassée par la livraison
# du fichier. Le geste est relançable : il ne retire rien et ne change aucun mode de db/.
# Réglage (tests seulement) : MAVERICK_ESSAI=1 (root non exigé ; ni utilisateur créé ni docker lancé si MAVERICK_ESSAI_UID et MAVERICK_ESSAI_GID sont donnés ;
# MAVERICK_ESSAI_RACINE=uid:gid, le propriétaire que « retour » rend à la place de root).
set -eu
umask 022

ICI=$(cd "$(dirname "$0")" && pwd)
DOSSIER=${MAVERICK_DOSSIER_INSTANCE:-$ICI}
ENV=$DOSSIER/.env
UTILISATEUR=maverick-service
USAGE="Usage : sudo sh $0 poser [--sans-relance] | retour [--sans-relance] | etat"

die() { echo "ERREUR : $*" >&2; exit 1; }
case "$DOSSIER" in
  /*[!A-Za-z0-9._/-]*|"") die "le dossier de l'instance ($DOSSIER) porte des caractères que ce script refuse (lettres, chiffres, point, tiret, souligné et barre seulement)" ;;
esac

valeur() { # NOM [.env] → la dernière valeur de NOM dans le .env (celui de l'instance par défaut ; vide si absente)
  f=${2:-$ENV}
  [ -f "$f" ] || return 0
  sed -n "s/^$1=//p" "$f" | tail -n 1
}
uid_pose() { v=$(valeur MAVERICK_SERVICE_UID); case "$v" in ''|*[!0-9]*) return 1 ;; esac; [ "$v" -ne 0 ] && printf '%s' "$v"; }
gid_pose() { v=$(valeur MAVERICK_SERVICE_GID); case "$v" in ''|*[!0-9]*) return 1 ;; esac; [ "$v" -ne 0 ] && printf '%s' "$v"; }

ACTION=${1:-}
[ $# -eq 0 ] || shift

# --- commandes internes : silencieuses et sans effet tant que l'instance n'a pas migré ---
case "$ACTION" in
  rendre|secret)
    UID_S=$(uid_pose) || exit 0
    GID_S=$(gid_pose) || exit 0
    [ "$(id -u)" -eq 0 ] || [ "${MAVERICK_ESSAI:-0}" = 1 ] || exit 0
    for chemin in "$@"; do
      [ -e "$chemin" ] || continue
      if [ "$ACTION" = rendre ]; then
        [ ! -L "$chemin" ] || continue
        find -P "$chemin" \( ! -user "$UID_S" -o ! -group "$GID_S" \) -exec chown -h "$UID_S:$GID_S" {} + || true
      else
        [ -f "$chemin" ] && [ ! -L "$chemin" ] || continue
        chgrp "$GID_S" "$chemin" && chmod 640 "$chemin" || true
        # le dossier secrets/ reste ouvert au groupe du service (acces.sh et discord.sh le remettent en 700 avant d'écrire)
        d=$(dirname "$chemin")
        if [ "$(basename "$d")" = secrets ] && [ ! -L "$d" ]; then chgrp "$GID_S" "$d" && chmod 750 "$d" || true; fi
      fi
    done
    exit 0 ;;
  poser|retour|etat) ;;
  -h|--aide) echo "$USAGE"; exit 0 ;;
  *) echo "$USAGE" >&2; exit 2 ;;
esac

RELANCE=1
for a in "$@"; do
  case "$a" in --sans-relance) RELANCE=0 ;; *) echo "$USAGE" >&2; exit 2 ;; esac
done
[ "${MAVERICK_ESSAI:-0}" = 1 ] || [ "$(id -u)" -eq 0 ] || die "à lancer en root : sudo sh $0 $ACTION"
# Propriétaire rendu par « retour » : root ; en essai (tests sans root), celui que donne MAVERICK_ESSAI_RACINE (uid:gid).
RACINE=0:0
[ "${MAVERICK_ESSAI:-0}" != 1 ] || RACINE=${MAVERICK_ESSAI_RACINE:-0:0}
[ -f "$ENV" ] && [ ! -L "$ENV" ] || die "$ENV est absent (ce dossier n'est pas une instance posée par l'installateur)"

# Dossiers que le service écrit (docker-compose.yml). Les dossiers partagés (metriques/, maintenance/) sont ceux que le .env désigne, sinon ceux de
# l'instance. paquets/ et parametres/ ne sont à lui que là où le .env les monte en lecture-écriture (option posée et vide).
ecrits() {
  echo "$DOSSIER/db"
  m=$(valeur MAVERICK_DOSSIER_METRIQUES); echo "${m:-$DOSSIER/metriques}"
  m=$(valeur MAVERICK_DOSSIER_MAINTENANCE); echo "${m:-$DOSSIER/maintenance}"
  if grep -q '^MAVERICK_PAQUETS_OPTION=$' "$ENV"; then m=$(valeur MAVERICK_DOSSIER_PAQUETS); [ -z "$m" ] || echo "$m"; fi
  if grep -q '^MAVERICK_PARAMETRES_OPTION=$' "$ENV"; then m=$(valeur MAVERICK_DOSSIER_PARAMETRES); [ -z "$m" ] || echo "$m"; fi
  echo "$DOSSIER/atelier/depot"
}

relancer() { # « stop » ou « up », puis le dossier de l'instance (la sienne par défaut)
  [ "${MAVERICK_ESSAI:-0}" != 1 ] || return 0
  command -v docker >/dev/null 2>&1 || die "docker est introuvable"
  r=${2:-$DOSSIER}
  if [ "$1" = stop ]; then (cd "$r" && docker compose stop serveur) || die "le service n'a pas pu être arrêté (docker compose stop serveur, dans $r)"
  else (cd "$r" && docker compose up -d) || die "docker compose up -d a échoué dans $r"; fi
}

# L'autre instance (production et site de dev) : elles partagent metriques/, maintenance/ et, pour le site de dev, paquets/ et parametres/ de la production.
# Un dossier partagé ne peut pas être au service d'une instance et à root pour l'autre (root sans capacité n'y écrit plus) : poser et retour traitent donc
# les deux instances ensemble, dans le même geste (arrêt des deux, dossiers, .env, relance des deux). Sans l'autre instance, rien de plus ; MAVERICK_SANS_PAIRE=1
# (posé par ce script pour appeler celui de l'autre) l'ignore. MAVERICK_DOSSIER_PAIRE désigne l'autre instance quand elle n'est pas à la place habituelle.
paire() { # dossier de l'autre instance si elle existe (vide sinon)
  [ "${MAVERICK_SANS_PAIRE:-0}" != 1 ] || return 0
  p=${MAVERICK_DOSSIER_PAIRE:-}
  if [ -z "$p" ]; then
    m=$(valeur MAVERICK_DOSSIER_METRIQUES)
    if [ -n "$m" ] && [ "$(dirname "$m")" != "$DOSSIER" ]; then p=$(dirname "$m"); else p=$DOSSIER-test; fi
  fi
  [ "$p" != "$DOSSIER" ] && [ -d "$p" ] && [ ! -L "$p" ] && [ -f "$p/.env" ] && [ -f "$p/docker-compose.yml" ] || return 0
  printf '%s' "$p"
}
uid_de_la_paire() { # dossier de l'autre instance → son MAVERICK_SERVICE_UID s'il est posé (non nul), vide sinon
  v=$(valeur MAVERICK_SERVICE_UID "$1/.env"); case "$v" in ''|0|*[!0-9]*) return 0 ;; esac; printf '%s' "$v"
}
etat_de() { # .env → « utilisateur N » ou « root »
  v=$(valeur MAVERICK_SERVICE_UID "$1"); case "$v" in ''|0|*[!0-9]*) echo root ;; *) echo "utilisateur $v" ;; esac
}

poser_dans_env() { # NOM VALEUR (remplace la ligne ; ajoute sinon) / NOM seul : retire
  tmp=$DOSSIER/.env.service.$$
  grep -v "^$1=" "$ENV" > "$tmp" || true
  [ $# -lt 2 ] || printf '%s=%s\n' "$1" "$2" >> "$tmp"
  chmod --reference="$ENV" "$tmp" 2>/dev/null || chmod 644 "$tmp"
  mv -f "$tmp" "$ENV"
}

if [ "$ACTION" = etat ]; then
  if u=$(uid_pose) && g=$(gid_pose); then echo "Service : utilisateur $u, groupe $g (.env de $DOSSIER)."
  else echo "Service : root (MAVERICK_SERVICE_UID absent du .env de $DOSSIER) : « sudo sh $DOSSIER/service-droits.sh poser »."; fi
  P=$(paire)
  if [ -n "$P" ]; then
    echo "L'autre instance ($P) : $(etat_de "$P/.env")."
    [ "$(etat_de "$P/.env")" = "$(etat_de "$ENV")" ] || echo "ATTENTION : les deux instances ne sont pas dans le même état ; elles partagent des dossiers : « sudo sh $DOSSIER/service-droits.sh poser » (ou retour) les remet d'accord." >&2
  fi
  exit 0
fi

if [ "$ACTION" = poser ]; then
  grep -q 'MAVERICK_SERVICE_UID' "$DOSSIER/docker-compose.yml" 2>/dev/null ||
    die "le docker-compose.yml de $DOSSIER n'est pas celui qui sait lancer le service sous un utilisateur (voir docker-compose.yml.nouveau, puis « docker compose up -d »)"
  if [ -n "${MAVERICK_ESSAI_UID:-}" ]; then UID_S=$MAVERICK_ESSAI_UID; GID_S=${MAVERICK_ESSAI_GID:-$MAVERICK_ESSAI_UID}
  else
    if ! id "$UTILISATEUR" >/dev/null 2>&1; then
      if command -v useradd >/dev/null 2>&1; then useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$UTILISATEUR"
      elif command -v adduser >/dev/null 2>&1; then adduser --system --group --no-create-home --shell /usr/sbin/nologin "$UTILISATEUR"
      else die "ni useradd ni adduser : l'utilisateur $UTILISATEUR n'a pas pu être créé"; fi
      id "$UTILISATEUR" >/dev/null 2>&1 || die "l'utilisateur $UTILISATEUR n'a pas pu être créé"
      echo "Utilisateur système $UTILISATEUR créé."
    fi
    UID_S=$(id -u "$UTILISATEUR"); GID_S=$(id -g "$UTILISATEUR")
  fi
  case "$UID_S$GID_S" in ''|*[!0-9]*) die "identifiants de $UTILISATEUR illisibles ($UID_S:$GID_S)" ;; esac
  { [ "$UID_S" -gt 0 ] && [ "$GID_S" -gt 0 ]; } || die "$UTILISATEUR a l'identifiant $UID_S:$GID_S : jamais root"
  P=$(paire); P_POSER=0
  if [ -n "$P" ] && { [ "$(uid_de_la_paire "$P")" != "$UID_S" ] || [ "$(valeur MAVERICK_SERVICE_GID "$P/.env")" != "$GID_S" ]; }; then
    P_POSER=1
    [ -f "$P/service-droits.sh" ] && grep -q 'MAVERICK_SERVICE_UID' "$P/docker-compose.yml" ||
      die "l'autre instance ($P) partage des dossiers avec celle-ci mais n'a pas encore le service-droits.sh ni le docker-compose.yml de cette version : livrez-lui d'abord la même mise à jour, puis relancez (rien n'a été changé)"
  fi
  if [ "$RELANCE" -eq 1 ]; then relancer stop; [ "$P_POSER" -eq 0 ] || relancer stop "$P"; fi
  ecrits | while IFS= read -r d; do
    [ -d "$d" ] && [ ! -L "$d" ] || { [ -e "$d" ] && echo "ATTENTION $d n'est pas un dossier ordinaire : laissé tel quel." >&2; continue; }
    chown -R -h "$UID_S:$GID_S" "$d"
    echo "Donné au service : $d"
  done
  if [ -d "$DOSSIER/secrets" ] && [ ! -L "$DOSSIER/secrets" ]; then
    chgrp "$GID_S" "$DOSSIER/secrets" && chmod 750 "$DOSSIER/secrets"
    find -P "$DOSSIER/secrets" -type f -exec chgrp "$GID_S" {} + -exec chmod 640 {} +
    echo "secrets/ : lisible par le groupe du service seulement (750, fichiers en 640)."
  fi
  poser_dans_env MAVERICK_SERVICE_UID "$UID_S"
  poser_dans_env MAVERICK_SERVICE_GID "$GID_S"
  echo ".env : MAVERICK_SERVICE_UID=$UID_S, MAVERICK_SERVICE_GID=$GID_S."
  if [ "$P_POSER" -eq 1 ]; then
    echo "L'autre instance ($P) partage ces dossiers : même geste."
    MAVERICK_DOSSIER_INSTANCE= MAVERICK_SANS_PAIRE=1 sh "$P/service-droits.sh" poser --sans-relance || die "le geste a échoué pour l'autre instance ($P). Les services peuvent rester ARRÊTÉS : « sudo sh $DOSSIER/service-droits.sh retour » remet les deux comme avant et les relance"
  fi
  if [ "$RELANCE" -eq 1 ]; then
    relancer up; [ "$P_POSER" -eq 0 ] || relancer up "$P"
    echo "Service relancé sous $UTILISATEUR ($UID_S:$GID_S)."
  elif [ "${MAVERICK_SANS_PAIRE:-0}" != 1 ]; then echo "Le service tourne encore comme avant : « cd $DOSSIER && docker compose up -d » (et dans l'autre instance, s'il y en a une) le relance sous $UTILISATEUR."; fi
  exit 0
fi

# retour
P=$(paire); P_RETOUR=0
if [ -n "$P" ] && [ -n "$(uid_de_la_paire "$P")" ] && [ -f "$P/service-droits.sh" ]; then P_RETOUR=1; fi
if [ "$RELANCE" -eq 1 ]; then relancer stop; [ "$P_RETOUR" -eq 0 ] || relancer stop "$P"; fi
ecrits | while IFS= read -r d; do
  [ -d "$d" ] && [ ! -L "$d" ] || continue
  chown -R -h "$RACINE" "$d"
  echo "Rendu à root : $d"
done
if [ -d "$DOSSIER/secrets" ] && [ ! -L "$DOSSIER/secrets" ]; then
  chown "$RACINE" "$DOSSIER/secrets"; chmod 700 "$DOSSIER/secrets"
  find -P "$DOSSIER/secrets" -type f -exec chown "$RACINE" {} + -exec chmod 600 {} +
fi
poser_dans_env MAVERICK_SERVICE_UID
poser_dans_env MAVERICK_SERVICE_GID
echo ".env : MAVERICK_SERVICE_UID et MAVERICK_SERVICE_GID retirés."
if [ "$P_RETOUR" -eq 1 ]; then
  echo "L'autre instance ($P) partage ces dossiers : même geste."
  MAVERICK_DOSSIER_INSTANCE= MAVERICK_SANS_PAIRE=1 sh "$P/service-droits.sh" retour --sans-relance || die "le geste a échoué pour l'autre instance ($P). Les services peuvent rester ARRÊTÉS : « sudo sh $DOSSIER/service-droits.sh poser » remet les deux sous le service et les relance"
fi
if [ "$RELANCE" -eq 1 ]; then
  relancer up; [ "$P_RETOUR" -eq 0 ] || relancer up "$P"
  echo "Service relancé en root."
elif [ "${MAVERICK_SANS_PAIRE:-0}" != 1 ]; then echo "« cd $DOSSIER && docker compose up -d » (et dans l'autre instance, s'il y en a une) le relance en root."; fi
