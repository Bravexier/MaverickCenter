// Pages du wiki <-> base : la base est la source des pages ; les fichiers `.md` de client/src/content/wiki/ sont un PRODUIT du build (ignorés par git),
// fabriqués par `scripts/db-export-pages.mjs` pour que le site (Astro, wikilinks, outils d'import) les lise comme avant.
// Format écrit : le sous-ensemble strict de YAML que les importeurs (tools/sheets/*.py) écrivent déjà, lu par tools/db/pages_md.py et par le site.
import { DatabaseSync } from 'node:sqlite';
import { donneesDeDon } from './dons-edition.mjs';
import { motsClesDeLaBase } from './mots-cles-db.mjs';
import { nomDuProtege } from './mots-cles-proteges.mjs';
import { normalize } from './text.mjs';

const j = (v) => JSON.stringify(v);
const liste = (v) => `[${v.map(j).join(', ')}]`;

/** Famille dont les importeurs écrivent leurs champs structurés AVANT `summary` (pages de magies) : même octets que ce qu'ils produisent. */
const EXTRAS_AVANT_RESUME = new Set(['magies']);

/**
 * Texte d'un fichier `.md` à partir d'une page de la base : { id, titre, resume, donnees (objet|null : les clés de frontmatter en plus, calculées des tables
 * par donneesDesPages, jamais lues d'une colonne : `page.donnees` est retirée, migration 0160), corps_md, statut, origine, aliases[], tags[], sources[] }.
 */
export function emettrePage(p) {
  const extras = Object.entries(p.donnees ?? {}).map(([cle, valeur]) => `${cle}: ${Array.isArray(valeur) ? liste(valeur) : Number.isInteger(valeur) ? String(valeur) : j(valeur)}`);
  const resume = p.resume === null || p.resume === undefined ? [] : [`summary: ${j(p.resume)}`];
  const entete = ['---', `title: ${j(p.titre)}`, `aliases: ${liste(p.aliases)}`, `tags: ${liste(p.tags)}`];
  if (EXTRAS_AVANT_RESUME.has(p.origine)) entete.push(...extras, ...resume);
  else entete.push(...resume, ...extras);
  entete.push(`sources: ${liste(p.sources)}`, `status: ${p.statut}`, '---');
  return `${entete.join('\n')}\n\n${p.corps_md}`;
}

/** Regroupe des lignes par `cle(ligne)` : Map(clé → [lignes], dans l'ordre reçu). */
const grouper = (lignes, cle) => {
  const m = new Map();
  for (const l of lignes) (m.get(cle(l)) ?? m.set(cle(l), []).get(cle(l))).push(l);
  return m;
};

/**
 * Les lignes dont la fiche d'un don tire son frontmatter, d'une classe (`classeId`) ou de toutes : { specialites, dons, alternatives } ; `alternatives` :
 * Map(id du don → ids des autres dons de son choix, v_capacite_exclusive). Partagé par le service d'édition (serveur/edition.mjs) et l'export des pages.
 */
export function lignesDesDons(db, classeId = null) {
  const ou = classeId === null ? '' : ' WHERE classe_id = ?';
  const args = classeId === null ? [] : [classeId];
  const alternatives = new Map();
  for (const r of db.prepare(`SELECT e.capacite_id, e.autre_id FROM v_capacite_exclusive e JOIN capacite k ON k.id = e.capacite_id${ou.replace('classe_id', 'k.classe_id')}`).all(...args)) {
    (alternatives.get(r.capacite_id) ?? alternatives.set(r.capacite_id, []).get(r.capacite_id)).push(r.autre_id);
  }
  return {
    specialites: db.prepare(`SELECT * FROM specialite${ou} ORDER BY rang`).all(...args),
    dons: db.prepare(`SELECT * FROM capacite${ou} ORDER BY ligne, rang, id`).all(...args),
    alternatives,
  };
}

/**
 * Les clés de frontmatter d'une page que ne portent ni `title`, `aliases`, `tags`, `summary`, `sources` ni `status`, calculées des tables (`page.donnees` est
 * retirée, migration 0160 : aucune valeur n'est doublée) : Map(id de page → objet, clés dans l'ordre que le site lit). Une page sans ligne ici n'a pas de clé en plus.
 *   - `capacites/*` : lib/dons-edition.mjs#donneesDeDon (classe, specialite, niveau, nature, rang, ligne, type_capacite, choix_exclusif_avec) ;
 *   - `magies/*` : nom_court (magie.nom), resiste_a et vulnerable_a (magie_resistance, cibles de type magie, dans l'ordre de leur rang), incompatible_avec
 *     (la ligne « Magie non compatible » du bloc « Données » de la page, quand elle nomme des magies ; absent sinon) ;
 *   - `races/*` : magies_innees (liste de l'onglet de la race, sinon matrice race_magie accessible : R11, R31 ; dans l'ordre des magies).
 */
