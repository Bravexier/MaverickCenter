// Ce que le journal, l'historique et les lots citent encore sur les deux endroits que la migration 0166 (chantier 9, PR 2, « un fait, un endroit ») a vidés :
//   ethnie.descriptif d'une ethnie qui a un don (R375 : le texte d'un don d'ethnie se modifie sur le don de la race) -> race_don.texte du don lié ;
//   les cases du tableau des Drakos que la vue v_race_don_tableau_cellule rend depuis l'ethnie (colonnes `derive`) -> plus de ligne : elles se lisent sur
//   ethnie.libelle (en-tête « libelle »), ethnie.bonus_ap et bonus_am (« ap_am »), ethnie_resistance rang 1 (« resistance »).
// Un lot passé reste rejouable et annulable (R291) : une écriture d'avant est traduite vers le don ou sautée, comme lib/lignes-d-avant-0163.mjs. Un lot NEUF qui vise
// l'un de ces endroits est refusé avec le chemin à suivre (`refusDeLAncienEndroit`). Les fonctions reçoivent la base (lecture seule) ; sur une base d'avant la
// 0166 (sans les vues), rien n'est traduit ni refusé.

const estUnObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const vueExiste = (db, nom) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'view' AND name = ?").get(nom));

/** Le don (race_don.id) lié à l'ethnie, ou null : une ethnie a au plus un don (index unique de la 0166). */
export function donDeLEthnie(db, ethnieId) {
  if (typeof ethnieId !== 'string' || !vueExiste(db, 'v_ethnie_descriptif')) return null;
  return db.prepare('SELECT don_id FROM v_ethnie_descriptif WHERE ethnie_id = ?').get(ethnieId)?.don_id ?? null;
}

/** Vrai quand la case (race, ligne, colonne) n'a pas de ligne stockée et que la vue la lit sur l'ethnie ; rend alors `derive` de sa colonne, sinon null. */
export function deriveDeLaCase(db, raceId, ligne, colonne) {
  if (!vueExiste(db, 'v_race_don_tableau_cellule')) return null;
  const rendue = db.prepare('SELECT derivee FROM v_race_don_tableau_cellule WHERE race_id = ? AND ligne = ? AND colonne = ?').get(raceId, ligne, colonne);
  if (!rendue || rendue.derivee !== 1) return null;
  return db.prepare('SELECT derive FROM race_don_tableau_colonne WHERE race_id = ? AND rang = ?').get(raceId, colonne)?.derive ?? null;
}

const OU_LIRE = {
  libelle: 'ethnie.libelle de l’ethnie de la ligne',
  ap_am: 'ethnie.bonus_ap et ethnie.bonus_am de l’ethnie de la ligne',
  resistance: 'ethnie_resistance (rang 1, cible_brut) de l’ethnie de la ligne',
};

/**
 * Le refus (texte en français) d'une opération de lot ({ table, cle, operation, apres }) qui écrit un endroit retiré par la 0166, avec où écrire à la place ;
 * null si elle n'en vise aucun.
 */
export function refusDeLAncienEndroit(db, o) {
  if (!estUnObjet(o)) return null;
  if (o.table === 'ethnie' && ['modifier', 'inserer'].includes(o.operation) && estUnObjet(o.apres) && o.apres.descriptif !== undefined && o.apres.descriptif !== null) {
    const don = donDeLEthnie(db, o.cle?.id);
    if (don) return `Le descriptif d’une ethnie qui a un don est celui du don (R375) : cette ethnie en a un, le texte se modifie sur race_don.texte du don ${don}.`;
  }
  if (o.table === 'race_don_tableau_cellule' && estUnObjet(o.cle)) {
    const derive = deriveDeLaCase(db, o.cle.race_id, o.cle.ligne, o.cle.colonne);
    if (derive) {
      return `Cette case du tableau (ligne ${o.cle.ligne}, colonne ${o.cle.colonne}) est lue sur l’ethnie de sa ligne et n’a plus de valeur propre : modifier ${OU_LIRE[derive] ?? 'l’ethnie'}.`;
    }
  }
  return null;
}

