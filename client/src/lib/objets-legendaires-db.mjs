// Lecture des objets légendaires (tables de la migration 0203 : objet_legendaire, objet_legendaire_magie, objet_legendaire_bloc). Node seulement.
// Les fiches, la liste et l'onglet se lisent par chargerObjetsLegendaires ; les textes se découpent par lib/objets-legendaires.mjs. Les rangs ordonnent les
// magies et les blocs sans être supposés continus. Toutes les lectures admettent des tables vides.
import { adresseDeLaPageEnBase } from './adresses-db.mjs';
import { sansAncresFigees, ancreDuTitre } from './ancres-figees.mjs';
import { sansMarqueurs } from './guide.mjs';
import { texteSansBalises, vocabulaireDesMotsCles } from './mots-cles-balises.mjs';
import { chargerVocabulaire } from './mots-cles-db.mjs';
import { caracteristiquesRemplies, formeDuBloc, magiesCitees, pasDeLore, structurerLesEffets } from './objets-legendaires.mjs';
import { normaliserPourChercher } from './objets-legendaires-filtre.mjs';
import { infobulleDuDeDeFamille } from './armes-de-famille.mjs';

/** La page des règles du Mode Super, et l'ancre de la partie qu'on n'en reprend pas. */
export const PAGE_DU_MODE_SUPER = 'guide/liste-des-effets-mode-super';
const PARTIE_DES_OBJETS = 'objets';

/**
 * Le texte de chaque objet que la recherche du site ajoute à celui de sa page (Map page_id → texte) : par bloc, dans l'ordre, son titre, son type et ses
 * effets ; puis l'effet et l'apparence du Mode Super. Les mots-clés restent écrits `{{…}}` : l'index les rend (lib/recherche-index.ts).
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {Map<string, string>}
 */
export function textesDeRechercheDesObjets(db) {
  const morceaux = new Map();
  const ajouter = (page, textes) => morceaux.set(page, [...(morceaux.get(page) ?? []), ...textes.filter(Boolean)]);
  for (const b of db.prepare('SELECT page_id, titre, type_objet, texte FROM objet_legendaire_bloc ORDER BY page_id, rang').all()) {
    ajouter(b.page_id, [b.titre, b.type_objet, b.texte]);
  }
  for (const o of db.prepare('SELECT page_id, mode_super_effet, mode_super_apparence FROM objet_legendaire ORDER BY page_id').all()) {
    ajouter(o.page_id, [o.mode_super_effet, o.mode_super_apparence]);
  }
  return new Map([...morceaux].map(([page, textes]) => [page, textes.join('\n\n')]));
}

const capitale = (mot) => mot.charAt(0).toUpperCase() + mot.slice(1);

/**
 * Les familles d'armes telles que le tag d'une arme légendaire les montre (Map id → { id, libelle, de, infobulle }) : le nom de lecture en casse de phrase,
 * le dé écrit (ou null) et son infobulle, comme sur la page Armes.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function famillesDuTag(db) {
  const lignes = db.prepare('SELECT id, nom, nom_lecture, de_brut, note_brut FROM arme_famille ORDER BY ordre').all();
  return new Map(lignes.map((f) => [f.id, {
    id: f.id, libelle: capitale((f.nom_lecture ?? f.nom).toLocaleLowerCase('fr')), de: f.de_brut || null, infobulle: infobulleDuDeDeFamille(f.note_brut),
  }]));
}

/**
 * Tous les objets, leurs fiches prêtes à rendre : { objets, armes, autres (chacune dans l'ordre alphabétique du site), comptes: { total, armes, autres,
 * sans_lore, sans_mode_super } }.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function chargerObjetsLegendaires(db) {
  const lignes = (sql) => db.prepare(sql).all().map((l) => ({ ...l }));
  const magies = lignes('SELECT id, nom, nom_cle AS cle FROM magie ORDER BY ordre');
  const magieDe = new Map(magies.map((m) => [m.id, m]));
  const parPage = (rangees) => Map.groupBy(rangees, (l) => l.page_id);
  const magiesDe = parPage(lignes('SELECT page_id, rang, magie_id FROM objet_legendaire_magie ORDER BY page_id, rang'));
  const blocsDe = parPage(lignes('SELECT * FROM objet_legendaire_bloc ORDER BY page_id, rang'));
  const familles = famillesDuTag(db);
  const vocabulaire = vocabulaireDesMotsCles(chargerVocabulaire(db));
  const enClair = (t) => texteSansBalises(t ?? '', vocabulaire).replace(/\*/g, '');

  const objets = lignes('SELECT o.*, p.titre AS titre, p.corps_md AS lore FROM objet_legendaire o JOIN page p ON p.id = o.page_id').map((ligne) => {
    const { page_id: id, ...objet } = ligne;
    const siennes = (magiesDe.get(id) ?? []).map((m) => ({ rang: m.rang, ...magieDe.get(m.magie_id) }));
    const blocs = (blocsDe.get(id) ?? []).map((b) => ({
      ...b, forme: formeDuBloc(b), caracteristiques: caracteristiquesRemplies(b),
      magies: magiesCitees(b.magie_requise, magies), effets: structurerLesEffets(b.texte, magies),
      famille: familles.get(b.famille_id) ?? null,
    }));
    const principal = blocs.find((b) => b.rang === 1) ?? null;
    const sansLore = pasDeLore(objet.lore);
    const cherche = [
      objet.titre, ...siennes.map((m) => m.nom),
      ...blocs.flatMap((b) => [b.titre, b.type_objet, b.texte].map(enClair)),
      enClair(objet.mode_super_effet), enClair(objet.mode_super_apparence),
    ];
    return {
      id, ...objet, adresse: adresseDeLaPageEnBase(db, id), type_objet: principal?.type_objet ?? null,
      sans_lore: sansLore, sans_mode_super: !objet.mode_super_effet,
      magies: siennes, blocs, principal,
      suite: blocs.filter((b) => b.rang > 1 && !b.mode_super), formes_super: blocs.filter((b) => b.mode_super === 1),
      cherche: normaliserPourChercher(cherche.filter(Boolean).join(' ')),
    };
  }).sort((a, b) => a.titre.localeCompare(b.titre, 'fr'));

  const armes = objets.filter((o) => o.categorie === 'arme');
  const autres = objets.filter((o) => o.categorie === 'autre');
  return {
    objets, armes, autres,
    comptes: {
      total: objets.length, armes: armes.length, autres: autres.length,
      sans_lore: objets.filter((o) => o.sans_lore).length, sans_mode_super: objets.filter((o) => o.sans_mode_super).length,
    },
  };
}


