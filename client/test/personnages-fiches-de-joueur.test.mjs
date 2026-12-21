// R318 (étape E8) : les fiches de joueur rangées à un compte, côté pages (lib/personnages-liste.mjs, scripts/personnages.mjs ; R330 : réglages sur la fiche,
// lib/fiche-visibilite.mjs, scripts/fiche.mjs). « Visible par » (Tous / MJ, option accessible que pour les MJ / Privé), « Ranger au compte » du Créateur,
// sections « Mes personnages », prétirés et fiches des autres joueurs.
// Le service est testé à part (test/serveur-fiches-de-joueur.test.mjs) ; ici, la logique pure de la page : aucun libellé de menu n'est lu depuis une base, et
// les messages ne sont épinglés que par leur fonctionnement (distincts, non vides, dire que rien n'a changé), jamais par leur prose.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LIBELLES_DES_NIVEAUX } from '../src/lib/compte.mjs';
import {
  LIBELLES_DE_NIVEAU, VISIBILITES, comptesPourRanger, ficheRangee, filtrer, messageDEchec, messageDeRangement, niveauDeLaSession, peutRangerUneFiche,
  personnagesDeLaPage, sectionsDeLaListe, trier,
} from '../src/lib/personnages-liste.mjs';
import * as reglages from '../src/lib/fiche-visibilite.mjs';

const { comptesRangeables, memeContenuHorsReglages, messageDuReglage, peutRanger } = reglages;
// R330 : les règles de la fiche prennent la nature, a_moi et la visibilité ; ces adaptateurs gardent les cas d'origine (une ligne de la liste)
const peutRegler = (p) => reglages.peutRegler(p?.nature, p?.a_moi);
const optionsDeVisibilite = (p, niveau) => reglages.optionsDeVisibilite(p?.visibilite, niveau);

const moi = (niveau, surcharge = {}) => ({ connexion_disponible: true, connecte: true, utilisateur: { nom: 'X', niveau }, ...surcharge });
const pretire = (id, surcharge = {}) => ({ id, nom: id, nature: 'pretire', proprietaire: null, visibilite: 'tous', a_moi: false, niveau_global: 1, xp: 0, classes: [], ...surcharge });
const joueur = (id, surcharge = {}) => ({ id, nom: id, nature: 'joueur', proprietaire: { id: 'u-autre', nom_affichage: 'Autre' }, visibilite: 'tous', a_moi: false, niveau_global: 1, xp: 0, classes: [], ...surcharge });
const valeurs = (options) => options.map((o) => o.valeur);

test('R318 : le niveau de la session vient de GET /api/moi/, null sans session lisible', () => {
  for (const niveau of ['observateur', 'joueur', 'mj', 'createur']) assert.equal(niveauDeLaSession(moi(niveau)), niveau);
  assert.equal(niveauDeLaSession(null), null, 'le service ne répond pas');
  assert.equal(niveauDeLaSession(moi('joueur', { connecte: false })), null, 'déconnecté');
  assert.equal(niveauDeLaSession({ connexion_disponible: true, connecte: false, non_membre: true }), null, 'non-membre');
  assert.equal(niveauDeLaSession(moi('roi')), null, 'niveau inconnu');
  assert.equal(niveauDeLaSession(moi(undefined)), null);
});

test('R318 (2), R330 : les trois visibilités et leurs libellés exacts, sans parenthèses, dans l’ordre du propriétaire ; la liste et la fiche s’accordent', () => {
  assert.deepEqual(VISIBILITES.map((v) => v.valeur), ['tous', 'mj', 'privee']);
  assert.deepEqual(VISIBILITES.map((v) => v.libelle), ['Tous', 'MJ', 'Privé']);
  assert.deepEqual(reglages.VISIBILITES, VISIBILITES, 'la copie de la fiche (lib/fiche-visibilite.mjs) est la même');
});

