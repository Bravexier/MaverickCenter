// Les objets légendaires (R523, migration 0203), côté service : un lot crée d'un bloc la page du Codex, son mot-clé, l'objet, ses magies et ses blocs ;
// le site modifie une colonne de chaque table (mots-clés, titres des blocs) ; /api/v1/ les sert ; la recherche, les mentions d'un mot-clé et la suppression de
// la page ou d'une magie les suivent. Objets inventés, aucun contenu réel.
//   node --test test/serveur-edition-objets-legendaires.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, appliquer, deposer, lire } from '../serveur/edition-lots.mjs';
import { enregistrer, listes } from '../serveur/edition.mjs';
import { planDeLaPage } from '../serveur/edition-suppression-page.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { mentionsDe } from '../src/lib/mentions-des-mots-cles.mjs';
import { formeCanonique, vocabulaireDesMotsCles } from '../src/lib/mots-cles-balises.mjs';
import { motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { armesDOrigine, chargerObjetsLegendaires, famillesDuTag, textesDeRechercheDesObjets } from '../src/lib/objets-legendaires-db.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-objets-legendaires');
const db = ouvrirBaseVivante(preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'b') }).chemin);
after(() => db.close());

const un = (sql, ...p) => { const l = db.prepare(sql).get(...p); return l ? { ...l } : undefined; };
const toutes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
const TABLES_DE_LOBJET = ['objet_legendaire', 'objet_legendaire_magie', 'objet_legendaire_bloc'];
const etat = () => [...TABLES_DE_LOBJET, 'page', 'mot_cle', 'page_tag', 'page_source', 'source', 'alias'].map((t) => toutes(`SELECT * FROM ${t} ORDER BY 1, 2`));

const PAGE = 'lore/essai-d-objet';
const magies = toutes('SELECT id FROM magie ORDER BY ordre LIMIT 2').map((m) => m.id);
const type = un("SELECT m.categorie_id AS id FROM page p JOIN mot_cle m ON m.id = p.mot_cle_id WHERE p.type = 'lore' AND m.categorie_id IS NOT NULL ORDER BY p.id LIMIT 1").id;
const vocabulaire = () => vocabulaireDesMotsCles(motsClesDeLaBase(db, { elements: false }));
const cite = un('SELECT id, cle FROM mot_cle ORDER BY id LIMIT 1');
const canonique = (texte) => formeCanonique(texte, vocabulaire()).texte;
const EFFETS = canonique(`- Effet d’essai : {{${cite.cle}|une règle}}.`);

const page = {
  id: PAGE, type: 'lore', slug: 'essai-d-objet', titre: 'Essai d’objet', titre_cle: 'essai-dobjet', resume: 'Résumé d’essai.',
  corps_md: 'Lore d’essai.', statut: 'draft', origine: 'docs', source_ref: 'Essai', mot_cle_id: null, slug_adresse: null, definition: null, couleur: null, icone: null,
};
const inserer = (table, cle, apres) => ({ table, cle, operation: 'inserer', apres });
const bloc = (rang, apres) => inserer('objet_legendaire_bloc', { page_id: PAGE, rang }, { page_id: PAGE, rang, ...apres });
const lot = (effets = EFFETS) => ({
  format: 'maverick-lot/1', titre: 'Objet d’essai', nature: 'code',
  operations: [
    inserer('page', { id: PAGE }, page),
    { table: 'mot_cle', cle: { id: { $numero: 'm' } }, operation: 'inserer', apres: { id: { $numero: 'm' }, libelle: page.titre, url: `/${PAGE}/` }, ancrage: { table: 'page', id: PAGE, type } },
    inserer('objet_legendaire', { page_id: PAGE }, { page_id: PAGE, categorie: 'arme', figure: 'epee' }),
    ...magies.map((magie_id, i) => inserer('objet_legendaire_magie', { page_id: PAGE, rang: i + 1 }, { page_id: PAGE, rang: i + 1, magie_id })),
    bloc(1, { type_objet: 'Épée d’essai', texte: effets }),
    bloc(2, { titre: 'Phase d’essai', degats: '+1' }),
    bloc(3, { titre: 'Forme d’essai', mode_super: 1, competence: 'les-deux' }),
  ],
});
const essayer = async (contenu) => {
  const depose = await deposer(() => db, contenu, { enArrierePlan: false, dossier: join(racine, 'essais'), controle: { ouvertHorsEdition: true } });
  return { depose, essai: lire(db, depose.id).essai };
};

