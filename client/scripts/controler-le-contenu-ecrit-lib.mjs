// Le contrôle du contenu écrit dans le dépôt (lot 8 du chantier « la base du site de dev devient la source de vérité », garde-fou 12 ; docs/flux-git.md,
// « Contenu écrit à la main (lot 8) »). Depuis le lot 12 (R296), le dépôt ne porte plus le contenu : data/rows/, sources/raw/ et les migrations de données sont
// sortis ; ce module porte les règles, pures (des listes de fichiers et de commits), sans git : scripts/controler-le-contenu-ecrit.mjs les lit dans le dépôt.
//
// ÉTEINT tant que l'interrupteur (tools/flux-git/bascule-1.json, `actif`) vaut false dans `origin/dev` : rien n'est refusé. Allumé :
//   ecrit-a-la-main    une PR vers dev qui ajoute ou modifie un fichier de data/rows/ : plus rien n'y entre, le workflow de mise à jour n'y écrit plus de lignes. Sa
//                      suppression est admise, celle que fait la PR du lot 12 ;
//   sources-sorties    de même pour sources/raw/ (les exports des classeurs et des documents : R83, R296 ; un nouvel export se lit dans var/sources-raw/, hors du suivi) ;
//   donnees            une PR vers dev qui ajoute une migration de données (sans DDL : controler-les-migrations-lib.mjs#analyserUneMigration) ; seule la
//                      structure reste ;
//   correctif-urgent   une PR hotfix/<nom> vers master qui change data/rows/, sources/raw/, data/migrations/ ou data/schema.sql : ni contenu ni structure dans un
//                      correctif urgent.
// Sous l'interrupteur de la bascule 2 (tools/flux-git/bascule-2.json, `bascule2`, lu comme le premier dans origin/dev ; lot 11, PR 4), en plus et même quand le premier est éteint :
//   paquet-a-la-main   data/paquet.json (l'identité du dernier lot, sans contenu ; mise-a-jour-github.mjs#FICHIER_D_IDENTITE) ne change que dans un commit du workflow de mise à jour
//                      (« Lot : <uuid> », de github-actions[bot], sur une branche feature/mise-a-jour-regles-…) qui ne change rien d'autre ;
//   correctif-urgent   (suite) une PR hotfix/<nom> vers master qui change data/paquet.json.
// Éteint, rien de ceci n'existe : data/paquet.json n'est pas vu.
// Limite : l'identité d'un commit se déclare (git) ; le contrôle écarte l'erreur et l'oubli, pas une falsification délibérée.
import { analyserUneMigration } from './controler-les-migrations-lib.mjs';
import { BOT, BRANCHE_DU_WORKFLOW, FICHIER_D_IDENTITE } from './mise-a-jour-github.mjs';

/** L'interrupteur, relatif à la racine du dépôt ; il est lu dans `origin/dev` (la branche où arrive la PR du jour J), jamais dans la PR contrôlée. */
export const INTERRUPTEUR = 'tools/flux-git/bascule-1.json';
/** L'interrupteur de la bascule 2 (même branche) : le lire, c'est gel-des-fusions-lib.mjs#lireLInterrupteur. */
export const INTERRUPTEUR_BASCULE_2 = 'tools/flux-git/bascule-2.json';
export { FICHIER_D_IDENTITE };
/** La branche dont on lit l'interrupteur. */
export const BRANCHE_DE_L_INTERRUPTEUR = 'origin/dev';

