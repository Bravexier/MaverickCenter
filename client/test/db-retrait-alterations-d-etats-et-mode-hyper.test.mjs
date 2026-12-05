// Migration data/migrations/0096-retrait-alterations-d-etats-et-mode-hyper.sql (demande du propriétaire du 2026-11-06 : « L'onglet suivant est à
// retirer https://dev.maverick-jdr.com/regles/alterations-d-etats-et-mode-hyper/ ») : la page « Altérations d'états et Mode Hyper », un aiguillage en
// doublon de « Altérations d’états », « Liste des altérations d'état » et « Le Mode Hyper », est retirée (adresse en 404, R185 (6)) ; ses deux alias
// partent avec elle, reportés nulle part ; les cinq liens écrits vers elle visent la page qui traite leur sujet, texte affiché inchangé.
// Lecture de la base construite ; les écritures se font dans une COPIE, jamais dans var/maverick.db ni dans data/rows.
// Le site de dev est la source de ce qu'il modifie (skill tests-conventions) : les textes que la migration a écrits (les phrases des liens, la
// description de Vigueur), les titres et alias qui résolvent les liens, et le menu se lisent tels que la migration les a laissés, dans
// baseDImport({ garder: lotsAvant('0096') }) (test/aide-base-d-import.mjs ; seuls les lots rapatriés après la 0096, absents de
// fixtures/lots-avant-0096.json, se défont) ; l'état courant ne garde que le fonctionnement (la page retirée n'existe plus, rien ne la cite ni n'y mène,
// les liens qui restent écrits sont résolus, le menu suit les éditions du site, la migration se rejoue). Ce que le site a écrit lui appartient : une page
// dont il a réécrit le texte ou qu'il a supprimée, une cellule qu'il a écrite, une cible qu'il a supprimée sont admises.
// La migration 0098 (liens-en-mots-cles) réécrit ensuite chaque lien en balise d'un mot-clé qui mène à la même page, texte affiché gardé : un lien de la
// 0096 se lit donc sous l'une ou l'autre écriture (ecrituresDuLien), sans figer celle de la 0098.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { indexDesAdresses, pageDeLAdresse } from '../src/lib/adresses-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { lireBalises, motCleDeLaRef, texteDeLaBalise, vocabulaireDesMotsCles } from '../src/lib/mots-cles-balises.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { buildIndex, extractLinks, resolve } from '../src/lib/wikilinks-resolution.mjs';
import { baseDImport, cheminDImport, lotsAvant } from './aide-base-d-import.mjs';
import { fichierTemporaire } from './aide-dossier-temporaire.mjs';
import { liensCassesDesPages, liensDesPages } from './aide-liens-des-pages.mjs';
import { executerUneAncienneMigration } from './aide-migration-rejouee.mjs';
import { citations, ecritParLeSite, lienDuSite } from './aide-page-retiree.mjs';
import { testRetireAvecLeContenu } from './aide-sortie-du-contenu.mjs';

const MIGRATION = '0096-retrait-alterations-d-etats-et-mode-hyper.sql';
const RETIREE = 'guide/alterations-d-etats-et-mode-hyper';
const TITRE = 'Altérations d\'états et Mode Hyper';
const ALTERATIONS = 'guide/alterations-d-etats';
const HYPER = 'guide/le-mode-hyper';
const lire = (chemin) => readFileSync(new URL(`../../${chemin}`, import.meta.url), 'utf8');
// le rejeu de la migration sort avec elle le jour J du lot 12 (src/lib/sortie-du-contenu.mjs#RETIRES_AVEC_LE_CONTENU) ; les autres tests éprouvent
// ce qu'elle a laissé dans la base, toujours vrai
const testDeLaMigration = testRetireAvecLeContenu(import.meta.url);
const db = ouvrirBase({ sansExemples: false });
const h = historiqueSite(db);
const page = (id) => db.prepare('SELECT * FROM page WHERE id = ?').get(id);
/** La base telle que la migration 0096 l'a laissée (les éditions du site rapatriées après elle défaites). */
const apres0096 = () => baseDImport({ garder: lotsAvant('0096') });
const corpsApres0096 = (id) => apres0096().prepare('SELECT corps_md FROM page WHERE id = ?').get(id).corps_md;
/** Une page importée que le site a supprimée (un lien écrit vers elle ne se résout plus : admis). */
const supprimeeParLeSite = (id) => h.supprimee('page', { id });
/** Les liens non résolus de ces pages, hors de celles dont le site a réécrit le texte et des cibles qu'il a supprimées. */
const liensCasses = (pages) => liensCassesDesPages(db, pages)
  .filter((r) => !h.modifiee('page', { id: r.page_id }, 'corps_md') && !supprimeeParLeSite(r.cible));