test('un lot crée la page, son mot-clé, l’objet, ses magies et ses blocs d’un seul tenant, puis s’annule à l’identique', async () => {
  const avant = etat();
  const refuse = await essayer(lot('Effet {{mot-cle-qui-n-existe-pas|x}}.'));
  assert.notEqual(refuse.essai.verdict, 'applicable', 'un mot-clé inconnu est refusé');
  assert.match(JSON.stringify(refuse.essai), /mot-cle-qui-n-existe-pas/);

  const { depose, essai } = await essayer(lot());
  assert.equal(essai.verdict, 'applicable', JSON.stringify(essai));
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  assert.ok(un('SELECT mot_cle_id FROM page WHERE id = ?', PAGE).mot_cle_id);
  assert.equal(un('SELECT count(*) AS n FROM objet_legendaire_magie WHERE page_id = ?', PAGE).n, magies.length);
  assert.equal(un('SELECT count(*) AS n FROM objet_legendaire_bloc WHERE page_id = ?', PAGE).n, 3);
  assert.equal((await annuler(db, depose.id, {})).etat, 'annule');
  assert.deepEqual(etat(), avant);

  // reposé : les essais qui suivent partent de cet objet
  const encore = await essayer({ ...lot(), titre: 'Objet d’essai reposé' });
  assert.equal((await appliquer(db, encore.depose.id, {})).etat, 'applique');
});

const modifier = (table, cle, valeurs) => enregistrer(db, { page: 'essai', operations: [{ op: 'modifier', table, cle, valeurs }] });
const ligneObjet = () => un('SELECT * FROM objet_legendaire WHERE page_id = ?', PAGE);
const ligneBloc = (rang) => un('SELECT * FROM objet_legendaire_bloc WHERE page_id = ? AND rang = ?', PAGE, rang);

test('le site modifie l’objet et ses blocs : formes canoniques, mot-clé inconnu refusé, saisie vide NULL, liste de la compétence', () => {
  modifier('objet_legendaire', { page_id: PAGE }, { lore_origine: '  Origine d’essai ', mode_super_effet: `Un {{${cite.cle}|effet}}\n- deux lignes`, lore_statut: '   ', arme_origine: ' Légende d’essai ' });
  assert.equal(ligneObjet().arme_origine, 'Légende d’essai');
  assert.equal(ligneObjet().lore_origine, 'Origine d’essai');
  assert.equal(ligneObjet().mode_super_effet, canonique(`Un {{${cite.cle}|effet}}\n- deux lignes`));
  assert.equal(ligneObjet().lore_statut, null);
  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { texte: `Voir {{ ${cite.cle} | la règle }}.`, competence: 'arme-lourde', poids: '  ' });
  assert.equal(ligneBloc(1).texte, canonique(`Voir {{ ${cite.cle} | la règle }}.`));
  assert.equal(ligneBloc(1).competence, 'arme-lourde');
  assert.equal(ligneBloc(1).poids, null);

  for (const [table, cle, valeurs] of [
    ['objet_legendaire', { page_id: PAGE }, { mode_super_apparence: '{{mot-cle-qui-n-existe-pas|x}}' }],
    ['objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { texte: '{{mot-cle-qui-n-existe-pas|x}}' }],
    ['objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { competence: 'arme-moyenne' }],
    ['objet_legendaire', { page_id: PAGE }, { categorie: 'autre' }],
    ['objet_legendaire', { page_id: PAGE }, { figure: 'gemme' }],
    ['objet_legendaire_bloc', { page_id: PAGE, rang: 3 }, { mode_super: 0 }],
  ]) {
    assert.throws(() => modifier(table, cle, valeurs), (e) => e.statut === 400, `${table} ${JSON.stringify(valeurs)}`);
  }
});

test('le dessin de l’objet (migration 0204) : un lot le pose et le retire comme la figure ; le site ne le modifie pas', async () => {
  const illustration = 'illustration:0123456789abcdef';
  const poser = (apres) => essayer({
    format: 'maverick-lot/1', titre: `Dessin d’essai ${apres}`, nature: 'code',
    operations: [{ table: 'objet_legendaire', cle: { page_id: PAGE }, operation: 'modifier', avant: { illustration: null }, apres: { illustration: apres } }],
  });
  const refuse = await poser('portrait:0123456789abcdef');
  assert.notEqual(refuse.essai.verdict, 'applicable', 'un identifiant qui n’est pas une illustration est refusé');

  const { depose, essai } = await poser(illustration);
  assert.equal(essai.verdict, 'applicable', JSON.stringify(essai));
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  assert.equal(ligneObjet().illustration, illustration);
  assert.equal(chargerObjetsLegendaires(db).objets.find((o) => o.id === PAGE).illustration, illustration);
  assert.throws(() => modifier('objet_legendaire', { page_id: PAGE }, { illustration: null }), (e) => e.statut === 400);
  assert.equal((await annuler(db, depose.id, {})).etat, 'annule');
  assert.equal(ligneObjet().illustration, null);
});

test('le titre d’un bloc : requis au-delà du rang 1, refusé au rang 1', () => {
  assert.throws(() => modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { titre: 'Titre d’essai' }), (e) => e.statut === 400 && /premier bloc/.test(e.message));
  assert.throws(() => modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 2 }, { titre: '  ' }), (e) => e.statut === 400 && /Titre/.test(e.message));
  assert.doesNotThrow(() => modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { titre: '' }));
  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 2 }, { titre: 'Autre titre' });
  assert.equal(ligneBloc(2).titre, 'Autre titre');
});