test('R318, R351 : le menu « Visible par » n’est réglé que sur une fiche de joueur, par son seul propriétaire (un Créateur non plus)', () => {
  const aMoi = joueur('a', { a_moi: true });
  const autre = joueur('b');
  assert.equal(peutRegler(aMoi, 'joueur'), true);
  assert.equal(peutRegler(aMoi, 'observateur'), true, 'le propriétaire règle sa fiche, quel que soit son niveau (le service refuse seulement « MJ » en dessous)');
  assert.equal(peutRegler(autre, 'joueur'), false, 'la fiche d’un autre joueur');
  assert.equal(peutRegler(autre, 'mj'), false, 'un MJ voit la fiche d’un autre sans la régler');
  assert.equal(peutRegler(autre, 'createur'), false, 'R351 : un Créateur voit la fiche d’un joueur sans la régler');
  assert.equal(peutRegler(pretire('p'), 'createur'), false, 'un prétiré n’a pas de « Visible par » (le service répond 400)');
  assert.equal(peutRegler(pretire('p', { a_moi: true }), 'createur'), false);
  assert.equal(peutRegler(aMoi, null), true, 'a_moi ne vient que d’une session : le service décide');
  assert.equal(peutRegler(autre, null), false);
  assert.equal(peutRegler(undefined, 'createur'), false);
});

test('R318 (2) : « MJ » n’est proposé qu’à une session de niveau MJ ou Créateur, sauf sur une fiche déjà en « mj »', () => {
  const tous = joueur('a', { a_moi: true, visibilite: 'tous' });
  assert.deepEqual(valeurs(optionsDeVisibilite(tous, 'joueur')), ['tous', 'privee']);
  assert.deepEqual(valeurs(optionsDeVisibilite(tous, 'observateur')), ['tous', 'privee']);
  assert.deepEqual(valeurs(optionsDeVisibilite(tous, null)), ['tous', 'privee']);
  for (const niveau of ['mj', 'createur']) assert.deepEqual(valeurs(optionsDeVisibilite(tous, niveau)), ['tous', 'mj', 'privee'], niveau);
  // déjà en « mj » : le menu le dit, mais un joueur ne peut pas le rechoisir
  const enMj = joueur('a', { a_moi: true, visibilite: 'mj' });
  const pourJoueur = optionsDeVisibilite(enMj, 'joueur');
  assert.deepEqual(valeurs(pourJoueur), ['tous', 'mj', 'privee']);
  assert.equal(pourJoueur.find((o) => o.valeur === 'mj').selectionnee, true);
  assert.equal(pourJoueur.find((o) => o.valeur === 'mj').choisissable, false);
  assert.ok(pourJoueur.filter((o) => o.valeur !== 'mj').every((o) => o.choisissable));
  assert.equal(optionsDeVisibilite(enMj, 'mj').find((o) => o.valeur === 'mj').choisissable, true);
});

test('R318 : une seule option est sélectionnée, celle de la visibilité en place', () => {
  for (const visibilite of ['tous', 'mj', 'privee']) {
    const options = optionsDeVisibilite(joueur('a', { visibilite }), 'createur');
    assert.deepEqual(options.filter((o) => o.selectionnee).map((o) => o.valeur), [visibilite]);
  }
});

test('R318 (4), R351 : « Ranger au compte » est réservé à une session de niveau Créateur, sur un prétiré', () => {
  assert.equal(peutRanger('createur'), true);
  assert.equal(peutRanger('createur', 'pretire'), true);
  assert.equal(peutRanger('createur', 'joueur'), false, 'R351 : la fiche d’un joueur reste à celui qui l’a créée');
  for (const niveau of ['mj', 'joueur', 'observateur', null, undefined]) assert.equal(peutRanger(niveau, 'pretire'), false, String(niveau));
});

