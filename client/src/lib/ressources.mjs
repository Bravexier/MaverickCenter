// Registre des ressources de l'API REST (/api/v1/, docs/api.md ; demande du propriétaire : « une entrée pour TOUS les éléments possibles, avec une
// API REST et un CRUD ») : chaque élément du jeu rangé dans la base, rangé une seule fois, dans un module. Module pur (ni node:fs ni navigateur) : lu
// par le service (serveur/ressources.mjs, et serveur/metriques.mjs pour les gabarits des routes) et par la description OpenAPI (serveur/openapi.mjs),
// qui le donne aux outils externes ; aucune page du site ne le lit.
//
// Une ressource ne fait que DÉCRIRE une table de la base (et ce qui n'existe qu'avec elle) ; elle n'écrit rien elle-même. Toute écriture de l'API
// passe par le service d'édition (serveur/edition.mjs#enregistrer : un lot du journal, livré par la mise à jour) :
//   - modifier (PATCH) : les colonnes de TABLES (lib/edition-modele.mjs) de la table principale et de ses extensions, et les clés de CHAMPS_HORS_COLONNES
//     de la table principale (la magie d'un don qui passe à « Variable », R181 : catalogue `hors_colonnes`), rien d'autre ;
//   - créer (POST) : l'entité ENTITES nommée par `ecriture.creer` (ses champs, ses refus, son identifiant tiré du nom puis figé) ;
//   - supprimer (DELETE) : l'entité ENTITES nommée par `ecriture.supprimer` (qui doit avoir `suppression`), avec ses retraits des fiches (R42…) ;
//   - ou une opération du lot (`operations`, `actions` : OPERATIONS_DU_LOT) quand le site de dev écrit la table par elle et non par TABLES ou ENTITES
//     (cases des relations entre peuples, magies innées d'une race, catégories d'un événement, valeurs propres d'une capacité de monstre, fusion de
//     deux mots-clés, ordre du menu d'un onglet des Règles) : serveur/ressources.mjs#TRADUCTIONS traduit la requête en cette opération.
// Une ressource sans `ecriture` ni opération, et dont aucune table n'est dans TABLES, est en lecture seule : l'API le dit (405) au lieu d'écrire en SQL
// direct.
//
// Forme d'une ressource (les modules la déclarent dans lib/ressources/<module>.mjs) :
//   cle        segment d'adresse, unique, minuscules et tirets (« dons-de-classe ») : /api/v1/<cle>/
//   nom, noms  libellés au singulier et au pluriel (« Don de classe », « Dons de classe »)
//   description une phrase : ce que c'est (et d'où ça vient), pour la documentation
//   table      table principale ; son nom de colonne de libellé : `libelle` (défaut : nom, titre ou libelle, la première qui existe)
//   condition  facultatif : sous-ensemble d'une table partagée par plusieurs ressources, { colonne: [valeurs] } (IN) ou { colonne: { sauf: [valeurs] } }
//   extensions facultatif : tables 1:1 qui complètent une ligne, [{ table, parent: { <colonne de l'extension>: <colonne de la table principale> } }]
//   enfants    facultatif : tables 1:n, sous-ressources /api/v1/<cle>/<id>/<enfant.cle>/ :
//              [{ cle, nom, noms, table, parent: { <colonne de l'enfant>: <colonne du parent> }, tri?, ecriture?, lectureSeule?, description? }]
//   liste      colonnes rendues dans une liste (défaut : la clé, le libellé et les colonnes courtes non textuelles)
//   recherche  colonnes lues par ?q= (défaut : le libellé)
//   tri        tri par défaut d'une liste (colonne, « -colonne » = décroissant ; défaut : le libellé, puis la clé)
//   ecriture   facultatif : { creer?: <clé d'ENTITES>, supprimer?: <clé d'ENTITES>, cleSuppression?: { <colonne de l'entité>: <colonne de la ligne> },
//              parentCreation?: { <champ de l'entité>: <colonne du parent> } (enfants : le parent pris dans l'adresse),
//              cleCreee?: <colonne> (la colonne de la clé qui reçoit l'id rendu par la création, `crees[].id` d'enregistrer ; défaut : la seule
//              colonne de la clé primaire que le parent ne donne pas),
//              champsFiges?: { <champ de création>: <raison> | { raison, si: { <champ>: [valeurs du corps] } } } (champs d'ENTITES que l'API refuse,
//              toujours ou pour ces valeurs : le service les accepterait mais la page ne les montre pas),
//              exiges?: { <champ>: <hors de quel cas> } (champs qu'ENTITES ne dit pas requis mais que le service exige, sauf dans ce cas : l'exemple de
//              la documentation les remplit),
//              exemple?: { <champ>: <valeur> | { ligneDe: <table>, ou?: { <colonne>: <valeur> } } } (ce que l'exemple de la documentation donne à ce
//              champ, quand la valeur qu'il prendrait serait refusée : une valeur, ou une ligne de cette table, avec ces valeurs, qu'aucune ligne de la
//              ressource ne cite),
//              limite?: { champ, table, nombre, regle } (au plus `nombre` lignes de la ressource par valeur de `champ`, l'identifiant d'une ligne de
//              `table` : l'exemple prend une ligne de `table` qui en a moins, sinon la documentation dit qu'il n'y en a pas) }
//   colonnesFigees facultatif : colonnes de la table principale (dans TABLES) que la ressource ne laisse pas modifier : { <colonne>: <raison> |
//              { raison, si: { <colonne de la ligne>: [valeurs] } } } — sans `si` : jamais (non modifiable au catalogue) ; avec : pour ces lignes seulement
//   operations facultatif : écritures faites par une opération du lot (OPERATIONS_DU_LOT) : { POST?: <op>, PATCH?: <op>, DELETE?: <op> } ; elles
//              remplacent, pour ces méthodes, TABLES et ENTITES ; leurs champs sont ceux de la traduction (serveur/ressources.mjs#TRADUCTIONS)
//   actions    facultatif : opérations du lot qui ne créent, ne modifient ni ne suppriment une ligne de la ressource, sur un élément :
//              [{ cle, nom, description, op }] → POST /api/v1/<cle>/<id>/<action.cle>/ (ressources seulement, pas les enfants)
//   lectureSeule facultatif : true = aucune écriture, même si la table est dans TABLES (pages typées, produits de leurs tables)
//   derivees   facultatif : tables refaites par le service quand la ligne change (jamais écrites par l'API), montrées en lecture dans le détail :
//              [{ table, parent: {...}, condition? }] — comme des enfants en lecture seule, sans sous-ressource ; une table partagée par condition peut
//              avoir la même dérivée dans chacune de ses ressources (chacune n'en montre que les lignes de ses éléments) ;
//              `condition` (même forme que celle d'une ressource) restreint les lignes montrées, et un `parent` vide les montre toutes à chaque élément
//
// Les tables qui ne sont pas des éléments (tables dérivées, journal, fiches de personnages servies par /api/personnages/…) sont dans HORS_RESSOURCE
// de leur module avec la raison ; test/ressources-registre.test.mjs exige que chaque table de data/schema.sql soit rangée une fois et une seule (une
// dérivée d'une table partagée, dans chacune de ses ressources), et que chaque ligne d'un enfant, d'une dérivée ou d'une extension ait son parent dans
// une ressource (condition comprise) : rien n'est hors d'atteinte.
import { ENTITES, TABLES } from './edition-modele.mjs';
import { ecritureSql } from './vocabulaires-du-bestiaire.mjs';
import { CATEGORIES } from './monstre-champs.mjs';
import { LIBELLES_CHAMP_NM, ORDRE_CHAMPS_NM } from './sort-maitrise.mjs';
import * as creation from './ressources/creation.mjs';
import * as regles from './ressources/regles.mjs';
import * as magie from './ressources/magie.mjs';
import * as equipement from './ressources/equipement.mjs';
import * as artisanat from './ressources/artisanat.mjs';
import * as univers from './ressources/univers.mjs';
import * as bestiaire from './ressources/bestiaire.mjs';
import * as wiki from './ressources/wiki.mjs';