test('la famille d’arme d’un bloc (migration 0205) : posée et vidée sur le site, lue avec son dé ; l’arme de base ne se modifie pas sur le site et ne se supprime pas', async () => {
  const famille = famillesDuTag(db).get(un('SELECT id FROM arme_famille WHERE maitrisable = 1 AND de_brut IS NOT NULL ORDER BY ordre').id);
  const blocLu = () => chargerObjetsLegendaires(db).objets.find((o) => o.id === PAGE).blocs.find((b) => b.rang === 1);
  assert.equal(blocLu().famille, null);

  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { famille_id: famille.id });
  assert.deepEqual(blocLu().famille, famille);
  assert.ok(famille.de && famille.infobulle && famille.libelle);
  assert.ok(listes(db).famillesDArmes.some((f) => f.valeur === famille.id));
  assert.deepEqual(listes(db).famillesDuTag.find((f) => f.id === famille.id), famille);
  const origine = armesDOrigine(db).find((f) => f.id === famille.id);
  assert.deepEqual([origine.libelle, origine.de, origine.infobulle], [famille.libelle, famille.de, famille.infobulle]);

  assert.throws(() => modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { famille_id: 'famille-qui-n-existe-pas' }), (e) => e.statut === 400 && /Famille d’armes/.test(e.message));
  assert.throws(() => modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { arme_id: null }), (e) => e.statut === 400);
  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { famille_id: '' });
  assert.equal(ligneBloc(1).famille_id, null);

  const arme = un('SELECT id FROM arme WHERE famille_id = ? AND de_monstre = 0 AND id NOT IN (SELECT arme_id FROM arme_elementaire) ORDER BY ordre', famille.id)
    ?? un('SELECT id FROM arme WHERE de_monstre = 0 AND id NOT IN (SELECT arme_id FROM arme_elementaire) ORDER BY ordre');
  const { depose, essai } = await essayer({
    format: 'maverick-lot/1', titre: 'Arme de base d’essai', nature: 'code',
    operations: [{ table: 'objet_legendaire_bloc', cle: { page_id: PAGE, rang: 1 }, operation: 'modifier', avant: { arme_id: null }, apres: { arme_id: arme.id } }],
  });
  assert.equal(essai.verdict, 'applicable', JSON.stringify(essai));
  assert.equal((await appliquer(db, depose.id, {})).etat, 'applique');
  assert.equal(ligneBloc(1).arme_id, arme.id);
  assert.throws(() => enregistrer(db, { page: 'ressources/armes', operations: [{ op: 'supprimer', entite: 'arme', cle: { id: arme.id } }] }), (e) => e.statut === 409 && /objets légendaires/.test(e.message));
  assert.equal((await annuler(db, depose.id, {})).etat, 'annule');
  assert.equal(ligneBloc(1).arme_id, null);
});

test('la recherche trouve l’objet par ses effets et son Mode Super ; les mentions d’un mot-clé mènent à sa page', () => {
  modifier('objet_legendaire', { page_id: PAGE }, { mode_super_apparence: 'Apparence introuvable ailleurs' });
  modifier('objet_legendaire_bloc', { page_id: PAGE, rang: 1 }, { texte: `Effet introuvable {{${cite.cle}|ailleurs}}` });
  const texte = textesDeRechercheDesObjets(db).get(PAGE);
  for (const voulu of ['Effet introuvable', 'Apparence introuvable ailleurs', 'Autre titre']) assert.ok(texte.includes(voulu), voulu);
  const mentions = mentionsDe(db, cite.id).filter((m) => m.table === 'objet_legendaire_bloc' && m.cle.page_id === PAGE);
  assert.ok(mentions.length);
  assert.deepEqual(mentions.map((m) => m.page?.id), mentions.map(() => PAGE));
});

