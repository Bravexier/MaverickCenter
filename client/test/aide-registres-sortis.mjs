// Le registre `.json` d'une migration de données, lu par un test d'invariants : les migrations de données et leurs registres sont sortis du dépôt (lot 12,
// R296 ; ils restent dans l'historique git, commit 938c65b3), les tests n'en lisent que ce que garde test/fixtures/registres-sortis.json.
//   registreDeMigration(nom)   nom sans extension (« 0114-mots-cles-categories-assignees »). L'entrée de test/fixtures/registres-sortis.json (ce que les
//                              tests d'invariants en lisent encore, recopié tel quel : ids figés, cellules, balises) ; une erreur claire si le registre
//                              n'y est pas gardé. Un registre de migration mixte dont le code qui tourne lit une partie a sa référence dans data/references/
//                              (lib/references-des-migrations.mjs) : un test la lit là.
//   REGISTRES_GARDES           { nom → ce qui est gardé } (test/fixtures/registres-sortis.json, sans son commentaire).
// L'état d'import ne dépend pas des registres : test/aide-base-d-import.mjs défait les traces `saisie` et `decision` de historique_modification ; un
// registre ne dit que ce qu'une migration a fait (quels ids elle a créés, quelles cellules elle a réécrites), que la base ne garde pas.
import { readFileSync } from 'node:fs';

export const REGISTRES_GARDES = Object.freeze(Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(new URL('./fixtures/registres-sortis.json', import.meta.url), 'utf8'))).filter(([nom]) => !nom.startsWith('$')),
));

/** Ce que test/fixtures/registres-sortis.json garde du registre de la migration `nom`. */
export function registreDeMigration(nom) {
  if (!Object.hasOwn(REGISTRES_GARDES, nom)) {
    throw new Error(`registre ${nom}.json : sorti du dépôt et non gardé dans test/fixtures/registres-sortis.json (test/aide-registres-sortis.mjs)`);
  }
  return REGISTRES_GARDES[nom];
}