const LIGNE_DU_WORKFLOW = /^Lot : [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/m;
const MIGRATION = /^data\/migrations\/\d{4}-[a-z0-9.-]+\.sql$/;
const dansLesLignes = (f) => f.startsWith('data/rows/');
const dansLesSources = (f) => f.startsWith('sources/raw/');
const STRUCTURE = (f) => dansLesLignes(f) || dansLesSources(f) || f.startsWith('data/migrations/') || f === 'data/schema.sql';

/** L'interrupteur lu : `texte` (le fichier, ou null s'il manque : éteint). Lève une Error sur un fichier illisible (le contrôle ne se devine pas). */
export function lireLInterrupteur(texte) {
  if (texte === null || texte === undefined) return false;
  let v;
  try {
    v = JSON.parse(texte);
  } catch {
    throw new Error(`${INTERRUPTEUR} illisible (JSON attendu : { "actif": false } ou { "actif": true })`);
  }
  if (!v || typeof v !== 'object' || typeof v.actif !== 'boolean') throw new Error(`${INTERRUPTEUR} : « actif » doit valoir true ou false`);
  return v.actif;
}

/**
 * Le commit est-il celui du workflow de mise à jour ? `c` : { sha, auteur, courriel, commiteur, courrielCommiteur, message, fichiers } ; `source` : la branche
 * de la PR. Rend null s'il l'est, sinon la raison : il ne change que l'identité du lot (data/paquet.json).
 */
export function raisonHorsWorkflow(c, source) {
  if (!BRANCHE_DU_WORKFLOW.test(String(source))) return `la PR ne vient pas d’une branche du workflow (feature/mise-a-jour-regles-…)`;
  if (c.auteur !== BOT.nom || c.courriel !== BOT.courriel || c.commiteur !== BOT.nom || c.courrielCommiteur !== BOT.courriel) return 'auteur ou commiteur autre que github-actions[bot]';
  if (!LIGNE_DU_WORKFLOW.test(String(c.message))) return 'message sans ligne « Lot : <uuid> »';
  const autres = c.fichiers.filter((f) => f !== FICHIER_D_IDENTITE);
  if (autres.length) return `le commit change aussi ${autres.slice(0, 3).join(', ')}${autres.length > 3 ? '…' : ''}`;
  return null;
}

/**
 * Les règles. `actif` : l'interrupteur ; `cible`, `source` : les branches de la PR ; `fichiers` : les chemins changés par la PR (merge-base → tête) ; `supprimes` : ceux
 * qu'elle supprime (sous-ensemble de `fichiers`) ; `commits` : ceux de la PR qui touchent data/paquet.json (raisonHorsWorkflow) ; `migrations` : { fichier → texte } des
 * migrations AJOUTÉES par la PR. Rend { actif, refus: [{ regle, message }] } ; éteint, jamais de refus.
 */
export function controlerLeContenu({ actif, bascule2 = false, cible, source, fichiers = [], supprimes = [], commits = [], migrations = new Map() }) {
  const refus = [];
  if (bascule2) refus.push(...refusDeLIdentite({ cible, source, fichiers, commits }));
  if (!actif) return { actif: false, ...(bascule2 ? { bascule2 } : {}), refus };
  if (cible === 'master' && String(source).startsWith('hotfix/')) {
    const touches = fichiers.filter(STRUCTURE);
    if (touches.length) {
      refus.push({ regle: 'correctif-urgent', message: `un correctif urgent ne porte ni contenu ni structure : ${touches.slice(0, 5).join(', ')}${touches.length > 5 ? ` (et ${touches.length - 5} autre(s))` : ''}. Le contenu se corrige sur le site de dev, la structure par une PR vers dev.` });
    }
    return { actif, ...(bascule2 ? { bascule2 } : {}), refus };
  }
  if (cible !== 'dev') return { actif, ...(bascule2 ? { bascule2 } : {}), refus };
  const gardes = new Set(supprimes);
  const ecrits = fichiers.filter((f) => !gardes.has(f));
  const lignes = ecrits.filter(dansLesLignes);
  if (lignes.length) {
    refus.push({ regle: 'ecrit-a-la-main', message: `data/rows/ ne reçoit plus rien (le dépôt ne porte plus le contenu, lot 12) : ${lignes.slice(0, 5).join(', ')}${lignes.length > 5 ? ` (et ${lignes.length - 5} autre(s))` : ''}. Le contenu s’écrit sur le site de dev, puis « Effectuer la mise à jour ».` });
  }
  const sources = ecrits.filter(dansLesSources);
  if (sources.length) {
    refus.push({ regle: 'sources-sorties', message: `sources/raw/ ne reçoit plus rien (les exports sont sortis du dépôt, R296) : ${sources.slice(0, 5).join(', ')}${sources.length > 5 ? ` (et ${sources.length - 5} autre(s))` : ''}. Un nouvel export se lit dans var/sources-raw/ (hors du suivi), désigné par MAVERICK_SOURCES_RAW.` });
  }
  for (const [fichier, sql] of [...migrations].sort(([a], [b]) => a.localeCompare(b))) {
    if (!MIGRATION.test(`data/migrations/${fichier}`)) continue;
    if (analyserUneMigration(sql).nature === 'donnees') {
      refus.push({ regle: 'donnees', message: `${fichier} : migration de données (sans DDL). Depuis la bascule, une migration ne porte que de la structure ; une donnée se change sur le site de dev.` });
    }
  }
  return { actif, ...(bascule2 ? { bascule2 } : {}), refus };
}

/**
 * L'identité du lot (bascule 2 allumée) : `data/paquet.json` ne change que dans un commit du workflow de mise à jour, jamais dans une hotfix. Ne lit que les
 * chemins et les commits ; `commits` contient ceux qui touchent data/rows/ ou data/paquet.json.
 */
export function refusDeLIdentite({ cible, source, fichiers = [], commits = [] }) {
  if (!fichiers.includes(FICHIER_D_IDENTITE)) return [];
  if (cible === 'master' && String(source).startsWith('hotfix/')) {
    return [{ regle: 'correctif-urgent', message: `un correctif urgent ne porte pas ${FICHIER_D_IDENTITE} (l'identité du paquet : elle ne change que par une mise à jour du site de dev). Retirer ce fichier de la PR.` }];
  }
  if (cible !== 'dev') return [];
  const portent = commits.filter((c) => c.fichiers.includes(FICHIER_D_IDENTITE));
  if (!portent.length) return [{ regle: 'paquet-a-la-main', message: `${FICHIER_D_IDENTITE} change sans commit qui le porte (contrôle impossible) : refusé.` }];
  const refus = [];
  for (const c of portent) {
    const raison = raisonHorsWorkflow(c, source);
    if (raison) refus.push({ regle: 'paquet-a-la-main', message: `commit ${String(c.sha).slice(0, 7)} : change ${FICHIER_D_IDENTITE} hors du workflow de mise à jour (${raison}). Ce fichier est écrit par « Effectuer la mise à jour » ; une PR ne le change pas.` });
  }
  return refus;
}
