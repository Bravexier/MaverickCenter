// Les valeurs fermées de la base que le site affiche comme une balise du glossaire (migration 0125, demande du propriétaire : « Tous les liens communs,
// j'aimerais que tu les lies aux mots clés (ceux du glossaire) », « si ils existent ») : un type de dégâts (taille, estoc, frappe), une magie, une caractéristique et une compétence (migration 0142). Une seule
// fonction de résolution pour toutes les pages (armes, armures, bestiaire, magies, fiche) : elle lit type_degats.mot_cle_id et le mot-clé de la page de la magie (migration 0150) et rend le
// mot-clé dont une balise a besoin (gras, définition en infobulle), ou null — une valeur sans mot-clé (physique, sonore) reste sans lien.
//   - Une magie s'affiche par son nom court (magie.nom : « Feu ») avec l'infobulle de son mot-clé (« Magie du Feu ») : `texte` = le nom court.
//   - feu, eau, glace (une attaque de créature, type_degats.magie_id) sont liés à la magie du même nom : leur lien est celui de la magie, `texte` = son nom court.
//   - taille, estoc, frappe : `texte` = null (la page garde son libellé), le mot-clé est celui de type_degats.mot_cle_id.
// Pur, sans dépendance navigateur ni Astro : la base est passée par l'appelant, qui la lit à chaque appel (le service, dont la base change d'un lot à
// l'autre, n'a donc aucun cache à invalider). Une base d'avant la migration 0125 n'a ni la table ni la colonne : aucun lien.
//   - Une caractéristique et une compétence (caracteristique.mot_cle_id, competence.mot_cle_id, migration 0142) : `texte` = null (la page garde son libellé) ; une base
//     d'avant la 0142 n'a pas la colonne : l'objet correspondant reste vide.
//   - Les mains d'une arme (arme.mains, décision R504) : aucune colonne ne les lie, le mot-clé est retrouvé par sa clé (arme-champs.mjs#MAINS), ou par une clé
//     qu'il a quittée ; `texte` = null (la page garde son libellé).
import { MAINS } from './arme-champs.mjs';
import { lireUnMotCle } from './mots-cles-db.mjs';
import { classeDuMotCle } from './mots-cles-liens.mjs';