/** Les modules de l'API, dans l'ordre de la documentation (et des tags de la description OpenAPI : serveur/openapi.mjs). */
export const MODULES = [
  { cle: 'creation', libelle: 'Création de personnage', ressources: creation.RESSOURCES, horsRessource: creation.HORS_RESSOURCE },
  { cle: 'regles', libelle: 'Règles de jeu', ressources: regles.RESSOURCES, horsRessource: regles.HORS_RESSOURCE },
  { cle: 'magie', libelle: 'Magie', ressources: magie.RESSOURCES, horsRessource: magie.HORS_RESSOURCE },
  { cle: 'equipement', libelle: 'Équipement', ressources: equipement.RESSOURCES, horsRessource: equipement.HORS_RESSOURCE },
  { cle: 'artisanat', libelle: 'Artisanat et ressources', ressources: artisanat.RESSOURCES, horsRessource: artisanat.HORS_RESSOURCE },
  { cle: 'univers', libelle: 'Univers', ressources: univers.RESSOURCES, horsRessource: univers.HORS_RESSOURCE },
  { cle: 'bestiaire', libelle: 'Bestiaire', ressources: bestiaire.RESSOURCES, horsRessource: bestiaire.HORS_RESSOURCE },
  { cle: 'wiki', libelle: 'Wiki et administration', ressources: wiki.RESSOURCES, horsRessource: wiki.HORS_RESSOURCE },
];

/** Toutes les ressources, chacune avec la clé de son module (`module`). */
export const RESSOURCES = MODULES.flatMap((m) => m.ressources.map((r) => ({ ...r, module: m.cle })));

const PAR_CLE = new Map(RESSOURCES.map((r) => [r.cle, r]));

/** La ressource de ce segment d'adresse, ou null. */
export function ressourceDe(cle) {
  return PAR_CLE.get(cle) ?? null;
}

/** Les tables rangées hors ressource, avec leur raison : { table: raison } (tous modules). */
/**
 * Les colonnes que la base ne stocke plus et que l'API calcule à la lecture, pour que la réponse garde sa forme (0150, B10 : `competence.libelle_fiche`, le nom suivi
 * de la lettre de la caractéristique). `sql` s'écrit sur la ligne `t` ; sur une base d'avant la migration, la colonne est stockée et rien ne change.
 */
/** Les minuscules accentuées du français et leur capitale : `upper` de SQLite ne change que l'ASCII, `toUpperCase` de JavaScript tout (nom_brut des monstres, 0170). */
export const EN_CAPITALES = Object.freeze([['à', 'À'], ['â', 'Â'], ['ä', 'Ä'], ['ç', 'Ç'], ['é', 'É'], ['è', 'È'], ['ê', 'Ê'], ['ë', 'Ë'], ['î', 'Î'], ['ï', 'Ï'], ['ô', 'Ô'], ['ö', 'Ö'],
  ['ù', 'Ù'], ['û', 'Û'], ['ü', 'Ü'], ['œ', 'Œ'], ['ÿ', 'Ÿ']]);