/** L'index des liens `[[…]]` d'une base, bâti comme test/aide-liens-des-pages.mjs (id, slug, titre, alias). */
function indexDe(base) {
  const alias = new Map();
  for (const a of base.prepare('SELECT page_id, texte FROM alias ORDER BY page_id, ordre').all()) alias.set(a.page_id, [...(alias.get(a.page_id) ?? []), a.texte]);
  return buildIndex(base.prepare('SELECT id, type, slug, titre FROM page').all()
    .map((p) => ({ id: p.id, type: p.type, slug: p.slug, title: p.titre, aliases: alias.get(p.id) ?? [] })));
}

/** Les mots-clés d'une base dont l'adresse mène à la page `cible` (migration 0098 : un lien y est la balise d'un tel mot-clé). */
function motsClesVers(base, cible) {
  const adresses = indexDesAdresses(base, { exemples: true });
  return motsClesDeLaBase(base).filter((m) => m.url && pageDeLAdresse(adresses, m.url) === cible);
}
/**
 * Les écritures d'un lien vers `cible` au texte affiché `texte` : le « [[cible|texte]] » que la 0096 a écrit, ou la balise d'un mot-clé qui y mène
 * (« {{clé|texte}} », « {{clé}} » quand le texte est son libellé), que la 0098 en a faite ; la clé (mot_cle.cle), que citent les balises depuis la
 * migration 0113, jamais l'id entier.
 */
function ecrituresDuLien(base, cible, texte) {
  const formes = [`[[${cible}|${texte}]]`];
  for (const m of motsClesVers(base, cible)) formes.push(`{{${m.cle}|${texte}}}`, ...(m.libelle === texte ? [`{{${m.cle}}}`] : []));
  return formes;
}
/** Le texte `avant`, un lien vers `cible` au texte affiché `texte`, puis `apres`, sous chacune de ses écritures dans `base`. */
const phrasesDuLien = (base, { avant, cible, texte, apres }) => ecrituresDuLien(base, cible, texte).map((f) => `${avant}${f}${apres}`);
/** Les liens écrits vers `cible` dans un corps (les [[…]] et les balises d'un mot-clé qui y mène), par leur texte affiché, dans l'ordre de la table lien. */
function liensEcritsVers(base, corps, cible) {
  const wiki = extractLinks(corps).filter((l) => l.target === cible).map((l) => l.label);
  const motsCles = motsClesVers(base, cible);
  const vers = new Set(motsCles.map((m) => m.id));
  const vocabulaire = vocabulaireDesMotsCles(motsClesDeLaBase(base));
  const balises = lireBalises(corps, { markdown: true }).filter((b) => vers.has(motCleDeLaRef(vocabulaire, b.ref)?.id))
    .map((b) => texteDeLaBalise(b, vocabulaire, { definitions: false }));
  // lien.cible d'une balise : la clé du mot-clé (scripts/db-derive.mjs, migration 0113)
  return { wiki, balises, cles: motsCles.map((m) => m.cle) };
}