const existe = (db, table) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));
const aLaColonne = (db, table, colonne) => Boolean(db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name = ?').get(table, colonne));

/**
 * Le lien d'une valeur fermée avec son mot-clé : { id (du mot-clé), cle (ce que cite une balise : `{{cle}}`, `{{cle|texte}}`), libelle, description (''
 * sans), couleur, classe (la classe de couleur du mot-clé, null sans couleur : lib/mots-cles-liens.mjs#classeDuMotCle), url, icone, texte (le texte à
 * afficher quand il n'est pas celui de la page : le nom court d'une magie ; null sinon), magie_id (la magie, ou null) }.
 */
const lienDe = (m, { texte = null, magie_id = null } = {}) => ({
  id: m.id, cle: m.cle, libelle: m.libelle, description: m.description ?? '', couleur: m.couleur ?? null, classe: classeDuMotCle({ id: m.id, couleur: m.couleur }),
  url: m.url ?? null, icone: m.icone ?? null, texte, magie_id,
});

/** Le mot-clé de clé `cle`, sinon celui qui l'a quittée ; null sans l'un ni l'autre. */
function motCleDeCle(db, cle) {
  const trouve = db.prepare('SELECT id FROM mot_cle WHERE cle = ?').get(cle)
    ?? (existe(db, 'mot_cle_ancienne_cle') ? db.prepare('SELECT mot_cle_id AS id FROM mot_cle_ancienne_cle WHERE cle = ?').get(cle) : null);
  return trouve ? lireUnMotCle(db, trouve.id) : null;
}

/**
 * Les liens de toutes les valeurs fermées : { degats: { [type de dégâts]: lien | null }, magies: { [id de magie]: lien | null },
 * caracteristiques: { [id de caracteristique]: lien | null }, competences: { [id de competence]: lien | null } } — chaque type de dégâts de type_degats, chaque
 * magie, caractéristique et compétence y a sa clé (null sans mot-clé ; objet vide si la colonne n'existe pas encore) ; et mains : { une, deux, une_ou_deux },
 * null sans mot-clé. Un lien est celui de lienDe ci-dessus.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function liensDesValeursFermees(db) {
  const sortie = { degats: {}, magies: {}, caracteristiques: {}, competences: {}, mains: {} };
  if (!existe(db, 'mot_cle') || !aLaColonne(db, 'mot_cle', 'cle')) return sortie;
  for (const { valeur, cle } of MAINS) {
    const m = motCleDeCle(db, cle);
    sortie.mains[valeur] = m ? lienDe(m) : null;
  }
  // le mot-clé d'une magie est celui de sa page (même id ; migration 0150) : « magie » est liée quand la page porte la colonne
  const tablesLiees = ['magie', 'type_degats', 'caracteristique', 'competence']
    .filter((t) => existe(db, t) && aLaColonne(db, t === 'magie' ? 'page' : t, 'mot_cle_id'));
  if (!tablesLiees.length) return sortie;
  // le libellé, la définition, la couleur, l'adresse et l'icône d'un mot-clé se lisent sur son élément depuis la migration 0136 (lireUnMotCle)
  const ids = db.prepare(tablesLiees.map((t) => (t === 'magie' ? 'SELECT p.mot_cle_id FROM magie m JOIN page p ON p.id = m.id WHERE p.mot_cle_id IS NOT NULL'
    : `SELECT mot_cle_id FROM ${t} WHERE mot_cle_id IS NOT NULL`)).join(' UNION ')).all().map((r) => r.mot_cle_id);
  const motsCles = new Map(ids.map((id) => lireUnMotCle(db, id)).filter(Boolean).map((m) => [m.id, m]));
  // caractéristiques et compétences : leur propre mot-clé, texte null (la page garde son libellé)
  for (const [table, cle] of [['caracteristique', 'caracteristiques'], ['competence', 'competences']]) {
    if (!tablesLiees.includes(table)) continue;
    for (const r of db.prepare(`SELECT id, mot_cle_id FROM ${table} ORDER BY id`).all()) {
      sortie[cle][r.id] = motsCles.has(r.mot_cle_id) ? lienDe(motsCles.get(r.mot_cle_id)) : null;
    }
  }
  if (!tablesLiees.includes('magie')) return sortie;
  for (const g of db.prepare('SELECT m.id, m.nom, p.mot_cle_id FROM magie m LEFT JOIN page p ON p.id = m.id ORDER BY m.ordre').all()) {
    const m = motsCles.get(g.mot_cle_id);
    sortie.magies[g.id] = m ? lienDe(m, { texte: g.nom, magie_id: g.id }) : null;
  }
  if (!tablesLiees.includes('type_degats')) return sortie;
  for (const t of db.prepare('SELECT id, mot_cle_id, magie_id FROM type_degats ORDER BY id').all()) {
    // feu, eau, glace : la magie du même nom (son mot-clé, son nom court) ; les autres : leur propre mot-clé, ou rien
    if (t.magie_id !== null) sortie.degats[t.id] = sortie.magies[t.magie_id] ?? null;
    else sortie.degats[t.id] = motsCles.has(t.mot_cle_id) ? lienDe(motsCles.get(t.mot_cle_id)) : null;
  }
  return sortie;
}

/** Le lien du type de dégâts `id` (taille, estoc, frappe, feu…) dans `liens` (liensDesValeursFermees), ou null. */
export const lienDuTypeDeDegats = (liens, id) => liens?.degats?.[id] ?? null;

/** Le lien de la magie `id` (l'id de sa page : « magies/magie-du-feu ») dans `liens` (liensDesValeursFermees), ou null. */
export const lienDeLaMagie = (liens, id) => liens?.magies?.[id] ?? null;

/** Le lien de la caractéristique `id` (force, agilite…) dans `liens` (liensDesValeursFermees), ou null. */
export const lienDeLaCaracteristique = (liens, id) => liens?.caracteristiques?.[id] ?? null;

/** Le lien de la compétence `id` dans `liens` (liensDesValeursFermees), ou null. */
export const lienDeLaCompetence = (liens, id) => liens?.competences?.[id] ?? null;