/** L'expression SQL d'une colonne en capitales : les lettres accentuées d'abord, puis `upper` (le reste, ASCII). Rend la même chose que `toUpperCase` pour les lettres de EN_CAPITALES. */
export const enCapitalesSql = (expression) => `upper(${EN_CAPITALES.reduce((e, [min, maj]) => `replace(${e}, '${min}', '${maj}')`, expression)})`;
const RANG_DE_LA_CARTE = Object.freeze({ type: 'INTEGER', sql: '(SELECT k.ordre_carte FROM caracteristique k WHERE k.id = t.caracteristique_id)' });
const PRIX_EN_RO_DU_MATERIAU = Object.freeze({
  prix: Object.freeze({ type: 'REAL', sql: '(SELECT r.prix_rf / 100.0 FROM ressource r WHERE r.id = t.ressource_id)' }),
  prix_brut: Object.freeze({
    type: 'TEXT',
    sql: "(SELECT CASE WHEN r.prix_rf % 100 = 0 THEN CAST(r.prix_rf / 100 AS TEXT) ELSE replace(CAST(r.prix_rf / 100.0 AS TEXT), '.', ',') END FROM ressource r WHERE r.id = t.ressource_id)",
  }),
});
export const COLONNES_CALCULEES = Object.freeze({
  // D9 : le rang d'une caractéristique sur la carte (F.P.V.S.I.A.) est celui de caracteristique.ordre_carte ; la réponse garde sa colonne `rang`
  // D2 : la tranche de score d'une case de butin (monstre_butin_tranche) ; la réponse garde score_min, score_max et score_brut (« 3-15 »)
  monstre_butin: Object.freeze({
    score_min: Object.freeze({ type: 'INTEGER', sql: '(SELECT s.score_min FROM monstre_butin_tranche s WHERE s.rang = t.rang)' }),
    score_max: Object.freeze({ type: 'INTEGER', sql: '(SELECT s.score_max FROM monstre_butin_tranche s WHERE s.rang = t.rang)' }),
    score_brut: Object.freeze({ type: 'TEXT', sql: "(SELECT s.score_min || '-' || s.score_max FROM monstre_butin_tranche s WHERE s.rang = t.rang)" }),
  }),
  // E8 : le test d'artisanat est constant par genre (recette_genre_test) ; la réponse d'une recette garde test_brut et ses deux caractéristiques (NULL : l'alchimie n'en a pas)
  recette: Object.freeze({
    test_brut: Object.freeze({ type: 'TEXT', sql: '(SELECT g.test_brut FROM recette_genre_test g WHERE g.genre = t.genre)' }),
    test_carac_1_id: Object.freeze({ type: 'TEXT', sql: '(SELECT g.test_carac_1_id FROM recette_genre_test g WHERE g.genre = t.genre)' }),
    test_carac_2_id: Object.freeze({ type: 'TEXT', sql: '(SELECT g.test_carac_2_id FROM recette_genre_test g WHERE g.genre = t.genre)' }),
  }),
  // E4 : la caractéristique, la valeur et la cible d'un attribut d'effet d'accessoire se lisent sur accessoire_effet_cible (rang 1) ; la réponse les garde
  accessoire_effet: Object.freeze({
    caracteristique_id: Object.freeze({ type: 'TEXT', sql: "(SELECT k.cible_id FROM accessoire_effet_cible k WHERE k.effet_id = t.id AND k.cible IN ('caracteristique', 'competence') ORDER BY k.rang LIMIT 1)" }),
    bonus_valeur: Object.freeze({ type: 'INTEGER', sql: "(SELECT k.valeur FROM accessoire_effet_cible k WHERE k.effet_id = t.id AND k.rang = 1 AND t.propriete_id = 'attributs' AND k.cible IN ('sante', 'barriere', 'chakra', 'initiative', 'vitesse'))" }),
    bonus_cible: Object.freeze({ type: 'TEXT', sql: "(SELECT CASE k.cible WHEN 'sante' THEN 'Santé' WHEN 'barriere' THEN 'Barrière' WHEN 'chakra' THEN 'Chakra' WHEN 'initiative' THEN 'Initiative' WHEN 'vitesse' THEN 'Vitesse' END FROM accessoire_effet_cible k WHERE k.effet_id = t.id AND k.rang = 1 AND t.propriete_id = 'attributs' AND k.cible IN ('sante', 'barriere', 'chakra', 'initiative', 'vitesse'))" }),
  }),
  // B1, C9, C10, E8 : les copies que la base ne stocke plus, calculées d'après ce qu'elles copiaient (la migration 0150 et la 0151 en gardent la preuve)
  magie: Object.freeze({ mot_cle_id: Object.freeze({ type: 'INTEGER', sql: '(SELECT p.mot_cle_id FROM page p WHERE p.id = t.id)' }) }),
  race_classe: Object.freeze({ valeur_brut: Object.freeze({ type: 'TEXT', sql: 'CAST(t.accessible AS TEXT)' }) }),
  race_magie: Object.freeze({ valeur_brut: Object.freeze({ type: 'TEXT', sql: 'CAST(t.accessible AS TEXT)' }) }),
  // 0182 (F9) : note_version.lot est devenu livraison_id (la livraison, pas un lot du journal) ; la réponse de l'API garde son champ `lot`
  note_version: Object.freeze({ lot: Object.freeze({ type: 'TEXT', sql: 't.livraison_id' }) }),
  // 0163 : race.sante et race.vitesse_terre n'ont plus de colonne, ce sont sante_depart et vitesse_sol (R13 : l'onglet de la race fait foi)
  race: Object.freeze({ sante: Object.freeze({ type: 'INTEGER', sql: 't.sante_depart' }), vitesse_terre: Object.freeze({ type: 'INTEGER', sql: 't.vitesse_sol' }) }),
  // 0168 (R366) : le plafond de bouclier d'une classe se calcule d'après ses lignes de maîtrise d'armure (vue v_classe_depart) ; la réponse garde sa colonne
  classe: Object.freeze({ bouclier_classe_max: Object.freeze({ type: 'INTEGER', sql: '(SELECT v.bouclier_classe_max FROM v_classe_depart v WHERE v.classe_id = t.id)' }) }),
  creature_bonus_npm: Object.freeze({
    texte_brut: Object.freeze({ type: 'TEXT', sql: "'+' || t.increment || ' ' || t.cible_brut || ' au niveau ' || t.niveau_magique || ' magique'" }),
  }),
  ethnie_resistance: Object.freeze({
    cible_type: Object.freeze({ type: 'TEXT', sql: "CASE WHEN t.cible_magie_id IS NOT NULL THEN 'magie' ELSE 'etat' END" }),
  }),
  materiau_armure: Object.freeze({
    type: Object.freeze({ type: 'TEXT', sql: '(SELECT m.type FROM materiau m WHERE m.ressource_id = t.ressource_id)' }),
    ordre: Object.freeze({ type: 'INTEGER', sql: '(SELECT r.ordre FROM ressource r WHERE r.id = t.ressource_id)' }),
    ...PRIX_EN_RO_DU_MATERIAU,
  }),
  // 0172 (R366, R379) : le prix d'un matériau est celui de sa ressource ; la réponse garde les colonnes retirées (le prix en RO d'une matière d'armure ou de bouclier
  // est ressource.prix_rf / 100, écrit comme la fiche : « 1,5 », « 20 »)
  materiau_bouclier: Object.freeze({ ...PRIX_EN_RO_DU_MATERIAU }),
  materiau_arme: Object.freeze({
    prix_brut: Object.freeze({ type: 'TEXT', sql: '(SELECT r.prix_brut FROM ressource r WHERE r.id = t.ressource_id)' }),
    prix_rf: Object.freeze({ type: 'INTEGER', sql: '(SELECT r.prix_rf FROM ressource r WHERE r.id = t.ressource_id)' }),
  }),
  // 0177 (B3, R372) : les drapeaux du mode redisaient type_brut (les mêmes expressions que leurs anciens CHECK) et bonus_maitrise recopiait les lignes de
  // sort_bonus_maitrise (lib/sort-maitrise.mjs#texteDeBonus : « <Colonne> : <passage> » dans l'ordre de lecture) ; la réponse d'un sort les garde
  sort: Object.freeze({
    ic_direct: Object.freeze({ type: 'INTEGER', sql: "(instr(t.type_brut, '(IC)') > 0)" }),
    ic_nm_min: Object.freeze({ type: 'INTEGER', sql: `(CASE ${[1, 2, 3].map((n) => `WHEN instr(lower(replace(t.type_brut, char(10), ' ')), 'ic pour ${n}') > 0 THEN ${n}`).join(' ')} END)` }),
    imparable: Object.freeze({ type: 'INTEGER', sql: "(instr(lower(t.type_brut), 'imparable') > 0)" }),
    inesquivable: Object.freeze({ type: 'INTEGER', sql: "(instr(lower(t.type_brut), 'inesquivable') > 0)" }),
    bonus_maitrise: Object.freeze({
      type: 'TEXT',
      sql: `(SELECT group_concat(CASE b.champ ${ORDRE_CHAMPS_NM.map((c) => `WHEN '${c}' THEN '${LIBELLES_CHAMP_NM[c]}'`).join(' ')} END || ' : ' || b.contexte, char(10)) `
        + `FROM (SELECT champ, contexte FROM sort_bonus_maitrise WHERE sort_id = t.id ORDER BY CASE champ ${ORDRE_CHAMPS_NM.map((c, i) => `WHEN '${c}' THEN ${i}`).join(' ')} END, rang) b)`,
    }),
  }),
  ingredient_alchimie: Object.freeze({ categorie: Object.freeze({ type: 'TEXT', sql: '(SELECT lower(r.section) FROM ressource r WHERE r.id = t.ressource_id)' }) }),
  creature_caracteristique: Object.freeze({ rang: RANG_DE_LA_CARTE }),
  // 0155 (R380) : la page d'un niveau d'amélioration est celle de sa cible (la réponse garde `page_id`) ; le total d'une cible se calcule de ses niveaux (v_amelioration_total)
  amelioration_equipement: Object.freeze({ page_id: Object.freeze({ type: 'TEXT', sql: '(SELECT c.page_id FROM amelioration_cible c WHERE c.id = t.cible)' }) }),
  amelioration_cible: Object.freeze(Object.fromEntries(['niveaux', 'cout_ro', 'cout_materiaux', 'gemmes_communes', 'gemmes_raffinees', 'gemmes_parfaites', 'pieces_elementaires']
    .map((c) => [c, Object.freeze({ type: 'INTEGER', sql: `(SELECT v.${c} FROM v_amelioration_total v WHERE v.cible = t.id)` })]))),
  monstre_caracteristique: Object.freeze({ rang: RANG_DE_LA_CARTE }),
  // 0169 (R377) : le type, l'alignement et l'échelle de puissance d'une carte sont ceux de son espèce ; la réponse garde ces colonnes (`echelle_brut` : l'écriture de
  // l'espèce sans son « EP », comme l'affiche la carte)
  monstre: Object.freeze({
    echelle_brut: Object.freeze({ type: 'TEXT', sql: "(SELECT CASE WHEN upper(substr(trim(e.ep_brut), 1, 2)) = 'EP' THEN trim(substr(trim(e.ep_brut), 3)) ELSE trim(e.ep_brut) END FROM monstre_espece e WHERE e.id = t.espece_id)" }),
    ep_min: Object.freeze({ type: 'INTEGER', sql: '(SELECT e.ep_min FROM monstre_espece e WHERE e.id = t.espece_id)' }),
    ep_max: Object.freeze({ type: 'INTEGER', sql: '(SELECT e.ep_max FROM monstre_espece e WHERE e.id = t.espece_id)' }),
    type_brut: Object.freeze({ type: 'TEXT', sql: `(SELECT ${ecritureSql('type', 'e')} FROM monstre_espece e WHERE e.id = t.espece_id)` }),
    alignement_brut: Object.freeze({ type: 'TEXT', sql: `(SELECT ${ecritureSql('alignement', 'e')} FROM monstre_espece e WHERE e.id = t.espece_id)` }),
    variable: Object.freeze({ type: 'INTEGER', sql: '(SELECT e.variable FROM monstre_espece e WHERE e.id = t.espece_id)' }),
    // 0170 : le nom de la carte en capitales (nom_brut n'est plus stockée ; SQLite ne met en capitales que l'ASCII, les lettres accentuées passent par EN_CAPITALES)
    nom_brut: Object.freeze({ type: 'TEXT', sql: enCapitalesSql('t.nom') }),
    // 0192 (R366) : le libellé de la catégorie (« Mini-boss ») est la référence ; categorie_ecriture ne garde que l'écriture qui en diffère
    categorie_brut: Object.freeze({
      type: 'TEXT',
      sql: `coalesce(t.categorie_ecriture, CASE t.categorie ${Object.entries(CATEGORIES).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ')} END)`,
    }),
  }),
  // 0192 (R366) : le type d'une attaque de créature est « de » + ses types liés (rang), sauf écriture d'origine (type_ecriture) ; la réponse garde `type_brut`
  creature_attaque: Object.freeze({
    type_brut: Object.freeze({
      type: 'TEXT',
      sql: "coalesce(t.type_ecriture, (SELECT 'de' || char(32) || group_concat(x.type, char(47)) FROM (SELECT type FROM creature_attaque_type WHERE attaque_id = t.id ORDER BY rang) x))",
    }),
  }),
  // 0170 (R366) : le libellé d'un type de dégâts d'attaque est le type lui-même ; sa magie est celle de type_degats (R298) ; la réponse garde `libelle` et `magie_id`
  creature_attaque_type: Object.freeze({
    libelle: Object.freeze({ type: 'TEXT', sql: 't.type' }),
    magie_id: Object.freeze({ type: 'TEXT', sql: '(SELECT d.magie_id FROM type_degats d WHERE d.id = t.type)' }),
  }),
  // 0153 : le rang de la ligne du tableau d'une classe (1…) est le rang de sa magie parmi celles du tableau, dans l'ordre de magie.ordre ; la réponse garde `annexe_rang`
  classe_annexe_entree: Object.freeze({
    annexe_rang: Object.freeze({
      type: 'INTEGER',
      sql: '(SELECT count(*) FROM (SELECT DISTINCT e2.magie_id FROM classe_annexe_entree e2 WHERE e2.classe_id = t.classe_id) d JOIN magie m2 ON m2.id = d.magie_id '
        + 'WHERE m2.ordre <= (SELECT m.ordre FROM magie m WHERE m.id = t.magie_id))',
    }),
  }),
  // 0154 : une valeur de capacité de carte et un type d'attaque citent leur parent par son id ; la réponse garde la carte et le rang (`monstre_id`, `rang` ; `monstre_id`, `attaque_rang`)
  monstre_capacite_valeur: Object.freeze({
    monstre_id: Object.freeze({ type: 'TEXT', sql: '(SELECT c.monstre_id FROM monstre_capacite c WHERE c.id = t.capacite_id)' }),
    rang: Object.freeze({ type: 'INTEGER', sql: '(SELECT c.rang FROM monstre_capacite c WHERE c.id = t.capacite_id)' }),
  }),
  // 0192 (R366) : le libellé d'un type d'attaque de carte est son type, sauf écriture d'origine (libelle_ecriture) ; la réponse garde `libelle`
  monstre_attaque_type: Object.freeze({
    libelle: Object.freeze({ type: 'TEXT', sql: 'coalesce(t.libelle_ecriture, t.type)' }),
    monstre_id: Object.freeze({ type: 'TEXT', sql: '(SELECT a.monstre_id FROM monstre_attaque a WHERE a.id = t.attaque_id)' }),
    attaque_rang: Object.freeze({ type: 'INTEGER', sql: '(SELECT a.rang FROM monstre_attaque a WHERE a.id = t.attaque_id)' }),
  }),
  // 0178 (B5, B4) : la portée d'un effet que le site de dev tient (onglet de magie ou de race) se lit de sa cible, sans deuxième magie ni commentaire (remarque) ; le libellé d'un
  // type de sort est celui du mot-clé du type (type_sort.mot_cle_id) ; la réponse garde ces colonnes
  mode_hyper_effet: Object.freeze({
    portee: Object.freeze({ type: 'TEXT', sql: "(CASE WHEN t.magie_id IS NOT NULL THEN 'magie' ELSE 'race' END)" }),
    magie2_id: Object.freeze({ type: 'TEXT', sql: 'CAST(NULL AS TEXT)' }),
    commentaire: Object.freeze({ type: 'TEXT', sql: 'CAST(NULL AS TEXT)' }),
    // 0186 (B-4, R366) : libelle recopiait le nom de sa magie ou de sa race ; la réponse garde la colonne, calculée d'après le nom lié
    libelle: Object.freeze({ type: 'TEXT', sql: 'COALESCE((SELECT m.nom FROM magie m WHERE m.id = t.magie_id), (SELECT r.nom FROM race r WHERE r.id = t.race_id))' }),
  }),
  // 0187 (B10, E6, R366) : les copies `*_brut` sans écart avec la valeur typée ou liée ne sont plus stockées ; la réponse garde la colonne, rendue d'après elle
  etat: Object.freeze({ type_brut: Object.freeze({ type: 'TEXT', sql: '(upper(substr(t.type, 1, 1)) || substr(t.type, 2))' }) }),
  meteo_effet: Object.freeze({ element_brut: Object.freeze({ type: 'TEXT', sql: '(SELECT m.nom FROM magie m WHERE m.id = t.element_magie_id)' }) }),
  magie_ethnie_secondaire: Object.freeze({ ethnie_brut: Object.freeze({ type: 'TEXT', sql: '(SELECT e.nom FROM ethnie e WHERE e.id = t.ethnie_id)' }) }),
  initiative_agilite: Object.freeze({ bonus_brut: Object.freeze({ type: 'TEXT', sql: "printf('%+d initiative', t.bonus)" }) }),
  mode_hyper_depassement: Object.freeze({
    tours_brut: Object.freeze({ type: 'TEXT', sql: "(t.tours || CASE WHEN t.tours > 1 THEN ' tours supplémentaires' ELSE ' tour supplémentaire' END)" }),
  }),
  // la cible d'un bonus de métier redisait la compétence liée (ou l'attribut : « INI », sans nom de compétence) ; sa clé est l'id de la compétence
  metier_bonus: Object.freeze({
    cible: Object.freeze({ type: 'TEXT', sql: '(SELECT c.nom FROM competence c WHERE c.id = t.competence_id)' }),
    cible_cle: Object.freeze({ type: 'TEXT', sql: 't.competence_id' }),
  }),
  type_sort: Object.freeze({ libelle: Object.freeze({ type: 'TEXT', sql: '(SELECT v.libelle FROM v_mot_cle v WHERE v.id = t.mot_cle_id)' }) }),
  sort_type: Object.freeze({ libelle: Object.freeze({ type: 'TEXT', sql: '(SELECT v.libelle FROM type_sort ts JOIN v_mot_cle v ON v.id = ts.mot_cle_id WHERE ts.id = t.type)' }) }),
  competence: Object.freeze({ libelle_fiche: Object.freeze({ type: 'TEXT', sql: "(SELECT t.nom || ' (' || k.lettre || ')' FROM caracteristique k WHERE k.id = t.caracteristique_id)" }) }),
});