// Les quatre liens des pages (le cinquième est dans la description de Vigueur) : où, la page visée, le texte qui l'entoure tel que la migration l'a
// laissé (le lien avec sa nouvelle cible, texte affiché inchangé)
const LIENS = [
  { page: 'guide/fiche-competences', cible: ALTERATIONS, avant: '*Vigueur (Volonté) :* Mieux résister aux ', texte: 'altérations d\'états',
    apres: ' physiques comme le poison, les maladies ou les brûlures' },
  { page: 'guide/jet-de-des', cible: ALTERATIONS, avant: 'Comme expliqué dans les compétences et les ', texte: 'altérations d\'états',
    apres: ' (voir combat), le coma est une source de stress' },
  { page: 'guide/guide-pour-mj-maverick', cible: ALTERATIONS, avant: '- *', texte: 'Altérations d’états', apres: '*\n- *Mode Hyper*\n' },
  { page: 'guide/fiche-tableau-posture', cible: HYPER, avant: 'Voici le tableau où on rassemble les informations sur le ', texte: 'mode hyper',
    apres: ' du personnage, allez [ici]' },
];
const VIGUEUR = { cible: ALTERATIONS, avant: 'Mieux résister aux ', texte: 'altérations d\'états', apres: ' physiques comme le poison, les maladies ou les brûlures' };

test('0096 : la page retirée, avec ses lignes d’import, ses alias, son entrée de menu, ses liens ; aucune source orpheline', () => {
  assert.equal(page(RETIREE), undefined);
  for (const [table, colonne] of [['alias', 'page_id'], ['page_tag', 'page_id'], ['page_source', 'page_id'], ['page_entite', 'page_id'],
    ['regles_onglet_entree', 'page_id'],
    ['panneau_regles', 'page_id'], ['regle_constante', 'page_id'], ['evenement_extrait', 'page_id']]) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${colonne} = ?`).get(RETIREE).n, 0, `${table}.${colonne}`);
  }
  // aucun lien (de la page retirée, vers elle ou parmi les candidats d'un lien ambigu), relus dans le texte des pages (la table `lien` est retirée : 0139)
  assert.deepEqual(liensDesPages(db).filter((l) => l.page_id === RETIREE || l.cible_page_id === RETIREE || l.candidats.includes(RETIREE)), []);
  assert.equal(db.prepare("SELECT count(*) AS n FROM ecart_source WHERE entite_table = 'page' AND entite_id = ?").get(RETIREE).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM source WHERE id NOT IN (SELECT source_id FROM page_source)').get().n, 0, 'aucune source orpheline');
  // ses deux sources restent citées par d'autres pages, telles que la migration les a laissées (le site peut supprimer ces pages depuis)
  for (const source of ['ref:google-doc-regle-du-jeu-guide-pour-mj-maverick', 'google-doc:17VxGUwjzEZWElwIYVaXvaaumqFM4yKnO1C7uhVyc9iM']) {
    assert.ok(apres0096().prepare('SELECT count(*) AS n FROM page_source WHERE source_id = ?').get(source).n > 0, source);
  }
});

test('0096 : ses alias « Altérations d’états » et « Mode Hyper » ne sont reportés sur aucune page', () => {
  // tels que la migration les a laissés (un renommage sur le site ajoute l'ancien titre en alias de la page renommée)
  assert.deepEqual(apres0096().prepare("SELECT page_id, texte FROM alias WHERE cle IN ('alterations-detats', 'mode-hyper')").all(), []);
  assert.deepEqual(h.lignesDImport('alias').filter((a) => a.page_id === RETIREE), [], 'absents aussi de l’état d’import');
});

test('0096 : les quatre liens des pages visent la page de leur sujet, texte affiché inchangé (texte de la migration) ; les liens écrits sont résolus', () => {
  // les textes tels que la migration les a écrits (le site peut les réécrire depuis)
  // (le lien de la 0096, ou la balise que la 0098 en a faite : ecrituresDuLien)
  const base = apres0096();
  for (const lien of LIENS) {
    const corps = corpsApres0096(lien.page);
    assert.ok(phrasesDuLien(base, lien).some((p) => corps.includes(p)), `${lien.page} : ${lien.avant}…${lien.texte}…${lien.apres}`);
    assert.ok(!corps.includes(`[[${TITRE}`), `${lien.page} : plus de lien par l’ancien titre`);
  }
  // l'état courant : chaque lien encore écrit vers la page du sujet ([[…]] ou balise d'un mot-clé qui y mène) est une ligne de lien, résolue vers
  // elle (sauf si le site l'a supprimée)
  for (const { page: id, cible } of LIENS) {
    const corps = page(id)?.corps_md;
    if (corps === undefined) {
      assert.ok(supprimeeParLeSite(id), `${id} absente sans que le site l'ait supprimée`);
      continue;
    }
    const { wiki, balises, cles } = liensEcritsVers(db, corps, cible);
    const liensDeLaPage = liensDesPages(db, { pages: [id] });
    const lignes = (cibles) => liensDeLaPage.filter((l) => cibles.includes(l.cible)).map(({ ancre, etat, cible_page_id }) => ({ ancre, etat, cible_page_id }));
    const parWiki = lignes([cible]);
    const parBalise = lignes(cles);
    assert.deepEqual(parWiki.map((l) => l.ancre), wiki, `${id} : les liens suivent le texte`);
    assert.deepEqual(parBalise.map((l) => l.ancre), balises, `${id} : les balises qui mènent à la page suivent le texte`);
    if (!supprimeeParLeSite(cible)) {
      for (const l of [...parWiki, ...parBalise]) assert.deepEqual({ etat: l.etat, cible_page_id: l.cible_page_id }, { etat: 'resolu', cible_page_id: cible }, id);
    }
  }
  const tousLesLiens = liensDesPages(db);
  assert.equal(tousLesLiens.filter((l) => l.cible_page_id === RETIREE).length, 0);
  // un lien par l'ancien titre ou l'ancienne adresse ne vient que d'un texte que le site a réécrit
  assert.deepEqual(tousLesLiens.filter((l) => l.cible === TITRE || l.cible === RETIREE).map(({ page_id, cible }) => ({ page_id, cible }))
    .filter((r) => !h.modifiee('page', { id: r.page_id }, 'corps_md')), []);
  assert.deepEqual(liensCasses(LIENS.map((l) => l.page)), []);
});

