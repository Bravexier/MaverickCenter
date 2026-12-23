// Le dossier des exports des sources Google (docs/sources.md, « Après le lot 12 : où lire les exports »). Un seul endroit pour les outils de tools/ qui le lisent
// ou l'écrivent : import-gdocs.mjs, sources/rapprocher.mjs, bestiaire/extraire.mjs (tools/docs/codex.py fait de même en Python).
// Le dépôt ne porte plus `sources/raw` (lot 12, R296) : le dossier se donne par `--raw <dossier>` ou par MAVERICK_SOURCES_RAW (chemin absolu, ou relatif au dossier de
// travail), jamais par un chemin du dépôt.
import { resolve } from 'node:path';

/** Le message des outils quand aucun dossier d'exports n'est donné (lot 12 : `sources/raw` est retiré du dépôt). */
export const MESSAGE_SANS_EXPORTS = 'Dossier des exports non donné : sources/raw n\'est plus dans le dépôt (lot 12). Restaurer l\'archive '
  + '(`git archive 938c65b308e198bba9b6133610d192f57e48b26a sources/raw | tar -x -C <dossier>`, ex. var/sources-raw/) puis donner ce dossier '
  + 'par --raw <dossier/sources/raw> ou par MAVERICK_SOURCES_RAW.';

/**
 * Le dossier des exports d'un outil de tools/ : l'option `--raw <dossier>` (`option`), sinon MAVERICK_SOURCES_RAW ; jamais un chemin du dépôt par défaut.
 * Sans l'un ni l'autre, une erreur qui dit de restaurer l'archive (MESSAGE_SANS_EXPORTS). Les tests qui lisent les exports l'appellent sans option : MAVERICK_SOURCES_RAW
 * (la CI et la passe C de l'essai mécanique la posent sur l'archive du commit d'avant la sortie du contenu).
 */
export function dossierDesExportsDonne(option, env = process.env) {
  const choisi = (option ?? '').trim() || (env.MAVERICK_SOURCES_RAW ?? '').trim();
  if (!choisi) throw new Error(MESSAGE_SANS_EXPORTS);
  return resolve(choisi);
}

/**
 * Les dossiers des registres de migrations que le rapprochement lit pour défaire les corrections d'orthographe de la base (rapprocher.mjs) : `<racine>/data/migrations`
 * (ce qui y reste, les migrations mixtes comprises), puis MAVERICK_MIGRATIONS_ARCHIVEES si elle est posée et non vide (l'archive restaurée des migrations de données qui
 * sont sorties, celle de deploy/archivage-du-contenu/archiver.sh). Les deux se lisent ensemble : un fichier de même nom est le même registre, lu une fois (le premier).
 */
export function dossiersDesMigrations(racine, env = process.env) {
  const archive = (env.MAVERICK_MIGRATIONS_ARCHIVEES ?? '').trim();
  return [resolve(racine, 'data', 'migrations'), ...(archive ? [resolve(archive)] : [])];
}