/**
 * Les champs que le modèle d'édition écrit (lib/edition-modele.mjs#COLONNES_VIRTUELLES) mais que la table ne stocke plus : l'API les sert comme des colonnes
 * calculées (même forme) d'après la vue qui les rend, et le PATCH les découpe vers les lignes typées (0168 : les textes de départ d'une classe, v_classe_depart).
 */
export const COLONNES_VIRTUELLES_SERVIES = Object.freeze({
  classe: Object.freeze(Object.fromEntries(['maitrise_arme', 'maitrise_armure', 'inventaire_depart']
    .map((c) => [c, Object.freeze({ type: 'TEXT', sql: `(SELECT v.${c} FROM v_classe_depart v WHERE v.classe_id = t.id)` })]))),
  // 0170 (R377) : le type et l'alignement d'une espèce se lisent sur son vocabulaire (monstre_type, alignement) et se modifient en écriture d'origine (lib/vocabulaires-du-bestiaire.mjs)
  monstre_espece: Object.freeze({
    type_brut: Object.freeze({ type: 'TEXT', sql: ecritureSql('type', 't') }),
    alignement_brut: Object.freeze({ type: 'TEXT', sql: ecritureSql('alignement', 't') }),
  }),
  // 0176 (R366) : le type écrit et l'affinité écrite d'un ingrédient se rendent de ses colonnes typées (v_ingredient_alchimie) ; le PATCH les découpe (type, majeur, affinite_id)
  ingredient_alchimie: Object.freeze(Object.fromEntries(['type_brut', 'affinite_brut']
    .map((c) => [c, Object.freeze({ type: 'TEXT', sql: `(SELECT v.${c} FROM v_ingredient_alchimie v WHERE v.ressource_id = t.ressource_id)` })]))),
});