test('0096 : la compétence Vigueur renvoie à « Altérations d’états », lien résolu comme le site le résout', () => {
  // le texte et les titres tels que la migration les a laissés (competence n'est pas écrite par le site, mais les titres et alias le sont)
  // (le lien de la 0096, ou la balise que la 0098 en a faite : ecrituresDuLien)
  const base = apres0096();
  assert.ok(phrasesDuLien(base, VIGUEUR).includes(base.prepare("SELECT description FROM competence WHERE id = 'vigueur'").get().description));
  const index = indexDe(base);
  assert.equal(resolve(index, ALTERATIONS)?.entry?.id, ALTERATIONS);
  assert.equal(resolve(index, TITRE), null, 'l’ancien titre ne nomme plus aucune page');
  // l'alias retiré ne fait plus doublon avec le titre de guide/alterations-d-etats (même clé normalisée)
  assert.equal(resolve(index, 'Altérations d\'états')?.entry?.id, ALTERATIONS);
  // l'état courant : chaque lien écrit dans la description ([[…]] ou balise d'un mot-clé à adresse) mène à une page (sauf une cible que le site a
  // supprimée), jamais à la page retirée
  const actuel = indexDe(db);
  const { description } = db.prepare("SELECT description FROM competence WHERE id = 'vigueur'").get();
  for (const { target } of extractLinks(description)) {
    const vers = resolve(actuel, target)?.entry?.id;
    if (vers === undefined) assert.ok(supprimeeParLeSite(target), `${target} : lien non résolu`);
    else assert.notEqual(vers, RETIREE);
  }
  const vocabulaire = vocabulaireDesMotsCles(motsClesDeLaBase(db));
  const adresses = indexDesAdresses(db, { exemples: true });
  for (const b of lireBalises(description)) {
    const m = motCleDeLaRef(vocabulaire, b.ref);
    if (!m?.url) continue;
    assert.notEqual(pageDeLAdresse(adresses, m.url), RETIREE, `${b.brut} : jamais vers la page retirée`);
  }
});