test('R318 : les comptes où ranger une fiche, sans son propriétaire actuel, triés par nom', () => {
  const comptes = [
    { id: 'u3', nom_affichage: 'zoé', niveau: 'joueur' },
    { id: 'u1', nom_affichage: 'Alice', niveau: 'createur' },
    { id: 'u2', nom_affichage: 'Émile', niveau: 'mj' },
    { id: 'u4', nom_affichage: 'alice', niveau: 'observateur' },
  ];
  assert.deepEqual(comptesRangeables(comptes, null).map((c) => c.id), ['u1', 'u4', 'u2', 'u3'], 'sans casse ni accent d’ordre, puis par identifiant');
  assert.deepEqual(comptesRangeables(comptes, 'u1').map((c) => c.id), ['u4', 'u2', 'u3'], 'le propriétaire actuel n’y est pas');
  const [alice, alice2] = comptesRangeables(comptes, null);
  assert.notEqual(alice.libelle, alice2.libelle, 'deux comptes de même nom se distinguent par leur niveau');
  assert.ok(alice.libelle.includes(LIBELLES_DE_NIVEAU.createur));
  assert.deepEqual(comptesRangeables(null, null), []);
  assert.deepEqual(comptesRangeables([null, { nom_affichage: 'sans id' }], null), []);
});

test('R318, R395 : deux sections (les prétirés ont leur page), l’ordre du tri gardé dans chacune', () => {
  const liste = [
    joueur('d', { nom: 'D', niveau_global: 4, xp: 400 }), pretire('c', { nom: 'C', xp: 300 }), joueur('a', { nom: 'A', a_moi: true, xp: 100 }),
    pretire('b', { nom: 'B', xp: 200 }), joueur('e', { nom: 'E', a_moi: true, xp: 500 }),
  ];
  const triee = trier(filtrer(liste, {}), 'nom', 'asc');
  const s = sectionsDeLaListe(triee);
  assert.deepEqual(s.mes.map((x) => x.id), ['a', 'e']);
  assert.deepEqual(s.autres.map((x) => x.id), ['d']);
  assert.equal(s.mes.length + s.autres.length, liste.filter((x) => x.nature === 'joueur').length, 'chaque fiche de joueur dans une seule section, aucun prétiré');
  // tri par niveau (XP), sens inverse : l'ordre de la liste triée se retrouve dans chaque section
  const parXp = sectionsDeLaListe(trier(liste, 'niveau', 'desc'));
  assert.deepEqual(parXp.mes.map((x) => x.id), ['e', 'a']);
});

test('R318 : une fiche à moi est toujours dans « Mes personnages » ; un prétiré (ou une fiche sans nature) n’est dans aucune section', () => {
  const s = sectionsDeLaListe([joueur('a', { a_moi: true }), { id: 'vieux', nom: 'vieux' }, pretire('p')]);
  assert.deepEqual(s.mes.map((x) => x.id), ['a']);
  assert.deepEqual(s.autres, []);
  assert.deepEqual(sectionsDeLaListe([]), { mes: [], autres: [], sans: [] });
});

test('R318 : un échec de réglage dit que rien n’a changé, et distingue la porte du site de dev d’un droit manquant (liste : copie ; fiche : réglages, R330)', () => {
  for (const [action, fabrique] of [['copie', messageDEchec], ['visibilite', messageDuReglage], ['proprietaire', messageDuReglage]]) {
    const messages = new Set();
    for (const [statut, corps] of [[null, null], [401, null], [403, { acces: 'niveau' }], [403, { erreur: 'refusé' }], [404, null], [400, { erreur: 'compte inconnu' }], [500, null], [undefined, undefined]]) {
      const m = fabrique(action, statut, corps);
      assert.equal(typeof m, 'string');
      assert.ok(m.length > 10, `${action} ${statut}`);
      messages.add(m);
    }
    assert.equal(messages.size, 7, `${action} : des messages distincts selon la cause (le service muet vaut statut absent)`);
  }
  assert.notEqual(messageDuReglage('visibilite', 403, null), messageDuReglage('proprietaire', 403, null), 'selon l’action');
  assert.ok(messageDuReglage('proprietaire', 400, { erreur: 'compte inconnu' }).includes('compte inconnu'), 'le motif du service est repris');
  assert.ok(messageDuReglage('visibilite', 403, { acces: 'niveau', niveau_requis: 'createur' }).includes(LIBELLES_DES_NIVEAUX.createur), 'la porte du site de dev dit le niveau requis qu’elle renvoie');
  assert.ok(!Object.values(LIBELLES_DES_NIVEAUX).some((n) => messageDuReglage('visibilite', 403, { acces: 'niveau' }).includes(n)), 'sans niveau_requis, aucun niveau n’est nommé');
  assert.ok(!messageDuReglage('visibilite', 400, { erreur: 42 }).includes('42'), 'un motif qui n’est pas un texte est ignoré');
  assert.ok(messageDEchec('copie', 404, null).length > 10, 'la liste garde le message de la copie');
});