export const HORS_RESSOURCE = Object.assign({}, ...MODULES.map((m) => m.horsRessource));

/** L'enfant `cle` d'une ressource, ou null. */
export function enfantDe(ressource, cle) {
  return ressource?.enfants?.find((e) => e.cle === cle) ?? null;
}

/**
 * Le segment d'adresse d'une ligne : ses valeurs de clé, dans l'ordre des colonnes, encodées une à une (un id contient « / », « # », « : »…)
 * et jointes par « , » (clé composée : « 3,2 »).
 */
export function segmentDeCle(ligne, colonnes) {
  return colonnes.map((c) => encodeURIComponent(String(ligne[c]))).join(',');
}

/**
 * La clé d'une ligne d'après son segment d'adresse : { colonne: valeur } (null si le nombre de valeurs ne va pas). Une colonne INTEGER est relue
 * en nombre (`entieres`) : SQLite ne trouve pas « 2 » dans une colonne d'entiers STRICT.
 */
export function cleDuSegment(segment, colonnes, entieres = []) {
  const morceaux = String(segment).split(',');
  if (morceaux.length !== colonnes.length) return null;
  const cle = {};
  for (let i = 0; i < colonnes.length; i++) {
    let v;
    try {
      v = decodeURIComponent(morceaux[i]);
    } catch {
      return null;
    }
    if (entieres.includes(colonnes[i])) {
      if (!/^-?\d+$/.test(v)) return null;
      v = Number(v);
    }
    cle[colonnes[i]] = v;
  }
  return cle;
}