test('/api/v1/ : l’objet, ses magies et ses blocs ; PATCH d’un bloc et de l’objet', () => {
  const service = { base: () => db, etat: () => ({}), edition: true, connexion: { session: () => ({ u: 'u-createur', n: 'createur' }) } };
  const appel = (methode, chemin, corps) => traiter({ methode, chemin, entetes: { 'content-type': 'application/json' }, corps: corps && JSON.stringify(corps) }, service);
  const base = `/api/v1/objets-legendaires/${encodeURIComponent(PAGE)}/`;
  const detail = appel('GET', base);
  assert.equal(detail.statut, 200, JSON.stringify(detail.corps));
  assert.ok(JSON.stringify(detail.corps).includes('Apparence introuvable ailleurs'));
  assert.deepEqual(appel('GET', `${base}magies/`).corps.elements.map((l) => l.magie_id), magies);
  assert.equal(appel('GET', `${base}blocs/`).corps.elements.length, 3);
  const patch = appel('PATCH', `${base}blocs/2/`, { degats: '+2' });
  assert.equal(patch.statut, 200, JSON.stringify(patch.corps));
  assert.equal(ligneBloc(2).degats, '+2');
  assert.equal(appel('PATCH', base, { lore_rarete: 'Rare d’essai' }).statut, 200);
  assert.equal(ligneObjet().lore_rarete, 'Rare d’essai');
  assert.equal(appel('PATCH', `${base}blocs/1/`, { titre: 'Non' }).statut, 400);
  assert.equal(appel('POST', `${base}magies/`, { magie_id: magies[0] }).statut, 405);
  assert.equal(appel('DELETE', `${base}blocs/2/`).statut, 405);
});

test('les lignes d’un objet partent avec leur magie ou leur page, et le retrait par un lot s’annule', async () => {
  const lignesDuPlan = (id) => planDeLaPage(db, id).ops.filter((o) => o.op === 'ligne' && o.table.startsWith('objet_legendaire'));
  const porteurs = toutes('SELECT page_id FROM objet_legendaire_magie WHERE magie_id = ? ORDER BY page_id', magies[0]).map((l) => l.page_id); // l'objet d'essai et ceux de la base
  assert.ok(porteurs.includes(PAGE));
  assert.deepEqual(lignesDuPlan(magies[0]).map((o) => [o.table, o.cle.page_id]).sort(), porteurs.map((id) => ['objet_legendaire_magie', id]).sort(), 'la magie supprimée retire son écu de chaque objet');

  const supprimer = (table, cle) => ({ table, cle, operation: 'supprimer', avant: un(`SELECT * FROM ${table} WHERE ${Object.keys(cle).map((c) => `${c} = ?`).join(' AND ')}`, ...Object.values(cle)) });
  const avant = etat();
  const retrait = await essayer({
    format: 'maverick-lot/1', titre: 'Retrait de l’objet d’essai', nature: 'code',
    operations: [
      ...[1, 2, 3].map((rang) => supprimer('objet_legendaire_bloc', { page_id: PAGE, rang })),
      ...magies.map((_, i) => supprimer('objet_legendaire_magie', { page_id: PAGE, rang: i + 1 })),
      supprimer('objet_legendaire', { page_id: PAGE }),
    ],
  });
  assert.equal(retrait.essai.verdict, 'applicable', JSON.stringify(retrait.essai));
  assert.equal((await appliquer(db, retrait.depose.id, {})).etat, 'applique');
  assert.equal(un('SELECT count(*) AS n FROM objet_legendaire WHERE page_id = ?', PAGE).n, 0);
  assert.equal((await annuler(db, retrait.depose.id, {})).etat, 'annule');
  assert.deepEqual(etat(), avant);

  // la page supprimée en forçant : un mot-clé qui y mène
  const url = adresseDeLaPageEnBase(db, PAGE);
  const lien = enregistrer(db, { page: 'regles/glossaire/', operations: [{ op: 'creer', entite: 'mot_cle', valeurs: { libelle: 'Lien d’essai vers objet', url, categories: [type] } }] }).crees[0].id;
  enregistrer(db, { page: 'regles/glossaire/', operations: [{ op: 'supprimer', entite: 'mot_cle', cle: { id: lien }, forcer: true }] });
  for (const table of TABLES_DE_LOBJET) assert.equal(un(`SELECT count(*) AS n FROM ${table} WHERE page_id = ?`, PAGE).n, 0, table);
  assert.equal(un('SELECT count(*) AS n FROM page WHERE id = ?', PAGE).n, 0);
  assert.deepEqual(toutes('PRAGMA foreign_key_check'), []);
});