test('0096 : plus rien dans la base ne cite la page, hors de l’historique du site, des notes de version et de ce que le site a écrit', () => {
  // l'adresse : nulle part dans l'état de la migration ; sur l'état courant, seulement dans une cellule dont la dernière valeur écrite par le site la
  // porte. Le titre en toutes lettres, tel que la migration l'a laissé (les liens de la copie sont ceux du texte courant : ceux d'un texte que le site a
  // écrit avec ce lien sont admis)
  assert.deepEqual(citations(apres0096(), 'alterations-d-etats-et-mode-hyper', lienDuSite(h)), []);
  assert.deepEqual(citations(db, 'alterations-d-etats-et-mode-hyper', ecritParLeSite(h)), []);
  assert.deepEqual(citations(apres0096(), 'états et Mode Hyper', lienDuSite(h)), []);
});

test('0096 : le menu « Mécaniques générales » sans la page, rangs de 1 à 9 (état de la migration) ; le menu courant suit les éditions du site', () => {
  // le menu tel que la migration l'a laissé
  const entree = (e) => ({ id: e.id, page_id: e.page_id });
  const importees = apres0096().prepare("SELECT id, page_id, rang FROM regles_onglet_entree WHERE onglet_id = 'mecaniques-generales' ORDER BY rang, id").all();
  assert.deepEqual(importees.map((e) => e.page_id), ['reussir-une-action', 'jet-de-des', 'reussites-echecs-et-critiques', 'la-magie-en-jeu',
    'rater-ses-sortileges', 'resistances-et-faiblesses', 'alterations-d-etats', 'liste-des-alterations-d-etat', 'meteo'].map((s) => `guide/${s}`));
  assert.deepEqual(importees.map((e) => e.rang), importees.map((_, i) => i + 1));
  // le menu courant : les mêmes entrées, moins celles que le site a supprimées ou envoyées dans un autre onglet, plus celles qu'il a créées ou y a amenées
  const actuelles = db.prepare("SELECT id, page_id FROM regles_onglet_entree WHERE onglet_id = 'mecaniques-generales'").all().map(entree);
  const ici = new Set(actuelles.map((e) => e.id));
  const deplacee = (e) => h.modifiee('regles_onglet_entree', { id: e.id }, 'onglet_id');
  const venues = new Set(importees.map((e) => e.id));
  const attendues = importees.filter((e) => !h.supprimee('regles_onglet_entree', { id: e.id }) && (ici.has(e.id) || !deplacee(e))).map(entree)
    .concat(actuelles.filter((e) => !venues.has(e.id) && (h.creee('regles_onglet_entree', { id: e.id }) || deplacee(e))));
  const tri = (l) => l.map((e) => JSON.stringify(e)).sort();
  assert.deepEqual(tri(actuelles), tri(attendues));
});

testDeLaMigration('0096 rejouée sur son propre résultat : rien ne change (UPDATE gardés)', (t) => {
  // son résultat : la base telle que la migration l'a laissée (les lots du site d'après la 0096 défaits) ; sur l'état courant, un texte que le site
  // aurait réécrit avec l'ancien lien serait réécrit par le rejeu, sans que la migration ait changé
  const chemin = fichierTemporaire('maverick.db', 'retrait-alterations-hyper', { t });
  copyFileSync(cheminDImport({ garder: lotsAvant('0096') }), chemin);
  const base = new DatabaseSync(chemin);
  t.after(() => base.close());
  const etat = () => ['page', 'alias', 'page_source', 'page_tag', 'regles_onglet_entree', 'source', 'competence', 'ecart_source']
    .map((table) => base.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all().map((r) => JSON.stringify(r)).join('\n'));
  const avant = etat();
  base.exec('PRAGMA foreign_keys = ON');
  base.exec('BEGIN');
  executerUneAncienneMigration(base, lire(`data/migrations/${MIGRATION}`));
  base.exec('COMMIT');
  assert.deepEqual(etat(), avant);
  assert.match(lire(`data/migrations/${MIGRATION}`), /historique_modification et de note_version_ligne qui citent la page restent/);
});