export function donneesDesPages(db) {
  const sortie = new Map();
  const { specialites, dons, alternatives } = lignesDesDons(db);
  const specialitesDeClasse = grouper(specialites, (s) => s.classe_id);
  const donsDeClasse = grouper(dons, (d) => d.classe_id);
  for (const d of dons) {
    sortie.set(d.id, donneesDeDon(d, { specialites: specialitesDeClasse.get(d.classe_id) ?? [], donsDeLaClasse: donsDeClasse.get(d.classe_id), alternatives: alternatives.get(d.id) ?? [] }));
  }
  const magies = db.prepare('SELECT id, nom FROM magie ORDER BY ordre').all();
  const nomDe = new Map(magies.map((m) => [m.id, m.nom]));
  const resistances = grouper(
    db.prepare("SELECT magie_id, sens, cible_magie_id FROM magie_resistance WHERE cible_type = 'magie' ORDER BY magie_id, sens, rang").all(), (r) => `${r.magie_id}|${r.sens}`);
  // « Magie non compatible » : la liste que le bloc « Données » de la page écrit (corps_md), quand elle ne nomme que des magies ; une phrase libre (incompatibilite_note,
  // Corruption) ou l'absence de ligne laissent la clé absente, comme à l'import. Les tables (v_magie_incompatible) n'en disent pas assez : elles sont symétriques et
  // portent aussi les 14 liens de Potentiel Illimité, dont aucune page ne fait un bloc.
  const parNom = new Map(magies.map((m) => [normalize(m.nom), m.nom]));
  const incompatibleDe = (corps) => {
    const ligne = String(corps).split('\n').find((l) => l.startsWith('- **Magie non compatible** :'));
    const noms = ligne?.slice(ligne.indexOf(':') + 1).split(',').map((n) => n.trim());
    return noms?.length && noms.every((n) => parNom.has(normalize(n))) ? noms.map((n) => parNom.get(normalize(n))) : [];
  };
  const corpsDesMagies = new Map(db.prepare("SELECT id, corps_md FROM page WHERE type = 'magies'").all().map((p) => [p.id, p.corps_md]));
  const noms = (lignes, colonne) => (lignes ?? []).map((l) => nomDe.get(l[colonne]));
  for (const m of magies) {
    const incompatible = incompatibleDe(corpsDesMagies.get(m.id));
    sortie.set(m.id, {
      nom_court: m.nom,
      resiste_a: noms(resistances.get(`${m.id}|resistance`), 'cible_magie_id'),
      vulnerable_a: noms(resistances.get(`${m.id}|vulnerabilite`), 'cible_magie_id'),
      ...(incompatible.length ? { incompatible_avec: incompatible } : {}),
    });
  }
  // la règle de lib/corps-races.mjs#magiesInneesDeRace (R11, R31) : la liste de l'onglet de la race si elle en a une, sinon la matrice de la fiche (race_magie accessible) ;
  // dans l'ordre des magies
  const onglet = grouper(db.prepare('SELECT race_id, magie_id FROM race_magie_onglet').all(), (r) => r.race_id);
  const matrice = grouper(db.prepare('SELECT race_id, magie_id FROM race_magie WHERE accessible = 1').all(), (r) => r.race_id);
  const rangDe = new Map(magies.map((m, i) => [m.id, i]));
  for (const r of db.prepare('SELECT id FROM race ORDER BY id').all()) {
    const ids = (onglet.get(r.id) ?? matrice.get(r.id) ?? []).map((l) => l.magie_id).filter((id) => rangDe.has(id));
    sortie.set(r.id, { magies_innees: ids.sort((a, b) => rangDe.get(a) - rangDe.get(b)).map((id) => nomDe.get(id)) });
  }
  return sortie;
}

/**
 * L'écriture d'un mot-clé ({ libelle, cle }) dans le `tags:` d'une page : son libellé quand il mène à lui seul (sa clé est le slug de son libellé),
 * sinon sa clé (un homonyme, migration 0113 ; décision R232 (4) : un libellé partagé est ambigu).
 */
export const ecritureDuTag = (m) => (normalize(m.libelle) === m.cle ? m.libelle : m.cle);

