// Page Armes, /ressources/armes/ (du 2026-10-16 au 2026-10-29, l'onglet Armes de la page /ressources/equipement/ ; demande du propriétaire, 2026-10-13) : chargée depuis les
// tables de la base, jamais depuis son Markdown (qui ne sert plus qu'à la recherche et aux [[liens]] : lib/corps-armes.mjs). Un tableau par famille
// d'armes (bandeau de l'onglet), sans les armes de monstres (« Ne pas tenir compte des armes de monstres » : la famille sans maîtrise, décision
// R45) ; à côté, la fiche de l'arme choisie, les matériaux et les améliorations. Les armes élémentaires (décision R401, migration 0165) sont rangées
// avec la famille de leur arme de base (familles[].armes_elementaires) ; la colonne de coût élémentaire du tableau d'amélioration est celle de R167.
// Sans dépendance (sauf lib/corps-armes.mjs, pur) : `chargerArmes` reçoit la base ouverte par lib/donnees.mjs.
import { mainsDUneArmeElementaire } from './arme-champs.mjs';
import { MATERIAU_PAR_DEFAUT } from './arme-forge.mjs';
import { PAGE_DES_ARMES } from './corps-armes.mjs';
import { liensDesValeursFermees } from './mots-cles-des-valeurs.mjs';

export { PAGE_DES_ARMES };

const lignes = (db, sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));

// le rendu de la page (lib/armes-rendu.mjs) : l'ancre d'une arme, la phrase des armes de départ dans le panneau de règles
export { ancreDArme, avecPhraseDesArmesDeDepart } from './armes-rendu.mjs';
/** Ancre HTML d'un matériau : « materiau-titane ». */
export const ancreDeMateriau = (id) => `materiau-${String(id).slice(String(id).lastIndexOf(':') + 1)}`;

/**
 * Les listes dont les rendus des cellules ont besoin (lib/armes-rendu.mjs) : les mêmes que le service donne au mode modification
 * (serveur/edition.mjs#listes) — compétences et caractéristiques (couleur et infobulle de la compétence), types d'armes (libellé, dé, règle du dé,
 * portée par défaut ; aussi la liste du champ « Type »), solidité de base des armes (constante de l'onglet).
 */
export function contexteDesArmes(db) {
  return {
    competences: lignes(db, 'SELECT id, nom, caracteristique_id, ordre FROM competence ORDER BY ordre'),
    caracteristiques: lignes(db, 'SELECT id, nom FROM caracteristique ORDER BY ordre'),
    typesDArmes: lignes(db, 'SELECT id AS valeur, nom AS libelle, de, de_regle, portee_min, portee_max FROM arme_type ORDER BY nom'),
    soliditeDesArmes: db.prepare("SELECT valeur FROM regle_constante WHERE id = 'arme.solidite_base'").get()?.valeur ?? null,
  };
}

/** Les qualités des gemmes d'un coût élémentaire (amelioration_equipement.cout_gemmes_qualite), dans l'ordre du tableau. */
export const QUALITES_DES_GEMMES = Object.freeze(['commune', 'raffinee', 'parfaite']);

/**
 * Le coût élémentaire cumulé de chaque niveau d'amélioration d'arme (décision R167 : « le coût est cumulatif (du 0 au +2 : 1 + 2 = 3 gemmes communes),
 * l'effet est celui de la ligne ») : pour le niveau N, la somme des lignes 1 à N, par qualité de gemme, et les pièces élémentaires. `ameliorations` : les
 * lignes de cible « arme », dans l'ordre des niveaux. Rend [{ niveau, gemmes: { commune, raffinee, parfaite }, pieces_elementaires }].
 */
export function coutsElementairesCumules(ameliorations) {
  const total = { gemmes: Object.fromEntries(QUALITES_DES_GEMMES.map((q) => [q, 0])), pieces_elementaires: 0 };
  return [...ameliorations].sort((a, b) => a.niveau - b.niveau).map((a) => {
    if (a.cout_gemmes_qualite) total.gemmes[a.cout_gemmes_qualite] += a.cout_gemmes ?? 0;
    total.pieces_elementaires += a.cout_pieces_elementaires ?? 0;
    return { niveau: a.niveau, gemmes: { ...total.gemmes }, pieces_elementaires: total.pieces_elementaires };
  });
}

