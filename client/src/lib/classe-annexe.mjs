// Le tableau du bas de l'onglet d'une classe (le Mage Bleu seul, décisions R181 et suivantes) : depuis la migration 0153 (chantier 5, constat C7) il n'a plus de table à lui.
// Une ligne du tableau est une magie de la classe ; ses entrées sont les lignes de classe_annexe_entree (classe_id, magie_id, rang). Son rang (1, 2…) est l'ordre des
// magies (magie.ordre), son libellé le nom de la magie en majuscules (calculé ici : le upper() de SQLite ne change que l'ASCII), son texte une ligne par entrée,
// dans l'ordre de `rang` : « <type écrit> <nom>. <effet> ». Pur : reçoit la base node:sqlite ouverte (skill site-version-portable).

/** Les entrées du tableau, dans l'ordre du tableau (classe, puis magie.ordre, puis rang de l'entrée). `classeId` : une seule classe. */
export function entreesDeLAnnexe(db, classeId = null) {
  const ou = classeId === null ? '' : 'WHERE e.classe_id = ?';
  return db
    .prepare(`SELECT e.id, e.classe_id, e.magie_id, m.nom AS magie, e.rang, e.type, e.type_brut, e.nom, e.effet
              FROM classe_annexe_entree e JOIN magie m ON m.id = e.magie_id ${ou} ORDER BY e.classe_id, m.ordre, e.rang`)
    .all(...(classeId === null ? [] : [classeId]));
}

/** Le texte d'une entrée telle qu'une ligne du tableau l'écrit. */
export const texteDUneEntree = (e) => `${e.type_brut} ${e.nom}. ${e.effet}`;

/**
 * Les lignes du tableau d'après ses entrées (celles de `entreesDeLAnnexe`, déjà ordonnées) : `{ classe_id, rang (1…, par classe), magie_id, magie, libelle,
 * texte, entrees }`.
 * @param {{ id?: string, classe_id: string, magie_id: string, magie: string, type_brut: string, nom: string, effet: string }[]} entrees
 */
export function lignesDeLAnnexe(entrees) {
  const lignes = [];
  const rangs = new Map(); // classe -> dernier rang de ligne
  for (const e of entrees) {
    let l = lignes.at(-1);
    if (!l || l.classe_id !== e.classe_id || l.magie_id !== e.magie_id) {
      const rang = (rangs.get(e.classe_id) ?? 0) + 1;
      rangs.set(e.classe_id, rang);
      l = { classe_id: e.classe_id, rang, magie_id: e.magie_id, magie: e.magie, libelle: e.magie.toLocaleUpperCase('fr'), texte: '', entrees: [] };
      lignes.push(l);
      l.texte = texteDUneEntree(e);
    } else l.texte += `\n${texteDUneEntree(e)}`;
    l.entrees.push(e);
  }
  return lignes;
}