/** Toutes les pages de la base, avec leurs alias, mots-clés et sources, triées par identifiant. */
export function lirePages(db) {
  const regrouper = (sql) => {
    const m = new Map();
    for (const r of db.prepare(sql).all()) (m.get(r.page_id) ?? m.set(r.page_id, []).get(r.page_id)).push(r.v);
    return m;
  };
  const aliases = regrouper('SELECT page_id, texte AS v FROM alias ORDER BY page_id, ordre');
  // l'écriture d'un mot-clé dans `tags:` : son libellé, sauf pour un homonyme (migration 0113 : sa clé n'est plus le slug de son libellé, que
  // d'autres portent) — sa clé, que tools/db/maverick.py#trouver_mot_cle relit d'abord (la règle de maverick.py#vocabulaire_des_mots_cles). Le libellé
  // est celui de l'élément du mot-clé depuis la migration 0136 : lu par lib/mots-cles-db.mjs#motsClesDeLaBase (qui lit aussi une base plus ancienne)
  const motsCles = new Map(motsClesDeLaBase(db, { elements: false }).map((m) => [m.id, m]));
  const tags = new Map();
  for (const r of db.prepare('SELECT page_id, tag_id FROM page_tag ORDER BY page_id, ordre').all()) {
    const m = motsCles.get(r.tag_id);
    if (m) (tags.get(r.page_id) ?? tags.set(r.page_id, []).get(r.page_id)).push(ecritureDuTag(m));
  }
  const sources = regrouper('SELECT ps.page_id, s.texte AS v FROM page_source ps JOIN source s ON s.id = ps.source_id ORDER BY ps.page_id, ps.ordre');
  const donnees = donneesDesPages(db);
  return db.prepare('SELECT id, type, slug, titre, resume, corps_md, statut, origine FROM page ORDER BY id').all().map((r) => ({
    ...r,
    donnees: donnees.get(r.id) ?? null,
    aliases: aliases.get(r.id) ?? [],
    tags: tags.get(r.id) ?? [],
    sources: sources.get(r.id) ?? [],
  }));
}

/**
 * Les mots-clés dont le site se sert que porte chaque page (page_tag, dans l'ordre de la page), par leur nom (lib/mots-cles-proteges.mjs : « classe »,
 * « hybride-animal », « race-hybride »…), reconnus à leur id entier (`race-hybride`, sans id, à sa clé) : Map page_id → [nom]. Le `tags:` d'un `.md` donne
 * les écritures de tous ses mots-clés (l'affichage, la recherche) ; une règle qui range une page (lib/class-groups.mjs, lib/race-kinds.mjs,
 * lib/classe-magique.mjs) lit ces noms, posés en `data.mots_cles` par lib/wiki.ts (avecLesMotsCles) : un mot-clé renommé sur le site de dev ne
 * déplace aucune page (décision R195). Jamais écrits dans le `.md` (une clé de plus serait lue comme un champ de frontmatter par tools/db/pages_md.py).
 */
export function motsClesDesPages(db) {
  const m = new Map();
  for (const r of etiquettesDesPages(db)) {
    const nom = nomDuProtege(r);
    if (nom !== null) (m.get(r.page_id) ?? m.set(r.page_id, []).get(r.page_id)).push(nom);
  }
  return m;
}

/**
 * Les étiquettes des pages (page_tag), avec l'id et la clé du mot-clé (mot_cle.cle, migration 0113 ; libelle_cle avant) : [{ page_id, id, cle }], dans
 * l'ordre des pages ; `ou` : une condition SQL sur la page (`t.page_id`), sans paramètre.
 */
export function etiquettesDesPages(db, ou = '1') {
  const cle = db.prepare('PRAGMA table_info(mot_cle)').all().some((c) => c.name === 'cle') ? 'm.cle' : 'm.libelle_cle';
  return db.prepare(`SELECT t.page_id, t.tag_id AS id, ${cle} AS cle FROM page_tag t JOIN mot_cle m ON m.id = t.tag_id WHERE ${ou} ORDER BY t.page_id, t.ordre`).all();
}

/** Des pages ({ id, data }) avec les noms de leurs mots-clés protégés (`data.mots_cles`, motsClesDesPages), sans toucher aux objets reçus. */
export const avecLesMotsCles = (pages, parPage) => pages.map((e) => ({ ...e, data: { ...e.data, mots_cles: parPage.get(e.id) ?? [] } }));

export const ouvrirEnLectureSeule = (chemin) => new DatabaseSync(chemin, { readOnly: true });