/**
 * Les données de la page :
 *   familles      : les bandeaux à maîtrise (ordre de l'onglet), même sans arme (une famille créée sur le site de dev, R159), chacun { id, nom, de_brut, note_brut,
 *                   cout_libelle, categorie, armes: [lignes arme], armes_elementaires } ;
 *                   categorie : 'contact' ou 'distance' (arme_famille.categorie, décision R127) — le menu latéral de la page Armes la range (mêlée puis distance) ;
 *                   armes_elementaires (décision R401, migration 0165 : 42 armes, 3 par magie, chacune issue d'UNE arme de base) : celles dont l'arme de base est
 *                   listée dans cette famille, dans l'ordre du tableau (arme_elementaire.ordre), chacune { id, nom, arme_id (l'arme de base), arme_nom, magie_id,
 *                   magie (son nom), magie_ordre (le rang de sa magie, celui du menu des magies : le tri du tableau « Armes élémentaires », R485), mains
 *                   (arme-champs.mjs#mainsDUneArmeElementaire), bonus_degats (« +13 dégâts »), effet (la 1re ligne de la case
 *                   Effet, telle qu'écrite), capacite_nom, capacite_mode, capacite_texte, remarque, de (celui de l'arme de base ; null pour un pugilat « selon la
 *                   Force » : alors de_regle, la règle écrite du type), de_regle, portee_min, portee_max (celles du tableau si elles y sont écrites, sinon celles
 *                   de l'arme de base : arme puis type), portee_ecrite (vrai : la portée vient de l'arme élémentaire), types_degats (ses types physiques,
 *                   arme_elementaire_degats, ordre alphabétique ; le type de sa magie s'y ajoute, magie_id ; vide : seul celui de sa magie), competences (ids au
 *                   choix du porteur, celles du type de l'arme de base, arme_elementaire_type_competence, dans l'ordre de la table competence),
 *                   gemme: { id, nom } (la gemme de sa magie, table gemme : « les gemmes sont celles de la magie », R167 ; null si la magie n'en a pas) } ;
 *   materiaux     : [{ ligne (materiau_arme), nom, prix (celui de la ressource : R62), defaut (le fer) }] dans l'ordre de l'onglet ;
 *   ameliorations : les lignes amelioration_equipement de cible « arme », par niveau : UN tableau pour l'arme du catalogue et l'arme élémentaire (décision
 *                   R167, migration 0081), le coût matériel (cout_brut, cout_ro, cout_materiaux) et le coût élémentaire (cout_elementaire_brut, cout_gemmes,
 *                   cout_gemmes_qualite, cout_pieces_elementaires) de chaque niveau, et son effet (bonus_degats, bonus_cran) ;
 *   couts_elementaires : le coût élémentaire cumulé du 0 au +N, par niveau (coutsElementairesCumules) ;
 *   solidite_elementaire : la solidité de base d'une arme élémentaire (regle_constante « piece_elementaire.solidite_base », celle de toute pièce élémentaire ; R167 : « 4 crans + les
 *                   crans de la ligne d'amélioration choisie ») ;
 *   page          : { titre, resume, corps_md } de la page « Armes » ;
 *   liens         : { degats, magies } (lib/mots-cles-des-valeurs.mjs#liensDesValeursFermees, migration 0125) : le mot-clé du glossaire de chaque type de dégâts
 *                   (`liens.degats.taille`, `.estoc`, `.frappe` ; `feu`, `eau`, `glace` : celui de leur magie) et de chaque magie (`liens.magies[magie_id]`,
 *                   `texte` : son nom court), ou null ; la page en fait des balises.
 */