/**
 * Les opérations du lot du service d'édition (serveur/edition.mjs#OPERATIONS) qu'une ressource peut nommer dans `operations` ou `actions` : celles qui
 * écrivent des tables que ni TABLES ni ENTITES ne décrivent (test/ressources-registre.test.mjs : chacune existe au service, chacune est joignable).
 */
export const OPERATIONS_DU_LOT = ['relations', 'magies_innees', 'bornes_de_race', 'mensurations_de_race', 'categories', 'valeurs_de_capacite', 'fusionner_mots_cles', 'categories_mot_cle', 'synonymes_mot_cle', 'ordonner'];

/**
 * Les tables de lib/edition-modele.mjs#TABLES qu'aucune ressource ne laisse modifier directement (lectureSeule), avec la raison : le site de dev les
 * écrit par ses pages, et l'API par une autre voie (test/ressources-registre.test.mjs les exempte de « toute table de TABLES a sa ressource »).
 */
export const TABLES_SANS_ECRITURE_DIRECTE = Object.freeze({
  regles_onglet_entree: 'le menu d’un onglet des Règles reste en lecture seule (choix du leader-technique) : son ordre par l’action `ordre` de '
    + 'onglets-des-regles, une entrée naît et part avec sa page des Règles (pages-du-guide)',
});