const lire = (t) => (t === null || t === undefined ? t : JSON.parse(t));
const ecrire = (v) => (v === null || v === undefined ? v : JSON.stringify(v));
const sansDescriptif = (l) => (estUnObjet(l) ? Object.fromEntries(Object.entries(l).filter(([c]) => c !== 'descriptif')) : l);

/**
 * Une ligne du journal ou de l'historique ({ table_nom, cle, operation, avant, apres } : cle, avant et apres en texte JSON) à la forme d'aujourd'hui :
 *   - ethnie.descriptif d'une ethnie à don : une modification qui ne porte que lui devient celle de race_don.texte (même avant, même après) ; mêlé à d'autres
 *     colonnes (modification ou insertion), l'écriture est scindée : la tête garde les autres colonnes sur l'ethnie, et `suite` (tableau) porte le descriptif en
 *     modification de race_don.texte (`suite: true`, même lot et même rang : edition-journal.mjs#rejouerUneFois et serveur/edition.mjs#adaptateurDuJournalEclate
 *     la lisent). Une ethnie sans don au moment du rejeu (le don n'existe pas encore) garde son descriptif tel quel : rien ne se perd en silence (la base ou le contrôle
 *     du rejeu dit si le descriptif ne peut pas s'y écrire) ;
 *   - une case du tableau lue sur l'ethnie : l'écriture est sautée (`sansEffet` : « intégrée », rien d'écrit).
 * Telle quelle dans tous les autres cas, et sur une base d'avant la 0166.
 */
export function ecritureDAvant0166(db, m) {
  if (!estUnObjet(m)) return m;
  if (m.table_nom === 'ethnie' && ['modifier', 'inserer'].includes(m.operation)) {
    const avant = lire(m.avant);
    const apres = lire(m.apres);
    if (!estUnObjet(apres) || !('descriptif' in apres)) return m;
    const don = donDeLEthnie(db, lire(m.cle)?.id);
    if (!don) return m;
    const seul = (l) => !estUnObjet(l) || Object.keys(l).every((c) => c === 'descriptif');
    if (m.operation === 'modifier' && seul(apres) && seul(avant)) {
      if (apres.descriptif === null) return { ...m, sansEffet: true };
      return {
        ...m, table_nom: 'race_don', cle: ecrire({ id: don }),
        avant: avant && 'descriptif' in avant ? ecrire({ texte: avant.descriptif }) : m.avant, apres: ecrire({ texte: apres.descriptif }),
      };
    }
    // mêlé à d'autres colonnes : on scinde. La tête reste sur l'ethnie sans le descriptif ; `suite` (écriture rendue en plus, même lot et même rang) porte le
    // descriptif en modification de race_don.texte (R375). Un descriptif vidé (null) n'a rien à écrire sur le don.
    const reste = sansDescriptif(apres);
    const suite = apres.descriptif === null ? [] : [{
      ...m, table_nom: 'race_don', cle: ecrire({ id: don }), operation: 'modifier', suite: true,
      avant: estUnObjet(avant) && 'descriptif' in avant ? ecrire({ texte: avant.descriptif }) : null, apres: ecrire({ texte: apres.descriptif }),
    }];
    const tete = Object.keys(reste).length ? { ...m, avant: ecrire(sansDescriptif(avant)), apres: ecrire(reste) } : { ...m, sansEffet: true };
    return suite.length ? { ...tete, suite } : tete;
  }
  if (m.table_nom === 'race_don_tableau_cellule') {
    const cle = lire(m.cle);
    if (estUnObjet(cle) && deriveDeLaCase(db, cle.race_id, cle.ligne, cle.colonne)) return { ...m, sansEffet: true };
  }
  return m;
}
