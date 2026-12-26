// Le libellé d'une ligne de la base, lisible, pour l'aperçu des lots de changements (serveur/edition-lots.mjs) : la table et le nom (ou titre, libellé) de la
// ligne ; une clé composée dite par ce qu'elle désigne. Jamais de JSON. Les noms viennent de lib/libelles-de-la-base.mjs.
import { CHAMPS_DE_L_ELEMENT } from './edition-mots-cles.mjs';
import { nomDUnBonus } from './edition-don-bonus.mjs';
import { lireLigne, structure } from './edition-journal.mjs';
import { nomDeColonne, nomDeTable } from '../src/lib/libelles-de-la-base.mjs';

/** Le nom d'une table (lib/libelles-de-la-base.mjs : le libellé de TABLES, sinon celui du registre), ou son nom technique s'il n'en a aucun. */
const tableLisible = (table) => nomDeTable(table) ?? table;
/** Le nom d'une colonne (lib/libelles-de-la-base.mjs : le libellé du champ de TABLES, sinon celui du registre), ou son nom technique sinon. */
const libelleDeColonne = (table, c) => nomDeColonne(table, c) ?? c;
/** Le nom (ou titre, libellé) d'une ligne, s'il en a un non vide. */
const nomDe = (ligne) => [ligne?.nom, ligne?.titre, ligne?.libelle].find((v) => typeof v === 'string' && v) ?? null;

/**
 * Une ligne brute de mot_cle complétée des champs logiques qu'elle n'a pas (libelle, url, description, couleur, icone : depuis la migration 0136 ils se
 * lisent sur son élément) depuis `lu`, l'objet de lib/mots-cles-db.mjs#lireUnMotCle ; une autre table, une ligne absente ou un mot-clé sans élément
 * (`lu` null) : telle quelle. Pour la page seulement (libelleDeLigne), jamais pour écrire (décision B3-7 du chantier 4 :
 * libelleDeLigne reste inchangé, ses appelants lui passent l'objet).
 */
export function ligneDuMotCle(table, ligne, lu) {
  if (table !== 'mot_cle' || !ligne || !lu?.element) return ligne;
  return { ...ligne, ...Object.fromEntries(CHAMPS_DE_L_ELEMENT.filter((c) => !(c in ligne)).map((c) => [c, lu[c] ?? null])) };
}

/**
 * Les clés étrangères d'une table dont toutes les colonnes sont dans la clé `cle` : [{ parent, colonnes (de la table), cle (de la ligne citée) }],
 * dans l'ordre du schéma (PRAGMA foreign_key_list, table vérifiée par edition-journal.mjs#structure ; sans `to`, la clé primaire de la ligne citée).
 */
function liensDeLaCle(db, table, cle) {
  let fks;
  try {
    structure(db, table);
    fks = db.prepare(`PRAGMA foreign_key_list("${table}")`).all();
  } catch {
    return [];
  }
  const groupes = new Map();
  for (const f of [...fks].sort((a, b) => a.id - b.id || a.seq - b.seq)) {
    if (!groupes.has(f.id)) groupes.set(f.id, { parent: f.table, de: [], vers: [] });
    groupes.get(f.id).de.push(f.from);
    groupes.get(f.id).vers.push(f.to);
  }
  const liens = [];
  for (const { parent, de, vers } of groupes.values()) {
    if (!de.every((c) => c in cle)) continue;
    let colonnes = vers;
    if (colonnes.some((c) => c === null || c === undefined)) {
      try {
        colonnes = structure(db, parent).cle;
      } catch {
        continue;
      }
    }
    if (colonnes.length !== de.length) continue;
    liens.push({ parent, colonnes: de, cle: Object.fromEntries(colonnes.map((c, i) => [c, cle[de[i]]])) });
  }
  return liens;
}

/** Un nom dans le cours d'une phrase : sa première lettre en minuscule, sauf un sigle (« AP », « IC »). */
const dansLaPhrase = (nom) => (/^\p{Lu}\p{Ll}/u.test(nom) ? `${nom[0].toLowerCase()}${nom.slice(1)}` : nom);
/** Une colonne de clé sans ligne citée : « n° N » pour un rang, sinon son nom (« ordre 900 », « option 2 ») et sa valeur, jamais du JSON. */
const colonneDeCle = (table, c, v) => (c === 'rang' ? `n° ${v}` : `${dansLaPhrase(libelleDeColonne(table, c))} ${v === null || v === undefined ? 'vide' : String(v)}`);