/**
 * Les entités de lib/edition-modele.mjs#ENTITES qu'aucune ressource ne crée ni ne supprime : le site de dev et le lot de changements les écrivent
 * (op `creer`), l'API n'a pas de ressource pour elles (R385 : un onglet des Règles se crée par le service d'édition ou par un lot déposé, au strict
 * nécessaire ; il ne se supprime pas, hors l'annulation du lot qui l'a créé). test/ressources-registre.test.mjs les exempte.
 */
export const ENTITES_SANS_RESSOURCE = Object.freeze({
  onglet_des_regles: 'se crée par le service d’édition ou un lot déposé (opération `creer`) ; pas de ressource d’API (R385)',
});

/** Les méthodes qu'une opération du lot peut servir. */
const METHODES_D_OPERATION = ['POST', 'PATCH', 'DELETE'];

/** L'opération du lot qui sert cette méthode sur une ressource ou un enfant (`operations`), ou null (lecture seule : aucune). */
export function operationDe(r, methode) {
  return r.lectureSeule ? null : r.operations?.[methode] ?? null;
}

/** Les tables qu'une ressource (ou un enfant) peut modifier : la principale et ses extensions qui sont dans TABLES (sauf lecture seule). */
export function tablesModifiables(r) {
  if (r.lectureSeule) return [];
  return [r.table, ...(r.extensions ?? []).map((e) => e.table)].filter((t) => TABLES[t]);
}

/**
 * La raison qui fige une colonne de la table principale pour cette ligne (`colonnesFigees`), ou null : sans `ligne`, seule une colonne figée pour
 * toutes les lignes (sans `si`) l'est.
 */
export function colonneFigee(r, colonne, ligne = null) {
  const f = r.colonnesFigees?.[colonne];
  if (!f) return null;
  if (typeof f === 'string') return f;
  if (!ligne) return null;
  return Object.entries(f.si ?? {}).every(([c, valeurs]) => valeurs.includes(ligne[c])) ? f.raison : null;
}

/** La raison qui refuse un champ de création pour ce corps (`ecriture.champsFiges`), ou null ; sans `corps`, seul un champ toujours refusé l'est. */
export function champFige(r, champ, corps = null) {
  const f = r.ecriture?.champsFiges?.[champ];
  if (!f) return null;
  if (typeof f === 'string') return f;
  if (!corps) return null;
  return Object.entries(f.si ?? {}).every(([c, valeurs]) => valeurs.includes(corps[c])) ? f.raison : null;
}

/** Ce qu'une ressource (ou un enfant) sait faire : { lire, creer, modifier, supprimer } (lire : toujours). */
export function capacitesDe(r) {
  const ecriture = r.lectureSeule ? {} : r.ecriture ?? {};
  return {
    lire: true,
    creer: Boolean((ecriture.creer && ENTITES[ecriture.creer]) || operationDe(r, 'POST')),
    modifier: tablesModifiables(r).length > 0 || Boolean(operationDe(r, 'PATCH')),
    supprimer: Boolean((ecriture.supprimer && ENTITES[ecriture.supprimer]?.suppression) || operationDe(r, 'DELETE')),
  };
}

