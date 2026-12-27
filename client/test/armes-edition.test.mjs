// L'extension de l'éditeur pour la page Armes (src/scripts/edition/armes.mjs), exécutée dans un faux navigateur (test/aide-faux-dom.mjs) avec un faux
// éditeur, sur les familles du menu latéral du site (R321 (2) : sous « Armes » ; une seule liste, mêlée puis distance ; demandes du propriétaire, 2026-11-05 : « un menu lattéral sur la
// gauche », « Liste unique » ; components/armes/ArmesPage.astro) : une arme ajoutée puis retirée (surcouche) refait le compte du tableau de sa famille
// et celui de son entrée du menu (`[data-armes-menu-compte]`) ; une arme créée (« + Ajouter une arme ») s'ajoute à la fin du tableau de sa famille, qui
// s'affiche (évènement « armes:afficher » du script de la page, envoyé sur le document). Les lignes sont celles de la base
// (lib/armes-rendu.mjs#htmlDeLigneDArme).
// Familles d'armes (décision R159 : « la possibilité de changer le nom et leur dés, ou même de créer un nouvel onglet donc un nouveau tableau si
// besoin ») : un seul « + Nouvelle famille », en bas du menu (« Un seul bouton en bas », 2026-11-05), dont le formulaire (son bouton dans un `li.armes-menu__nouvelle`, en fin de liste) demande la catégorie (mêlée ou
// distance) ; l'entrée et le tableau vide tirés des modèles de la page (`<template data-armes-modele>` : ceux de la page construite quand dist/ existe,
// sinon des modèles réduits aux jetons), insérés à chaud à la fin des familles de leur catégorie, affichés ; un refus du service tel quel ; la surcouche
// dessine une famille créée avant ses armes ; `fin()` retire les boutons.
//   node --test test/armes-edition.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { contexteDesArmes, chargerArmes } from '../src/lib/armes-db.mjs';
import { htmlDeLigneDArme, htmlDeLigneDArmeElementaire, MODELE_DE_FAMILLE } from '../src/lib/armes-rendu.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { cleDeLigne } from '../src/lib/edition-modele.mjs';
import { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import { poserDesArmesElementaires } from './aide-armes-elementaires.mjs';
import { copieDEssai } from './aide-contenu-fourni.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { cliquer, el, Element, fauxDocument } from './aide-faux-dom.mjs';

const db = ouvrirBase();
const contexte = contexteDesArmes(db);
const { familles, solidite_elementaire: solidite } = chargerArmes(db);
// les armes élémentaires (R401) sont déposées par un lot du site de dev : l'état d'import n'en a pas, une copie d'essai pose les siennes
const copieElementaire = new DatabaseSync(copieDEssai(dossierTemporaire('armes-edition'), (copie) => { poserDesArmesElementaires(copie); }), { readOnly: true });
after(() => copieElementaire.close());
const deuxElementaires = chargerArmes(copieElementaire).familles.flatMap((f) => f.armes_elementaires).slice(0, 2);
// une famille de deux armes au moins : la première est sur la page, la seconde est « créée » ; une famille de l'autre catégorie, sur la page aussi
const famille = familles.find((f) => f.armes.length >= 2);
const autre = familles.find((f) => f.categorie !== famille.categorie);
const [presente, nouvelle] = famille.armes;
const RANG = { contact: 0, distance: 1 };
let numero = 0;

// les modèles d'une famille créée : ceux de la page construite (components/armes/ArmesPage.astro), sinon réduits aux jetons de MODELE_DE_FAMILLE
const construite = fileURLToPath(new URL('../dist/ressources/armes/index.html', import.meta.url));
const MODELES_CONSTRUITS = existsSync(construite)
  ? Object.fromEntries([...readFileSync(construite, 'utf8').matchAll(/<template data-armes-modele="(entree|famille)">([\s\S]*?)<\/template>/g)].map((m) => [m[1], m[2]]))
  : null;
const { id: ID, nom: NOM, de_brut: DE, cout_libelle: COUT } = MODELE_DE_FAMILLE;
const MODELES_REDUITS = {
  entree: `<li class="armes-menu__entree"><a class="menu-site__lien menu-site__lien--ancre menu-site__lien--famille" id="armes-menu-famille-${ID}" href="#famille-${ID}"><span class="armes-menu__nom">${NOM}</span><span class="armes-menu__de">${DE}</span><span class="armes-menu__compte" data-armes-menu-compte>0 arme</span></a></li>`,
  famille: `<section class="tableau armes-famille" id="famille-${ID}" data-note><h3 class="armes-famille__titre"><span class="armes-famille__nom" data-ed="[&quot;arme_famille&quot;,{&quot;id&quot;:&quot;${ID}&quot;},&quot;nom&quot;]">${NOM}</span><span class="armes-famille__compte">0 arme</span></h3><table><thead><tr><th><span>${COUT}</span></th></tr></thead><tbody></tbody></table></section>`,
};

/**
 * La page : le menu, une seule liste (l'entrée de la famille, puis ou avant celle de l'autre catégorie : mêlée puis distance), les tableaux dans le même
 * ordre (celui de la famille : une arme, ou deux avec `elementaires`, chacune suivie d'une arme élémentaire d'essai comme sur la page construite,
 * components/armes/TableauArmes.astro, R401 ; celui de l'autre famille, vide), les modèles d'une famille créée (`modeles`) ; rend la famille, son entrée,
 * la liste, le menu, les tableaux et l'extension.
 */
async function charger({ modeles = MODELES_REDUITS, elementaires = false } = {}) {
  const tbody = el('tbody', {});
  for (const [i, arme] of (elementaires ? [presente, nouvelle] : [presente]).entries()) {
    const siennes = elementaires ? [{ ...deuxElementaires[i], arme_id: arme.id }] : [];
    tbody.insertAdjacentHTML('beforeend', htmlDeLigneDArme(arme, { ...contexte, elementaires: siennes }));
    for (const ae of siennes) tbody.insertAdjacentHTML('beforeend', htmlDeLigneDArmeElementaire(ae, { solidite }, contexte));
  }
  const panneau = el('section', { class: 'tableau armes-famille is-active', id: `famille-${famille.id}` },
    el('h3', { class: 'armes-famille__titre' }, el('span', { class: 'armes-famille__compte' }, '1 arme')), el('table', {}, tbody));
  const panneauAutre = el('section', { class: 'tableau armes-famille', id: `famille-${autre.id}` }, el('table', {}, el('tbody', {})));
  const entreeDe = (f, actif) => el('li', { class: 'armes-menu__entree' },
    el('a', { class: 'menu-site__lien menu-site__lien--famille', id: `armes-menu-famille-${f.id}`, href: `#famille-${f.id}`, ...(actif ? { 'aria-current': 'true' } : {}) },
      el('span', { class: 'armes-menu__compte', 'data-armes-menu-compte': '' }, '1 arme')));
  const entree = entreeDe(famille, true);
  const entreeAutre = entreeDe(autre, false);
  const avant = RANG[famille.categorie] < RANG[autre.categorie];
  // le menu du site (R321 (2)) : l'entrée « Armes » et ses familles dans son sous-menu, hors de la page
  const liste = el('ul', { class: 'menu-site__sous-liste' }, ...(avant ? [entree, entreeAutre] : [entreeAutre, entree]));
  const menu = el('nav', { class: 'menu-site', 'data-menu-site': '' }, el('div', { class: 'menu-site__sous' }, liste));
  const tableaux = el('div', { class: 'armes-tableaux' }, ...(avant ? [panneau, panneauAutre] : [panneauAutre, panneau]));
  const modele = (nom) => {
    const t = el('template', { 'data-armes-modele': nom });
    t.innerHTML = modeles[nom];
    return t;
  };
  const racine = el('div', { class: 'armes', 'data-armes': '' }, el('div', { class: 'armes-vue' }, tableaux), modele('entree'), modele('famille'));
  const document = fauxDocument(menu, racine);
  Object.assign(globalThis, { document, Element, CSS: { escape: (t) => String(t).replace(/["\\]/g, '\\$&') } });
  const evenements = [];
  document.addEventListener('armes:rafraichir', () => evenements.push('armes:rafraichir'));
  const affichees = [];
  document.addEventListener('armes:afficher', (e) => affichees.push(e.detail?.famille));
  const { armes: extension } = await import(`../src/scripts/edition/armes.mjs?page=${(numero += 1)}`);
  const comptes = () => [panneau.querySelector('.armes-famille__compte').textContent, entree.querySelector('[data-armes-menu-compte]').textContent];
  /** les familles du menu et celles des tableaux, dans l'ordre (les mêmes : les tableaux suivent le menu) */
  const ordre = () => {
    // sans « + Nouvelle famille » (`li.armes-menu__nouvelle`, en fin de liste en mode modification)
    const duMenu = liste.children.filter((li) => li.querySelector('.menu-site__lien--famille')).map((li) => li.querySelector('.menu-site__lien--famille').getAttribute('href').replace('#famille-', ''));
    assert.deepEqual(tableaux.children.map((t) => t.id.replace('famille-', '')), duMenu, 'les tableaux dans l’ordre du menu');
    return duMenu;
  };
  return { panneau, entree, liste, menu, tableaux, extension, affichees, comptes, ordre, racine, evenements, document };
}

/**
 * Un faux éditeur : ses listes, et la création renvoyée par le service (`ligne` : la ligne créée, de la table `table`) ; `refus` : l'erreur que le
 * service lève à la place ; les appels reçus (`appels`), les champs montés (`montes`).
 */
function fauxEditeur(ligne, { table = 'arme', refus = null, enEdition = false } = {}) {
  const ed = {
    listes: { ...contexte, famillesDArmes: familles.map((f) => ({ valeur: f.id, libelle: f.nom, categorie: f.categorie })) },
    page: 'ressources/armes', enEdition, lignes: new Map(), annonces: [], appels: [], montes: [],
    formulaire: (f) => { ed.dernierFormulaire = f; },
    appel: async (...args) => {
      ed.appels.push(args);
      if (refus) throw refus;
      return { lignes: [{ table, cle: { id: ligne.id }, ligne }] };
    },
    annoncer: (t) => ed.annonces.push(t),
    monterChamps: (portee) => ed.montes.push(portee),
  };
  return ed;
}

/** Une famille telle que le service la renvoie à sa création (la ligne arme_famille). */
const familleCreee = (valeurs = {}) => ({
  id: 'frondes-de-test', nom: 'Frondes d’essai', de_brut: 'D6', cout_libelle: 'Coût en plus/moins (unité)', categorie: famille.categorie, note_brut: null,
  libelle_brut: 'Frondes d’essai - D6', nom_lecture: 'Frondes d’essai', maitrisable: 1, ordre: 99, ...valeurs,
});

/** L'ordre attendu du menu : `id` ajoutée à la fin des familles de sa catégorie (mêlée puis distance). */
const avecALaFin = (ids, id, categorie) => {
  const rang = (x) => RANG[x === id ? categorie : familles.find((f) => f.id === x).categorie];
  const i = ids.findIndex((x) => rang(x) > RANG[categorie]);
  return i < 0 ? [...ids, id] : [...ids.slice(0, i), id, ...ids.slice(i)];
};

test('une arme ajoutée puis retirée (surcouche) : le compte du tableau et celui de son entrée du menu suivent', async () => {
  const p = await charger();
  const ed = fauxEditeur(nouvelle);
  p.extension.surcouche(ed, [{ table: 'arme', cle: { id: nouvelle.id }, ligne: nouvelle }]);
  assert.equal(p.panneau.querySelectorAll('tbody tr.arme').length, 2);
  assert.deepEqual(p.comptes(), ['2 armes', '2 armes']);
  p.extension.surcouche(ed, [{ table: 'arme', cle: { id: presente.id }, ligne: null }]);
  assert.equal(p.panneau.querySelectorAll('tbody tr.arme').length, 1);
  assert.deepEqual(p.comptes(), ['1 arme', '1 arme']);
  // la surcouche n'affiche aucune famille (lignes en attente au chargement)
  assert.deepEqual(p.affichees, []);
});

test('une arme créée (« + Ajouter une arme ») : à la fin du tableau de sa famille, qui s’affiche ; les comptes suivent', async () => {
  const p = await charger();
  const ed = fauxEditeur(nouvelle);
  p.extension.debut(ed);
  const bouton = p.racine.querySelectorAll('.ed-outils-armes button').find((b) => b.textContent === '+ Ajouter une arme');
  assert.ok(bouton, 'le bouton « + Ajouter une arme »');
  // « {{solidite}} », rendue à la construction dans la case des armes de la page (`data-label` : R487, le nom de la colonne sur une carte)
  p.panneau.querySelector('.arme__durabilite').dataset.label = 'Solidité rendue';
  cliquer(bouton);
  assert.equal(ed.dernierFormulaire?.titre, 'Nouvelle arme');
  // R517 : le champ « Arme de monstre », « Non » au départ
  const champ = ed.dernierFormulaire.champs.find((c) => c.nom === 'de_monstre');
  assert.deepEqual([champ?.libelle, champ?.valeur, champ?.choix.map((c) => c.libelle)], ['Arme de monstre', '0', ['Non', 'Oui']]);
  await ed.dernierFormulaire.valider({});
  const lignes = p.panneau.querySelectorAll('tbody tr.arme');
  assert.equal(lignes.at(-1).dataset.arme, nouvelle.id, 'à la fin du tableau de sa famille');
  assert.equal(lignes.at(-1).querySelector('.arme__durabilite').dataset.label, 'Solidité rendue', 'le nom de sa solidité, comme les autres');
  assert.deepEqual(p.affichees, [p.panneau.id], '« armes:afficher » pour sa famille');
  assert.deepEqual(p.comptes(), ['2 armes', '2 armes']);
  assert.equal(ed.annonces.at(-1), `Arme créée : ${nouvelle.nom}.`);
});

/** Crée une famille par le bouton « + Nouvelle famille » du menu, avec ces saisies ; rend le formulaire ouvert. */
async function creerUneFamille(p, ed, saisies) {
  p.extension.debut(ed);
  const bouton = p.document.querySelector('.armes-nouvelle-famille');
  assert.ok(bouton, 'le bouton « + Nouvelle famille »');
  cliquer(bouton);
  const formulaire = ed.dernierFormulaire;
  await formulaire.valider(saisies);
  return formulaire;
}

for (const [genre, modeles] of [['modèles réduits', MODELES_REDUITS], ['modèles de la page construite', MODELES_CONSTRUITS]]) {
  test(`R159 : un seul « + Nouvelle famille » en bas du menu (${genre}) — la catégorie demandée, l’entrée et le tableau vide insérés à la fin de leur catégorie et affichés`, modeles ? {} : { skip: 'site non construit (npm run build)' }, async () => {
    const p = await charger({ modeles });
    const creee = familleCreee();
    const ed = fauxEditeur(creee, { table: 'arme_famille', enEdition: true });
    const avant = p.ordre();
    p.extension.debut(ed);
    // « Un seul bouton en bas » : après la liste des entrées, hors d'elle, un seul sur la page
    const boutons = p.document.querySelectorAll('.armes-nouvelle-famille');
    assert.equal(boutons.length, 1, 'un seul bouton');
    const [bouton] = boutons;
    const dernier = p.liste.children.at(-1);
    assert.ok(dernier.classList.contains('armes-menu__nouvelle') && dernier.children.includes(bouton), 'dans un <li> en fin de la liste des familles du menu du site');
    assert.equal(p.liste.querySelectorAll('.armes-nouvelle-famille').length, 1);
    assert.equal(bouton.textContent, '+ Nouvelle famille');
    // un second début ne l'ajoute pas deux fois
    p.extension.debut(ed);
    assert.equal(p.document.querySelectorAll('.armes-nouvelle-famille').length, 1);
    cliquer(bouton);
    const formulaire = ed.dernierFormulaire;
    assert.equal(formulaire.titre, 'Nouvelle famille d’armes');
    // nom, dé, catégorie (mêlée ou distance : demandée à la création, R159), en-tête de coût (au choix parmi les trois de la base)
    assert.deepEqual(formulaire.champs.map((c) => c.nom), ['nom', 'de_brut', 'categorie', 'cout_libelle']);
    const categorie = formulaire.champs.find((c) => c.nom === 'categorie');
    assert.deepEqual(categorie.choix.map((c) => c.valeur), ['contact', 'distance']);
    assert.equal(categorie.requis, true);
    assert.deepEqual(formulaire.champs.find((c) => c.nom === 'cout_libelle').choix.map((c) => c.valeur), ['Coût', 'Coût en plus/moins', 'Coût en plus/moins (unité)']);
    const saisies = { nom: creee.nom, de_brut: 'd6', categorie: creee.categorie, cout_libelle: creee.cout_libelle };
    await formulaire.valider(saisies);
    const [methode, chemin, corps] = ed.appels.at(-1);
    assert.deepEqual([methode, chemin], ['POST', 'edition/']);
    assert.deepEqual(corps.operations, [{ op: 'creer', entite: 'arme_famille', valeurs: saisies }]);
    // l'entrée et le tableau, vides, à la fin des familles de sa catégorie
    assert.deepEqual(p.ordre(), avecALaFin(avant, creee.id, creee.categorie));
    assert.ok(p.liste.children.at(-1).classList.contains('armes-menu__nouvelle'), 'le bouton reste le dernier : la famille s’insère avant lui');
    const entree = p.document.getElementById(`armes-menu-famille-${creee.id}`);
    assert.equal(entree.getAttribute('href'), `#famille-${creee.id}`);
    assert.equal(entree.querySelector('.armes-menu__nom').textContent, creee.nom);
    assert.equal(entree.querySelector('.armes-menu__de').textContent, 'D6');
    assert.equal(entree.querySelector('[data-armes-menu-compte]').textContent, '0 arme');
    const tableau = p.document.getElementById(`famille-${creee.id}`);
    assert.equal(tableau.querySelector('.armes-famille__nom').textContent, creee.nom);
    assert.ok(tableau.querySelector('.armes-famille__nom').dataset.ed.includes(`"id":"${creee.id}"`), 'son nom : un champ de la famille créée');
    assert.equal(tableau.querySelectorAll('tbody tr').length, 0);
    assert.equal(tableau.dataset.unite, '1', 'coût à l’unité');
    assert.ok(tableau.textContent.includes(creee.cout_libelle), 'l’en-tête de coût');
    assert.ok(![...p.racine.querySelectorAll('.armes-vue [id]')].some((x) => x.id.includes('__')), 'aucun jeton dans le menu ni les tableaux');
    assert.ok(![...p.document.querySelectorAll('.menu-site [id]')].some((x) => x.id.includes('__')), 'aucun jeton dans le menu du site');
    // affichée, les champs montés, la liste des familles, le filtre redemandé
    assert.deepEqual(p.affichees, [`famille-${creee.id}`]);
    assert.deepEqual(ed.montes, [tableau]);
    assert.equal(ed.lignes.get(cleDeLigne('arme_famille', { id: creee.id })), creee);
    assert.deepEqual(ed.listes.famillesDArmes.at(-1), { valeur: creee.id, libelle: creee.nom, categorie: creee.categorie });
    assert.equal(p.evenements.at(-1), 'armes:rafraichir');
    assert.equal(ed.annonces.at(-1), `Famille créée : ${creee.nom}.`);
    // une arme se crée ensuite dans la famille
    p.extension.surcouche(ed, [{ table: 'arme', cle: { id: nouvelle.id }, ligne: { ...nouvelle, famille_id: creee.id } }]);
    assert.equal(tableau.querySelectorAll('tbody tr.arme').length, 1);
    assert.equal(entree.querySelector('[data-armes-menu-compte]').textContent, '1 arme');
  });
}

test('R159 : une famille de l’autre catégorie s’insère à la fin des siennes (mêlée puis distance), quelle que soit la famille affichée', async () => {
  for (const categorie of ['contact', 'distance']) {
    const p = await charger();
    const creee = familleCreee({ id: `essai-${categorie}`, nom: `Essai ${categorie}`, categorie });
    const ed = fauxEditeur(creee, { table: 'arme_famille' });
    const avant = p.ordre();
    await creerUneFamille(p, ed, { nom: creee.nom, de_brut: 'D6', categorie, cout_libelle: 'Coût' });
    assert.deepEqual(p.ordre(), avecALaFin(avant, creee.id, categorie), categorie);
    assert.deepEqual(p.affichees, [`famille-${creee.id}`]);
  }
});

test('R485 : une famille créée passe avant « Armes élémentaires », au menu comme dans les tableaux, quelle que soit sa catégorie', async () => {
  for (const categorie of ['contact', 'distance']) {
    const p = await charger();
    p.liste.insertAdjacentHTML('beforeend', '<li class="armes-menu__entree"><a class="menu-site__lien menu-site__lien--famille" id="armes-menu-armes-elementaires" href="#armes-elementaires"></a></li>');
    p.tableaux.insertAdjacentHTML('beforeend', '<section class="tableau armes-famille" id="armes-elementaires"></section>');
    const creee = familleCreee({ id: `essai-${categorie}`, nom: `Essai ${categorie}`, categorie });
    await creerUneFamille(p, fauxEditeur(creee, { table: 'arme_famille' }), { nom: creee.nom, de_brut: 'D6', categorie, cout_libelle: 'Coût' });
    const menu = p.liste.children.map((li) => li.querySelector('.menu-site__lien--famille')?.getAttribute('href')).filter(Boolean);
    assert.equal(menu.at(-1), '#armes-elementaires', categorie);
    assert.ok(menu.includes(`#famille-${creee.id}`), categorie);
    assert.deepEqual(p.tableaux.children.map((t) => `#${t.id}`), menu, 'les tableaux dans l’ordre du menu');
  }
});

test('R159 : un refus du service (400, 409) s’affiche tel quel dans le formulaire, rien n’est inséré', async () => {
  const p = await charger();
  const message = 'Le nom « Épées » est déjà celui de la famille « ÉPÉES » : les maîtrises qui la nomment deviendraient ambiguës.';
  const ed = fauxEditeur(familleCreee(), { table: 'arme_famille', refus: new Error(message) });
  await assert.rejects(creerUneFamille(p, ed, { nom: 'Épées', de_brut: 'D6', categorie: famille.categorie, cout_libelle: 'Coût' }), { message });
  assert.equal(p.ordre().length, 2, 'aucune entrée ajoutée');
  assert.equal(p.tableaux.children.length, 2);
  assert.equal(ed.listes.famillesDArmes.length, familles.length);
  assert.deepEqual(p.affichees, []);
});

test('R159 : la surcouche dessine une famille créée avant ses armes ; une famille modifiée suit (dé du menu, coût à l’unité, nom dans la liste)', async () => {
  const p = await charger();
  const creee = familleCreee({ cout_libelle: 'Coût' });
  const ed = fauxEditeur(creee);
  const arme = { ...nouvelle, famille_id: creee.id };
  const avant = p.ordre();
  // l'arme d'abord dans les lignes en attente : la famille est dessinée avant elle
  p.extension.surcouche(ed, [
    { table: 'arme', cle: { id: arme.id }, ligne: arme },
    { table: 'arme_famille', cle: { id: creee.id }, creee: true, ligne: creee },
    { table: 'arme_famille', cle: { id: famille.id }, creee: false, ligne: { ...famille, nom: 'Renommée' } },
  ]);
  const tableau = p.document.getElementById(`famille-${creee.id}`);
  assert.ok(tableau, 'la famille créée');
  assert.deepEqual(p.ordre(), avecALaFin(avant, creee.id, creee.categorie), 'à la fin de sa catégorie');
  assert.equal(tableau.querySelectorAll('tbody tr.arme').length, 1, 'son arme dedans');
  assert.equal(tableau.dataset.unite, undefined);
  assert.equal(p.tableaux.children.length, 3, 'une famille modifiée n’est pas redessinée');
  assert.deepEqual(p.affichees, [], 'la surcouche n’affiche aucune famille');
  // une famille enregistrée (appliquerLigne → ligne) : la pastille de son dé, son coût à l'unité, son nom dans la liste du formulaire « Nouvelle arme »
  p.extension.ligne(ed, 'arme_famille', { id: creee.id }, { ...creee, nom: 'Frondes renommées', cout_libelle: 'Coût en plus/moins (unité)', de_brut: '' });
  assert.equal(tableau.dataset.unite, '1');
  assert.equal(p.document.getElementById(`armes-menu-famille-${creee.id}`).querySelector('.armes-menu__de').hidden, true);
  assert.equal(ed.listes.famillesDArmes.find((f) => f.valeur === creee.id).libelle, 'Frondes renommées');
  assert.equal(p.evenements.at(-1), 'armes:rafraichir');
  // une seconde surcouche ne la redessine pas
  p.extension.surcouche(ed, [{ table: 'arme_famille', cle: { id: creee.id }, creee: true, ligne: creee }]);
  assert.equal(p.tableaux.children.length, 3);
  assert.equal(p.ordre().length, 3);
});

test('fin() retire « + Nouvelle famille » (son <li> du menu du site) et « + Ajouter une arme » ; les entrées des familles restent', async () => {
  const p = await charger();
  const avant = p.ordre();
  const ed = fauxEditeur(nouvelle);
  p.extension.debut(ed);
  assert.equal(p.document.querySelectorAll('.armes-nouvelle-famille').length, 1);
  assert.equal(p.document.querySelectorAll('.armes-menu__nouvelle').length, 1);
  p.extension.fin(ed);
  assert.equal(p.document.querySelectorAll('.armes-nouvelle-famille').length, 0);
  assert.equal(p.document.querySelectorAll('.armes-menu__nouvelle').length, 0, 'ni le <li> qui le portait');
  assert.deepEqual(p.ordre(), avant, 'les familles restent');
  assert.equal(p.racine.querySelectorAll('.ed-outils-armes').length, 0);
});

test('R401 : les armes élémentaires en lecture — ni bouton Supprimer ni champ ; une arme créée prend place à la fin du tableau, après celle de la dernière arme', async () => {
  const p = await charger({ elementaires: true });
  // les deux armes de la famille sont déjà sur la page : l'arme créée en est une troisième, la dernière par son `ordre` (serveur-edition-armes.test.mjs)
  const creee = { ...nouvelle, id: `${nouvelle.id}-essai`, nom: 'Arme d’essai', ordre: nouvelle.ordre + 1 };
  const ed = fauxEditeur(creee);
  p.extension.debut(ed);
  const elementaires = p.panneau.querySelectorAll('tbody tr.arme--elementaire');
  assert.equal(elementaires.length, 2);
  assert.ok(elementaires.every((tr) => !tr.querySelector('.ed-supprimer')), 'aucun bouton Supprimer');
  assert.ok(elementaires.every((tr) => !tr.querySelector('[data-ed]')), 'aucun champ');
  assert.ok(p.panneau.querySelector(`tr.arme[data-arme="${presente.id}"] .ed-supprimer`), 'une arme du catalogue garde son bouton');
  cliquer(p.racine.querySelectorAll('.ed-outils-armes button').find((b) => b.textContent === '+ Ajouter une arme'));
  await ed.dernierFormulaire.valider({});
  // toutes les lignes, chaque arme suivie de celle de ses effets : l'arme créée ne sépare aucune arme de base de son arme élémentaire
  assert.deepEqual(p.panneau.querySelectorAll('tbody tr').map((tr) => tr.dataset.arme ?? `effets de ${tr.dataset.armeSuite}`),
    [presente, deuxElementaires[0], nouvelle, deuxElementaires[1], creee].flatMap(({ id }) => [id, `effets de ${id}`]), 'à la fin du tableau de sa famille');
  assert.deepEqual(p.comptes(), ['3 armes', '3 armes'], 'les armes du catalogue seules : une arme élémentaire se lit sous son arme de base (R401)');
  p.extension.fin(ed);
});

test('R517 : la ligne d’une arme de monstre porte sa mention (et « Oui » en mode modification), sans « null » pour un coût ou un effet absent', () => {
  const [arme] = chargerArmes(db).familles.flatMap((f) => f.armes);
  const sienne = htmlDeLigneDArme({ ...arme, de_monstre: 1, cout_brut: null, effet: null, description: null, provenance: null }, contexte);
  assert.match(sienne, /<span class="arme-monstre">Arme de monstre<\/span>/);
  assert.match(sienne, /arme__monstre-choix[^>]*>Oui</);
  assert.doesNotMatch(sienne, /null|NaN|undefined/);
  const autre = htmlDeLigneDArme({ ...arme, de_monstre: 0 }, contexte);
  assert.ok(!autre.includes('class="arme-monstre"'));
  assert.match(autre, /arme__monstre-choix[^>]*>Non</);
});