test('R318 : les libellés de niveau recopiés sont ceux de lib/compte.mjs', () => {
  assert.deepEqual({ ...LIBELLES_DE_NIVEAU }, { ...LIBELLES_DES_NIVEAUX });
});

test('R318 : le script de page n’importe que lib/personnages-liste.mjs (jamais lib/compte.mjs ni un module d’une autre page)', () => {
  const source = readFileSync(new URL('../src/scripts/personnages.mjs', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['../lib/personnages-liste.mjs']);
  const compte = readFileSync(new URL('../src/scripts/compte.mjs', import.meta.url), 'utf8');
  assert.ok(![...compte.matchAll(/from '([^']+)'/g)].some((m) => m[1].includes('personnages-liste')), 'scripts/compte.mjs n’importe pas le module de la liste');
  // R330 : plus de réglage dans la liste ; ils passent sur la fiche, par les routes du service (R318)
  // R424 : seul « Ranger au compte… » d'une fiche sans joueur (R422) revient dans la liste, par proprietaire/ et utilisateurs/ ; « Visible par » reste sur la fiche
  assert.ok(!source.includes('visibilite/'), 'liste : visibilite/');
  for (const route of ['proprietaire/', 'utilisateurs/']) assert.ok(source.includes(route), `liste : ${route} (R424)`);
  const fiche = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
  for (const route of ['visibilite/', 'proprietaire/', 'utilisateurs/']) assert.ok(fiche.includes(route), `fiche : ${route}`);
  assert.ok(fiche.includes("from '../lib/fiche-visibilite.mjs'"), 'la fiche importe sa copie des réglages');
  assert.ok(!fiche.includes('personnages-liste'), 'jamais le module de la liste');
});

test('R330 : après un réglage, la page reprend la nouvelle version si seul le réglage a changé (sinon « Enregistrer » dira le conflit)', () => {
  const chargee = { id: 'a', nom: 'A', nature: 'joueur', proprietaire_id: 'u1', visibilite: 'tous', xp: 10, version: 'v1' };
  assert.equal(memeContenuHorsReglages(chargee, { ...chargee, visibilite: 'privee', version: 'v2' }), true);
  assert.equal(memeContenuHorsReglages(chargee, { ...chargee, proprietaire_id: 'u2', version: 'v3' }), true, 'rangée à un autre compte');
  assert.equal(memeContenuHorsReglages(chargee, { ...chargee, xp: 20, version: 'v4' }), false, 'changée ailleurs entre-temps');
  assert.equal(memeContenuHorsReglages(null, chargee), false);
});

test('R330, R351 : la fiche montre « Visible par » au seul propriétaire, sur une fiche de joueur ; « MJ » choisissable par MJ et Créateur', () => {
  assert.equal(reglages.peutRegler('joueur', true, 'joueur'), true);
  assert.equal(reglages.peutRegler('joueur', false, 'mj'), false);
  assert.equal(reglages.peutRegler('joueur', false, 'createur'), false);
  assert.equal(reglages.peutRegler('pretire', true, 'createur'), false);
  assert.deepEqual(reglages.optionsDeVisibilite('privee', 'joueur').map((o) => o.libelle), ['Tous', 'Privé']);
  assert.deepEqual(reglages.optionsDeVisibilite('privee', 'mj').map((o) => o.libelle), ['Tous', 'MJ', 'Privé']);
  // la page : le menu à côté d'« Enregistrer », le bouton « Retour », plus de surtitre
  const page = readFileSync(new URL('../src/pages/fiche/index.astro', import.meta.url), 'utf8');
  // (2026-12-04 : « Visible par » juste avant « Enregistrer », au bout de la barre)
  assert.match(page, /<label class="fiche-reglage" id="fiche-visibilite-champ" hidden>Visible par <select id="fiche-visibilite"><\/select><\/label>\s*<button type="button" class="fiche-barre__principal" id="fiche-enregistrer"/);
  assert.match(page, /<a class="fiche-retour" id="fiche-retour" href=\{url\('personnages\/'\)\}>/);
  assert.doesNotMatch(page, /fiche-surtitre|tous les personnages<\/a>/);
});

test('R318 : un seul GET /api/moi/ par page (skill zone-menu) : personnages.mjs n’en fait aucun et lit la réponse que scripts/compte.mjs publie', () => {
  const source = readFileSync(new URL('../src/scripts/personnages.mjs', import.meta.url), 'utf8');
  const compte = readFileSync(new URL('../src/scripts/compte.mjs', import.meta.url), 'utf8');
  const code = (texte) => texte.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n'); // sans commentaires
  // aucune requête vers moi/ (le service est interrogé par `${racine.dataset.api}…`, jamais en dur) ; les fetch à adresse écrite sont ceux de la liste (la copie passe par `chemin` ; R330 : plus de comptes ici)
  assert.ok(!/moi\//.test(code(source)), 'aucune adresse moi/ dans le code de personnages.mjs');
  const appels = [...code(source).matchAll(/fetch\(`\$\{racine\.dataset\.api\}([^`$]+)/g)].map((m) => m[1]);
  assert.ok(appels.length >= 1 && appels.every((a) => /^personnages\//.test(a) || a === 'utilisateurs/'), appels.join(' '));
  // la lecture : la propriété si l'événement a déjà eu lieu, sinon l'événement
  assert.ok(code(source).includes('window.maverickMoi') && code(source).includes("'maverick:moi'"));
  // la publication : compte.mjs, qui fait la seule demande
  assert.ok(code(compte).includes('maverickMoi') && code(compte).includes("'maverick:moi'") && code(compte).includes('dispatchEvent'));
  assert.equal([...code(compte).matchAll(/\bfetch\(`\$\{api\}moi\//g)].length, 1, 'une seule demande à moi/ dans compte.mjs');
});

test('R318 : le module de la liste reste sans navigateur ni Astro (skill site-version-portable)', () => {
  const source = readFileSync(new URL('../src/lib/personnages-liste.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(document|window|location|localStorage|fetch)\b\s*[.(]|from 'astro|import\.meta\.env/);
});

const detachee = (id, surcharge = {}) => ({ id, nom: id, nature: 'detachee', proprietaire: null, visibilite: 'tous', a_moi: false, peut_ranger: false, niveau_global: 1, xp: 0, classes: [], ...surcharge });

test('R424 : les fiches détachées forment la section « Fiches sans joueur », dans l’ordre du tri ; ni prétiré ni fiche de joueur n’y entrent', () => {
  const liste = [detachee('x', { nom: 'X' }), joueur('d', { nom: 'D' }), pretire('p'), detachee('b', { nom: 'B' }), joueur('a', { nom: 'A', a_moi: true })];
  const s = sectionsDeLaListe(trier(filtrer(liste, {}), 'nom', 'asc'));
  assert.deepEqual(s.sans.map((x) => x.id), ['b', 'x']);
  assert.deepEqual(s.mes.map((x) => x.id), ['a']);
  assert.deepEqual(s.autres.map((x) => x.id), ['d']);
  assert.deepEqual(sectionsDeLaListe([]).sans, [], 'section vide : la page la cache');
  assert.deepEqual(personnagesDeLaPage(liste).map((x) => x.id), ['x', 'd', 'b', 'a'], 'la page garde les fiches de joueur et les détachées, jamais un prétiré');
  assert.deepEqual(personnagesDeLaPage(null), []);
});

test('R422, R424 : « Ranger au compte… » seulement d’une session Créateur, sur une détachée que le service dit rangeable', () => {
  assert.equal(peutRangerUneFiche('createur', detachee('x', { peut_ranger: true })), true);
  assert.equal(peutRangerUneFiche('createur', detachee('x')), false, 'le service ne dit pas peut_ranger');
  for (const niveau of ['observateur', 'joueur', 'mj', null]) assert.equal(peutRangerUneFiche(niveau, detachee('x', { peut_ranger: true })), false, String(niveau));
  assert.equal(peutRangerUneFiche('createur', joueur('j', { peut_ranger: true })), false, 'R351 : la fiche d’un joueur ne change pas de main');
});

test('R422 : le menu des comptes ne propose que Joueur, MJ et Créateur, triés sans tenir compte de la casse', () => {
  const comptes = comptesPourRanger([
    { id: 'u3', nom_affichage: 'zoe', niveau: 'mj' }, { id: 'u1', nom_affichage: 'Alice', niveau: 'joueur' }, { id: 'u2', nom_affichage: 'Obs', niveau: 'observateur' },
    { id: 'u4', nom_affichage: 'bob', niveau: 'createur' }, { id: 'u5', nom_affichage: 'Inconnu', niveau: 'roi' }, null,
  ]);
  assert.deepEqual(comptes.map((c) => c.id), ['u1', 'u4', 'u3']);
  assert.ok(comptes.every((c) => c.libelle.includes(c.nom)), 'le libellé porte le nom');
  assert.deepEqual(comptesPourRanger(undefined), []);
});

test('R422, R424 : la réponse du rangement met la fiche à jour (fiche de joueur privée du compte), sans réponse exploitable la fiche reste', () => {
  const avant = detachee('x', { peut_ranger: true });
  const apres = ficheRangee(avant, { id: 'x', nature: 'joueur', proprietaire: { id: 'u1', nom_affichage: 'Alice' }, visibilite: 'privee' });
  assert.equal(apres.nature, 'joueur');
  assert.deepEqual(apres.proprietaire, { id: 'u1', nom_affichage: 'Alice' });
  assert.equal(apres.visibilite, 'privee');
  assert.equal(apres.peut_ranger, false);
  assert.equal(apres.a_moi, false);
  assert.equal(ficheRangee(avant, { id: 'x', nature: 'joueur', proprietaire: { id: 'u1', nom_affichage: 'Alice' }, visibilite: 'privee' }, 'u1').a_moi, true, 'rangée à soi');
  assert.equal(ficheRangee(avant, null), avant);
  assert.equal(ficheRangee(avant, { nature: 'detachee' }), avant);
  const s = sectionsDeLaListe([apres]);
  assert.deepEqual([s.sans.length, s.autres.length], [0, 1], 'elle quitte « Fiches sans joueur »');
  assert.ok(messageDeRangement('X', 'Alice').includes('Alice'));
});

test('R423 : la zone de partage ne se propose qu’au propriétaire d’une fiche de joueur, avec une session (ni prétiré, ni détachée, ni version portable)', () => {
  assert.equal(reglages.peutPartager('joueur', true, 'joueur'), true);
  assert.equal(reglages.peutPartager('joueur', true, 'createur'), true);
  assert.equal(reglages.peutPartager('joueur', false, 'createur'), false, 'R351 : la fiche d’un autre, un Créateur non plus');
  assert.equal(reglages.peutPartager('pretire', true, 'createur'), false);
  assert.equal(reglages.peutPartager('detachee', false, 'createur'), false);
  assert.equal(reglages.peutPartager('joueur', true, null), false, 'version portable ou visiteur : pas de niveau');
});

test('R423 : les cases viennent des possibles et des destinataires ; un destinataire hors de ses groupes est signalé et bloque l’enregistrement tant qu’il est coché', () => {
  const corps = {
    id: 'f',
    possibles: [{ id: 'u2', nom_affichage: 'bob' }, { id: 'u1', nom_affichage: 'Alice' }],
    destinataires: [{ id: 'u1', nom_affichage: 'Alice', dans_un_groupe: true }, { id: 'u9', nom_affichage: 'Parti', dans_un_groupe: false }],
  };
  const { lignes, aucunGroupe } = reglages.lignesDuPartage(corps);
  assert.equal(aucunGroupe, false);
  assert.deepEqual(lignes.map((l) => l.id), ['u1', 'u2', 'u9'], 'triées par nom sans la casse');
  assert.deepEqual(lignes.map((l) => l.coche), [true, false, true]);
  assert.deepEqual(lignes.map((l) => l.horsGroupe), [false, false, true]);
  const bloque = reglages.partageAEnvoyer(lignes, ['u1', 'u9']);
  assert.deepEqual(bloque, { ok: false, bloquants: ['u9'] }, 'le service refuserait (400) : la page n’envoie pas');
  assert.deepEqual(reglages.partageAEnvoyer(lignes, ['u1', 'u2']), { ok: true, utilisateurs: ['u1', 'u2'] });
  assert.deepEqual(reglages.partageAEnvoyer(lignes, []), { ok: true, utilisateurs: [] }, 'tout décoché : plus aucun partage');
});

test('R423 : sans membre de groupe à qui montrer la fiche, aucune case et un message ; une réponse illisible ne casse rien', () => {
  const vide = reglages.lignesDuPartage({ id: 'f', possibles: [], destinataires: [] });
  assert.deepEqual(vide, { lignes: [], aucunGroupe: true });
  assert.ok(reglages.MESSAGE_PARTAGE_SANS_GROUPE.length > 0 && reglages.MESSAGE_PARTAGE_HORS_GROUPE.length > 0 && reglages.MESSAGE_PARTAGE_SANS_GROUPE !== reglages.MESSAGE_PARTAGE_HORS_GROUPE);
  assert.deepEqual(reglages.lignesDuPartage(null), { lignes: [], aucunGroupe: true });
  assert.deepEqual(reglages.lignesDuPartage({ possibles: 'x', destinataires: [null, { nom_affichage: 'sans id' }] }).lignes, []);
});

test('R423 : les messages d’un partage qui échoue sont distincts selon le statut et disent que rien n’a changé', () => {
  const messages = [null, 401, 403, 404, 400, 500].map((statut) => reglages.messageDuPartage('ecriture', statut, null));
  assert.equal(new Set(messages).size, messages.length);
  assert.ok(reglages.messageDuPartage('ecriture', 400, { erreur: 'compte hors groupe' }).includes('compte hors groupe'));
  assert.notEqual(reglages.messageDuPartage('lecture', 500), reglages.messageDuPartage('ecriture', 500));
});

test('R423 : la page de la fiche porte la zone de partage, que le script de la fiche pilote par ses routes (jamais celui de la liste)', () => {
  const page = readFileSync(new URL('../src/pages/fiche/index.astro', import.meta.url), 'utf8');
  for (const id of ['fiche-partage-champ', 'fiche-partage-texte', 'fiche-partage-liste', 'fiche-partage-enregistrer']) assert.ok(page.includes(`id="${id}"`), id);
  const fiche = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
  assert.ok(fiche.includes('/partage/`') && fiche.includes("'partage/'"), 'GET et PUT du partage');
  const liste = readFileSync(new URL('../src/scripts/personnages.mjs', import.meta.url), 'utf8');
  assert.ok(!liste.includes('partage/'), 'le partage se règle sur la fiche');
});