/**
 * Les armes qu'on peut choisir comme arme d'origine, par famille à maîtrise (les armes de monstres exclues ; une famille sans arme est omise) :
 * [{ id, nom, libelle, de, infobulle, armes: [{ id, nom, de, bonus_degats, degats, types: [{ id, libelle }], portee_min, portee_max, portee }] }].
 * `degats` : le dé avec son bonus (« D10+2 »), ou null ; `portee` : « 1 » ou « 1 à 7 », ou null.
 */
export function armesDOrigine(db) {
  const types = Map.groupBy(db.prepare('SELECT arme_id, type_degats FROM arme_degats ORDER BY arme_id, type_degats').all(), (l) => l.arme_id);
  const deLaFamille = db.prepare(`SELECT v.id, v.nom, v.de, v.bonus_degats, v.portee_min_effective AS portee_min, v.portee_max_effective AS portee_max
    FROM v_arme v JOIN arme a ON a.id = v.id WHERE a.famille_id = ? AND a.de_monstre = 0 ORDER BY a.ordre`);
  const tags = famillesDuTag(db);
  return db.prepare('SELECT id, nom_lecture AS nom FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre').all().map((famille) => ({
    ...tags.get(famille.id), nom: famille.nom,
    armes: deLaFamille.all(famille.id).map((a) => ({
      ...a,
      degats: a.de ? `${a.de}${a.bonus_degats ? `${a.bonus_degats > 0 ? '+' : ''}${a.bonus_degats}` : ''}` : null,
      types: (types.get(a.id) ?? []).map((t) => ({ id: t.type_degats, libelle: capitale(t.type_degats) })),
      portee: a.portee_min === null ? null : a.portee_min === a.portee_max ? `${a.portee_min}` : `${a.portee_min} à ${a.portee_max}`,
    })),
  })).filter((f) => f.armes.length);
}

/** Le bonus aux dégâts physiques du Mode Super (regle_constante, posée par un lot de contenu), ou null. */
export const bonusDegatsDuModeSuper = (db) => db.prepare("SELECT valeur FROM regle_constante WHERE id = 'mode_super.bonus_degats_physiques'").get()?.valeur ?? null;

/** Le Markdown sans la partie dont l'intertitre a l'ancre `ancre` (ou, sans ancre écrite, ce texte), jusqu'au prochain intertitre de même niveau ou plus haut. */
function sansLaPartie(markdown, ancre) {
  let niveau = 0;
  return String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n').filter((ligne) => {
    const titre = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(ligne);
    if (titre) {
      if (niveau && titre[1].length <= niveau) niveau = 0;
      const sienne = ancreDuTitre(ligne)?.ancre ?? normaliserPourChercher(titre[2]);
      if (!niveau && sienne === ancre) niveau = titre[1].length;
    }
    return !niveau;
  }).join('\n').trim();
}

/**
 * Les règles du Mode Super à déplier : la page « Mode Super » du guide sans sa partie « Objets » : { id, titre, adresse, markdown (mots-clés écrits `{{…}}`) },
 * ou null (page absente ou sans autre texte).
 */
export function reglesDuModeSuper(db) {
  const page = db.prepare('SELECT titre, corps_md FROM page WHERE id = ?').get(PAGE_DU_MODE_SUPER);
  if (!page) return null;
  const markdown = sansAncresFigees(sansMarqueurs(sansLaPartie(page.corps_md, PARTIE_DES_OBJETS))).trim();
  return markdown ? { id: PAGE_DU_MODE_SUPER, titre: page.titre, adresse: adresseDeLaPageEnBase(db, PAGE_DU_MODE_SUPER), markdown } : null;
}
