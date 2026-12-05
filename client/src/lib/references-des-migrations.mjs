// Les fichiers de référence tirés des registres des migrations mixtes (data/references/ ; chantier « base de dev = source de vérité », R274, R296 ;
// docs/chantier-base-de-dev.md, « Les lecteurs des migrations mixtes ») : ce que le code qui tourne lit encore d'un registre `.json` de migration
// (ids, clés, correspondances, anciens noms, fragments de balise), recopié tel quel, sans aucun texte de règle. Une migration fusionnée ne change
// plus : ces fichiers sont figés comme elle. Le service, le build et les outils lisent TOUJOURS la référence ; les registres sont sortis du dépôt (lot 12).
//   REFERENCES             { cle → chemin relatif à la racine du dépôt } : un fichier par usage.
// Node ou navigateur, sans Astro ; aucun accès au disque.

/** Les fichiers de référence, relatifs à la racine du dépôt. */
export const REFERENCES = Object.freeze({
  /** Ancien id texte d'un mot-clé → id entier (migration 0113), et le plancher des ids : serveur/edition.mjs#registreDes0113. */
  idsDesMotsCles: 'data/references/ids-des-mots-cles-0113.json',
  /** La table de conversion des liens en balises (migration 0098) : serveur/edition.mjs#tableDesLiensDeLa0098. */
  liens: 'data/references/liens-en-mots-cles-0098.json',
  /** Les anciens noms des lignes renommées par une migration, id gardé (0117 : sorts) : lib/noms-d-avant-des-migrations.mjs. */
  nomsDAvant: 'data/references/noms-d-avant-des-migrations.json',
  /** Les ids des événements de la chronologie ajoutés par la migration 0121 : tools/chronologie/chronologie.mjs#evenementsDeLaMigration0121. */
  evenements0121: 'data/references/evenements-de-la-0121.json',
});