export function chargerArmes(db) {
  const armes = lignes(db, 'SELECT * FROM arme ORDER BY famille_id, ordre');
  const competencesDesTypes = lignes(db, `SELECT c.type_id, c.competence_id FROM arme_elementaire_type_competence c JOIN competence k ON k.id = c.competence_id
                                          ORDER BY c.type_id, k.ordre`);
  const degats = lignes(db, 'SELECT arme_elementaire_id, type_degats FROM arme_elementaire_degats ORDER BY arme_elementaire_id, type_degats');
  const elementaires = lignes(db, `SELECT e.id, e.nom, e.arme_id, a.nom AS arme_nom, a.famille_id, a.type_id, a.mains AS mains_de_base, e.magie_id, m.nom AS magie, m.ordre AS magie_ordre, e.deux_mains, e.bonus_degats,
                                          e.effet_brut AS effet, e.capacite_nom, e.capacite_mode, e.capacite_texte, e.remarque, COALESCE(a.de, t.de) AS de, t.de_regle,
                                          COALESCE(e.portee_min, a.portee_min, t.portee_min) AS portee_min, COALESCE(e.portee_max, a.portee_max, t.portee_max) AS portee_max,
                                          e.portee_min IS NOT NULL AS portee_ecrite, g.ressource_id AS gemme_id, r.nom AS gemme_nom
                                   FROM arme_elementaire e JOIN magie m ON m.id = e.magie_id JOIN arme a ON a.id = e.arme_id JOIN arme_type t ON t.id = a.type_id
                                   LEFT JOIN gemme g ON g.magie_id = e.magie_id LEFT JOIN ressource r ON r.id = g.ressource_id
                                   ORDER BY e.ordre`)
    .map(({ gemme_id, gemme_nom, deux_mains, mains_de_base, portee_ecrite, type_id, ...e }) => ({
      ...e, mains: mainsDUneArmeElementaire({ deux_mains, famille_id: e.famille_id, mains_de_base }), portee_ecrite: portee_ecrite === 1,
      types_degats: degats.filter((d) => d.arme_elementaire_id === e.id).map((d) => d.type_degats),
      competences: competencesDesTypes.filter((c) => c.type_id === type_id).map((c) => c.competence_id),
      gemme: gemme_id ? { id: gemme_id, nom: gemme_nom } : null,
    }));
  // toutes les familles à maîtrise, même sans arme : une famille créée sur le site de dev (décision R159) a son entrée du menu et son tableau dès sa création ;
  // une arme élémentaire est rangée avec la famille de son arme de base (décision R401)
  const familles = lignes(db, 'SELECT id, nom, de_brut, note_brut, cout_libelle, categorie FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre')
    .map((f) => ({
      ...f, armes: armes.filter((a) => a.famille_id === f.id),
      armes_elementaires: elementaires.filter((e) => e.famille_id === f.id).map(({ famille_id, ...e }) => e),
    }));
  // le fer : le matériau par défaut (décision R49 : « son matériau (par défaut le fer) »), par son id figé (arme-forge.mjs#MATERIAU_PAR_DEFAUT : un renommage
  // sur le site de dev ne le perd pas)
  // le prix : celui de la ressource (décision R62 : la page « Composants » est la seule source des matériaux)
  const materiaux = lignes(db, 'SELECT m.*, r.nom, r.prix_brut AS prix FROM materiau_arme m JOIN ressource r ON r.id = m.ressource_id ORDER BY m.ordre')
    .map(({ nom, prix, ...ligne }) => ({ ligne, nom, prix, defaut: ligne.ressource_id === MATERIAU_PAR_DEFAUT }));
  const ameliorations = lignes(db, "SELECT * FROM amelioration_equipement WHERE cible = 'arme' ORDER BY niveau");
  const solidite = db.prepare("SELECT valeur FROM regle_constante WHERE id = 'piece_elementaire.solidite_base'").get();
  const page = db.prepare('SELECT titre, resume, corps_md FROM page WHERE id = ?').get(PAGE_DES_ARMES) ?? null;
  return {
    familles, materiaux, ameliorations, couts_elementaires: coutsElementairesCumules(ameliorations), solidite_elementaire: solidite?.valeur ?? null,
    page: page ? { ...page } : null,
    liens: liensDesValeursFermees(db),
  };
}