/** L'action `cle` d'une ressource, ou null. */
export function actionDe(ressource, cle) {
  return ressource?.lectureSeule ? null : ressource?.actions?.find((a) => a.cle === cle) ?? null;
}

/** Toutes les tables qu'une ressource lit : principale, extensions, enfants, dérivées. */
export function tablesDe(r) {
  return [r.table, ...(r.extensions ?? []).map((e) => e.table), ...(r.enfants ?? []).map((e) => e.table), ...(r.derivees ?? []).map((d) => d.table)];
}

const CLE_VALIDE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Les défauts du registre (tableau de messages, vide s'il est cohérent) : clés uniques et bien formées, modules connus, entités d'écriture qui
 * existent (et suppression permise), enfants bien formés. La couverture des tables de la base est contrôlée à part (test du registre).
 */
export function defautsDuRegistre(modules = MODULES) {
  const defauts = [];
  const vues = new Set();
  for (const m of modules) {
    for (const r of m.ressources) {
      const ou = `${m.cle}/${r.cle}`;
      if (!CLE_VALIDE.test(r.cle ?? '')) defauts.push(`${ou} : clé invalide`);
      if (vues.has(r.cle)) defauts.push(`${ou} : clé en double`);
      vues.add(r.cle);
      for (const champ of ['nom', 'noms', 'description', 'table']) if (!r[champ]) defauts.push(`${ou} : ${champ} manquant`);
      const verifierEcriture = (o, quoi) => {
        const e = o.ecriture ?? {};
        if (e.creer && !ENTITES[e.creer]) defauts.push(`${quoi} : entité de création inconnue « ${e.creer} »`);
        if (e.supprimer && !ENTITES[e.supprimer]?.suppression) defauts.push(`${quoi} : « ${e.supprimer} » ne se supprime pas (ENTITES)`);
        const champs = ENTITES[e.creer]?.champs ?? {};
        for (const [c, f] of Object.entries(e.champsFiges ?? {})) {
          if (!champs[c]) defauts.push(`${quoi} : champ figé « ${c} » inconnu de l’entité ${e.creer}`);
          if (typeof f !== 'string' && !f?.raison) defauts.push(`${quoi} : champ figé « ${c} » sans raison`);
          for (const [x, valeurs] of Object.entries(typeof f === 'string' ? {} : f.si ?? {})) {
            const choix = champs[x]?.choix?.map((v) => v.valeur);
            if (!Array.isArray(valeurs) || (choix && valeurs.some((v) => !choix.includes(v)))) defauts.push(`${quoi} : champ figé « ${c} » : valeurs de « ${x} » inconnues`);
          }
        }
        for (const c of Object.keys(e.exiges ?? {})) if (!champs[c]) defauts.push(`${quoi} : champ exigé « ${c} » inconnu de l’entité ${e.creer}`);
        for (const [c, x] of Object.entries(e.exemple ?? {})) {
          if (!champs[c]) defauts.push(`${quoi} : champ d’exemple « ${c} » inconnu de l’entité ${e.creer}`);
          else if (typeof x === 'object' ? !x?.ligneDe : x === undefined) defauts.push(`${quoi} : exemple de « ${c} » mal formé`);
        }
        if (e.limite && !(e.limite.champ in champs && e.limite.table && e.limite.nombre > 0 && e.limite.regle)) defauts.push(`${quoi} : limite mal formée`);
        for (const [c, f] of Object.entries(o.colonnesFigees ?? {})) {
          if (!TABLES[o.table]?.colonnes[c]) defauts.push(`${quoi} : colonne figée « ${c} » hors de TABLES (${o.table})`);
          if (typeof f !== 'string' && !f?.raison) defauts.push(`${quoi} : colonne figée « ${c} » sans raison`);
        }
        for (const [m, op] of Object.entries(o.operations ?? {})) {
          if (!METHODES_D_OPERATION.includes(m)) defauts.push(`${quoi} : méthode d’opération inconnue « ${m} »`);
          if (!OPERATIONS_DU_LOT.includes(op)) defauts.push(`${quoi} : opération du lot inconnue « ${op} »`);
        }
      };
      verifierEcriture(r, ou);
      const actions = new Set();
      for (const a of r.actions ?? []) {
        if (!CLE_VALIDE.test(a.cle ?? '') || actions.has(a.cle) || (r.enfants ?? []).some((e) => e.cle === a.cle)) defauts.push(`${ou}/${a.cle} : clé d’action invalide ou déjà prise`);
        actions.add(a.cle);
        for (const champ of ['nom', 'description', 'op']) if (!a[champ]) defauts.push(`${ou}/${a.cle} : ${champ} manquant`);
        if (a.op && !OPERATIONS_DU_LOT.includes(a.op)) defauts.push(`${ou}/${a.cle} : opération du lot inconnue « ${a.op} »`);
      }
      const enfants = new Set();
      for (const e of r.enfants ?? []) {
        const oue = `${ou}/${e.cle}`;
        if (!CLE_VALIDE.test(e.cle ?? '')) defauts.push(`${oue} : clé d'enfant invalide`);
        if (enfants.has(e.cle)) defauts.push(`${oue} : clé d'enfant en double`);
        enfants.add(e.cle);
        for (const champ of ['nom', 'noms', 'table', 'parent']) if (!e[champ]) defauts.push(`${oue} : ${champ} manquant`);
        verifierEcriture(e, oue);
      }
    }
  }
  return defauts;
}