/**
 * Une ligne citée par une clé étrangère, sans le nom de sa table : son nom entre guillemets si elle existe encore (« « Forgeron » »), sinon son
 * identifiant lisible (l'id de sa clé, « guide/le-mode-hyper » ; une clé composée, par ce qu'elle désigne à son tour : « « Amblypyge de brai », n° 1 »).
 */
function ligneCitee(parent, ligne, cle, db, profondeur) {
  const nom = nomDe(ligne);
  if (nom) return `« ${nom} »`;
  const id = cle?.id;
  if ((typeof id === 'string' && id) || typeof id === 'number') return String(id);
  return cleLisible(parent, cle, db, profondeur).texte || tableLisible(parent);
}

/**
 * Une clé composée sans `id`, dite par ce qu'elle désigne (demande du propriétaire du 2026-10-23 : « Bonus du métier « Forgeron » », sans parenthèses
 * ni nom de la table citée) : la ligne qu'elle cite par une clé étrangère (ligneCitee), puis ses autres colonnes (« n° 1 », « option 2 ») ; une clé qui
 * cite plusieurs lignes (une relation entre deux peuples) les distingue par le nom de leur colonne (« Peuple qui voit « Drakos », Peuple vu
 * « Fenrir Urbain » » : `plusieurs`) ; sans `db`, ses colonnes seules. Jamais un nom inventé. { texte, plusieurs }.
 */
function cleLisible(table, cle, db, profondeur) {
  const colonnes = Object.keys(cle ?? {});
  const citees = [];
  const couvertes = new Set();
  for (const lien of db && profondeur < 2 ? liensDeLaCle(db, table, cle) : []) {
    if (lien.colonnes.every((c) => couvertes.has(c))) continue;
    for (const c of lien.colonnes) couvertes.add(c);
    let ligne = null;
    try {
      ligne = lireLigne(db, lien.parent, lien.cle);
    } catch {
      ligne = null;
    }
    citees.push({ lien, texte: ligneCitee(lien.parent, ligne, lien.cle, db, profondeur + 1) });
  }
  const plusieurs = citees.length > 1;
  const parties = citees.map(({ lien, texte }) => ({
    place: Math.min(...lien.colonnes.map((c) => colonnes.indexOf(c))),
    texte: plusieurs ? `${lien.colonnes.map((c) => libelleDeColonne(table, c)).join(', ')} ${texte}` : texte,
  }));
  for (const c of colonnes) if (!couvertes.has(c)) parties.push({ place: colonnes.indexOf(c), texte: colonneDeCle(table, c, cle[c]) });
  return { texte: parties.sort((a, b) => a.place - b.place).map((p) => p.texte).join(', '), plusieurs };
}

/**
 * Le libellé d'une ligne pour la page : la table et le nom (ou titre, libellé) de la ligne ; une ligne qui n'en a plus (une page supprimée, dont seule
 * la version du site de dev reste) est dite par l'id de sa clé (« Page guide/le-jeu-de-role ») ; une clé composée sans `id`, par ce qu'elle désigne
 * (cleLisible, avec `db` : « Capacité de la carte « Amblypyge de brai », n° 1 », « Bonus du métier « Forgeron », n° 1, option 2 », la ligne citée
 * supprimée par son id : « Autre nom de la page guide/le-mode-hyper, ordre 900 », plusieurs lignes citées : « Relation entre deux peuples : Peuple
 * qui voit « Drakos », Peuple vu « Fenrir Urbain » ») ; un bonus d'un don, par ce don et ce qu'il change (R502, edition-don-bonus.mjs#nomDUnBonus). Jamais de JSON. La table par son nom (lib/libelles-de-la-base.mjs : le libellé de TABLES,
 * sinon celui du registre).
 */
export function libelleDeLigne(table, ligne, cle, db = null, profondeur = 0) {
  const nom = nomDe(ligne);
  if (nom) return `${tableLisible(table)} « ${nom} »`;
  const bonus = table === 'don_bonus' && db ? nomDUnBonus(db, ligne) : null;
  if (bonus) return `${tableLisible(table)} ${bonus}`;
  const id = cle?.id;
  if ((typeof id === 'string' && id) || typeof id === 'number') return `${tableLisible(table)} ${id}`;
  const { texte, plusieurs } = cleLisible(table, cle, db, profondeur);
  if (!texte) return tableLisible(table);
  return `${tableLisible(table)}${plusieurs ? ' :' : ''} ${texte}`;
}
