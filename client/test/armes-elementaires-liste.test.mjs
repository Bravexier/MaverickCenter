// Le tableau « Armes élémentaires » de la page Armes (décision R485 : « un onglet de plus qui permet de lister toutes les armes élémentaires, triés par
// magie […] au sommet, les filtres, magies par magies cliquables ») : le tri et le rendu (lib/armes-rendu.mjs) et le script de la page
// (src/scripts/armes.mjs) sur les lignes réellement rendues, dans un faux navigateur. Armes élémentaires d'essai (aide-armes-elementaires.mjs) ; noms,
// ordre et nombres lus dans la base. Le site construit : test/armes-html.test.mjs ; le mode modification : test/armes-edition.test.mjs.
//   node --test test/armes-elementaires-liste.test.mjs
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { chargerArmes, contexteDesArmes } from '../src/lib/armes-db.mjs';
import {
  ancreDArmeElementaire, ancreDeLaListeElementaire, ancresDesFamilles, armesElementairesParMagie, COLONNES_DE_LA_LISTE_ELEMENTAIRE, htmlDeLigneDArme,
  htmlDeLigneDArmeElementaire, htmlDesBoutonsDeMagie, htmlDesBoutonsElementaires, ID_DE_LA_LISTE_ELEMENTAIRE, menusDesArmes,
} from '../src/lib/armes-rendu.mjs';
import { htmlDUneAncre } from '../src/lib/menu-ancre-rendu.mjs';
import { classeDeMagie } from '../src/lib/palette-css.mjs';
import { cleDeMagieConnue } from '../src/lib/sort-format.mjs';
import { poserDesArmesElementaires } from './aide-armes-elementaires.mjs';
import { copieDEssai } from './aide-contenu-fourni.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { cliquer, el, Element, fauxDocument } from './aide-faux-dom.mjs';

const db = new DatabaseSync(copieDEssai(dossierTemporaire('armes-elementaires-liste'), (copie) => { poserDesArmesElementaires(copie); }), { readOnly: true });
after(() => db.close());
const armes = chargerArmes(db);
const contexte = contexteDesArmes(db);
const solidite = armes.solidite_elementaire;
const familles = menusDesArmes(armes.familles).flatMap((m) => m.familles);
const liste = armesElementairesParMagie(armes.familles);
const cle = (ae) => cleDeMagieConnue(ae.magie);
const magies = [...new Set(liste.map(cle))];
const ligneDeLaListe = (ae) => htmlDeLigneDArmeElementaire(ae, { solidite, liste: true }, contexte);

test('R485 : toutes les armes élémentaires, dans l’ordre du menu des magies, puis celui des familles du menu', () => {
  const rang = new Map(db.prepare('SELECT id, ordre FROM magie').all().map((m) => [m.id, m.ordre]));
  const rangDeFamille = (ae) => familles.findIndex((f) => f.armes_elementaires.some((x) => x.id === ae.id));
  assert.ok(liste.length > 0);
  assert.equal(liste.length, familles.reduce((n, f) => n + f.armes_elementaires.length, 0), 'chacune une fois');
  for (const [i, ae] of liste.entries()) {
    const avant = liste[i - 1];
    if (!avant) continue;
    assert.ok(rang.get(avant.magie_id) <= rang.get(ae.magie_id), `${ae.id} : par magie`);
    if (avant.magie_id === ae.magie_id) assert.ok(rangDeFamille(avant) <= rangDeFamille(ae), `${ae.id} : l’ordre des familles du menu`);
  }
});

test('R485 : la ligne de ce tableau : son préfixe, dépliée, dans la couleur de sa magie, Arme de base avant Compétence, en lecture', () => {
  for (const ae of liste) {
    const html = ligneDeLaListe(ae);
    assert.ok(html.startsWith(`<tr class="arme arme--elementaire ${classeDeMagie(ae.magie)} est-depliee" id="${ancreDeLaListeElementaire(ae.id)}" `), ae.id);
    assert.notEqual(ancreDeLaListeElementaire(ae.id), ancreDArmeElementaire(ae.id));
    assert.ok(!ancreDeLaListeElementaire(ae.id).startsWith('arme-elementaire-'), 'le préfixe des familles leur reste');
    assert.ok(html.includes(` data-cle-magie="${cle(ae)}"`), ae.id);
    assert.ok(html.indexOf('class="arme__type"') < html.indexOf('class="arme__competence"'), 'Arme de base, puis Compétence');
    assert.doesNotMatch(html, /data-ed|ed-seul|arme__origine|style=/);
    assert.ok(html.includes(`colspan="${COLONNES_DE_LA_LISTE_ELEMENTAIRE - 1}"`), 'les effets, sous la ligne');
    assert.equal((html.match(/<td class="arme__(type|competence|degats|types|portee|durabilite)"/g) ?? []).length, COLONNES_DE_LA_LISTE_ELEMENTAIRE - 1);
  }
});

test('R485, R487 : dans un cadre étroit, une valeur que rien d’autre ne nomme porte le nom de sa colonne, et les dés d’un pugilat passent à la ligne après un « / »', () => {
  assert.ok(liste.some((ae) => !ae.de && ae.de_regle), 'un pugilat parmi les armes d’essai');
  for (const ae of liste) {
    const dansSaFamille = htmlDeLigneDArmeElementaire(ae, { solidite }, contexte);
    for (const [html, nommees] of [[ligneDeLaListe(ae), ['type', 'portee', 'durabilite']], [dansSaFamille, ['portee', 'durabilite', 'origine']]]) {
      assert.deepEqual([...html.matchAll(/<td class="arme__(\w+)" data-label="[^"]+"/g)].map((m) => m[1]), nommees, ae.id);
      assert.doesNotMatch(html.match(/<span class="arme-degats"[^>]*>(.*?)<\/span>/)[1], /\/(?!<wbr>)/, ae.id);
    }
  }
});

test('R485 : un bouton par magie qui a des armes, dans leur ordre, son écu puis son nom dans sa couleur, à bascule', () => {
  const boutons = [...htmlDesBoutonsDeMagie(liste).matchAll(/<button type="button" class="([^"]+)" data-armes-magie="([^"]+)" aria-pressed="false">([\s\S]*?)<\/button>/g)];
  assert.deepEqual(boutons.map((b) => b[2]), magies);
  for (const [, classes, c, contenu] of boutons) {
    const ae = liste.find((x) => cle(x) === c);
    assert.ok(classes.split(' ').includes(classeDeMagie(ae.magie)), c);
    assert.match(contenu, new RegExp(`^<span class="[^"]+" aria-hidden="true"></span>${ae.magie.replace('/', '\\/')}$`), c);
  }
  const uneSeule = liste.filter((ae) => cle(ae) === magies[1]);
  assert.equal(htmlDesBoutonsDeMagie(uneSeule).match(/data-armes-magie=/g).length, 1, 'jamais une magie sans arme');
});

test('R485 : « Armes élémentaires » est la dernière entrée du menu, son compte, sans dé ; absente sans arme élémentaire', () => {
  const ancres = ancresDesFamilles(armes.familles);
  assert.equal(ancres.length, familles.length + 1);
  const derniere = ancres.at(-1);
  assert.equal(derniere.ancre, `#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  assert.equal(derniere.famille.id, `armes-menu-${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  assert.equal(derniere.famille.compte, `${liste.length} armes`);
  assert.match(htmlDUneAncre(derniere), /<span class="armes-menu__de" title="" hidden><\/span>/);
  assert.equal(ancresDesFamilles(armes.familles.map((f) => ({ ...f, armes_elementaires: [] }))).length, familles.length);
});

let numero = 0;
// le script, sur une page réduite (le faux navigateur est lent sur la page entière) : la première magie et la première autre qui a une compétence de plus (les deux
// filtres se combinent), leurs armes élémentaires, leurs armes de base et les familles de celles-ci, après la première de la page
const competencesDe = (m) => liste.filter((ae) => cle(ae) === m).flatMap((ae) => ae.competences);
const retenues = [magies[0], magies.find((m) => competencesDe(m).some((c) => !competencesDe(magies[0]).includes(c)))];
const essai = familles.map((f) => ({ ...f, armes_elementaires: f.armes_elementaires.filter((ae) => retenues.includes(cle(ae))) }))
  .filter((f, i) => i === 0 || f.armes_elementaires.length > 0);
const echantillon = armesElementairesParMagie(essai);
const offertesParLeFiltre = [...new Set(echantillon.map(cle))];
const basesDe = (f) => f.armes.filter((a) => f.armes_elementaires.some((ae) => ae.arme_id === a.id));

/** La page réduite : le menu, chaque famille et ses lignes rendues, le tableau « Armes élémentaires », les filtres, la fiche. */
async function charger(recherche = '', { edition = false } = {}) {
  const competences = [...new Set(echantillon.flatMap((ae) => ae.competences))];
  const filtre = Object.fromEntries(competences.map((id) => [id, el('button', { 'data-competence': id, 'aria-pressed': 'false' })]));
  const depart = el('button', { 'data-armes-filtre-depart': '', 'aria-pressed': 'false' });
  const tableau = (id, actif, html, ...avant) => {
    const tbody = el('tbody', {});
    tbody.insertAdjacentHTML('beforeend', html);
    return el('section', { class: `tableau armes-famille${actif ? ' is-active' : ''}`, id },
      el('h3', {}, el('span', { class: 'armes-famille__compte' }, '')), ...avant, el('table', {}, tbody));
  };
  const groupe = el('div', { class: 'armes-filtre armes-magies', 'data-armes-magies': '' });
  groupe.innerHTML = `${htmlDesBoutonsDeMagie(echantillon)}<button type="button" data-armes-magies-tout hidden>Toutes</button>`;
  const vide = el('p', { 'data-armes-magies-vide': '', hidden: '' });
  const panneaux = [
    ...essai.map((f, i) => tableau(`famille-${f.id}`, i === 0, basesDe(f).map((a) => {
      const siennes = f.armes_elementaires.filter((ae) => ae.arme_id === a.id);
      return htmlDeLigneDArme(a, { ...contexte, elementaires: siennes }) + siennes.map((ae) => htmlDeLigneDArmeElementaire(ae, { solidite }, contexte)).join('');
    }).join(''))),
    tableau(ID_DE_LA_LISTE_ELEMENTAIRE, false, echantillon.map(ligneDeLaListe).join(''), groupe, vide),
  ];
  const sousListe = el('ul', { class: 'menu-site__sous-liste' });
  sousListe.innerHTML = ancresDesFamilles(essai).map(htmlDUneAncre).join('');
  const menu = el('nav', { class: 'menu-site', 'data-menu-site': '' }, el('div', { class: 'menu-site__sous' }, sousListe));
  const racine = el('div', { class: 'armes', 'data-armes': '' },
    el('div', { 'data-armes-filtre': '' }, ...Object.values(filtre), depart), el('span', { 'data-armes-compte': '' }),
    el('div', { class: 'armes-vue' }, el('div', { class: 'armes-tableaux' }, ...panneaux),
      el('aside', { class: 'armes-cote' }, el('section', { class: 'arme-fiche' }, el('p', {}, 'Choisissez une arme')))),
    el('div', { 'data-armes-bulles': '' }));
  racine.querySelector('.armes-cote').scrollTo = () => {};
  let url = new URL(`/ressources/armes/${recherche}`, 'http://site/');
  const document = fauxDocument(menu, el('section', { class: 'equipement-panneau', id: 'armes' }, racine));
  if (edition) document.body.classList.add('ed-mode');
  for (const l of racine.querySelectorAll('tr')) l.scrollIntoView = () => {};
  Object.assign(globalThis, {
    document,
    window: new EventTarget(),
    Element,
    location: { get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; } },
    history: { state: null, replaceState: (_, __, a) => (url = new URL(a, url)) },
  });
  await import(`../src/scripts/armes.mjs?liste=${(numero += 1)}`);
  const tableauDeLaListe = panneaux.at(-1);
  const q = (s) => racine.querySelector(s);
  const entree = () => document.getElementById(`armes-menu-${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  return {
    document, racine, filtre, depart, q,
    clic: (x) => cliquer(x, racine),
    ouvrirLeMenu: () => cliquer(entree(), menu),
    magie: (c) => q(`[data-armes-magie="${c}"]`),
    toutes: () => q('[data-armes-magies-tout]'),
    message: () => !vide.hidden,
    adresse: () => `${url.search}${url.hash}`,
    affiche: () => panneaux.filter((p) => p.classList.contains('is-active')).map((p) => p.id),
    visibles: () => tableauDeLaListe.querySelectorAll('tbody tr.arme').filter((l) => !l.classList.contains('est-filtree')).map((l) => l.id),
    compte: () => [tableauDeLaListe.querySelector('.armes-famille__compte').textContent, entree().querySelector('[data-armes-menu-compte]').textContent],
    compteDeLaPage: () => q('[data-armes-compte]').textContent,
    cache: () => [entree().closest('li').hidden, tableauDeLaListe.classList.contains('est-filtree')],
  };
}

const n = echantillon.length;
const ancres = (aes) => aes.map((ae) => ancreDeLaListeElementaire(ae.id));
const deLaMagie = (...c) => echantillon.filter((ae) => c.includes(cle(ae)));
const nbDeBase = essai.reduce((total, f) => total + basesDe(f).length, 0);

test('R485 : le menu et l’adresse ouvrent le tableau ; la page compte toujours les seules armes de base', async () => {
  const p = await charger();
  assert.deepEqual(p.compte(), [`${n} armes`, `${n} armes`]);
  assert.equal(p.compteDeLaPage(), `${nbDeBase} armes`);
  p.ouvrirLeMenu();
  assert.deepEqual(p.affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
  assert.equal(p.adresse(), `#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  assert.deepEqual((await charger(`#${ID_DE_LA_LISTE_ELEMENTAIRE}`)).affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
});

test('R485 : une magie, plusieurs, « Toutes » ; le compte, l’adresse ; la famille affichée ne change jamais', async () => {
  const p = await charger(`#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  const [a, b] = offertesParLeFiltre;
  p.clic(p.magie(a));
  assert.deepEqual(p.visibles(), ancres(deLaMagie(a)));
  assert.deepEqual(p.compte(), Array(2).fill(`${deLaMagie(a).length} armes sur ${n}`));
  assert.equal(p.magie(a).getAttribute('aria-pressed'), 'true');
  assert.equal(p.toutes().hidden, false);
  p.clic(p.magie(b));
  assert.deepEqual(p.visibles(), ancres(deLaMagie(a, b)));
  assert.equal(p.adresse(), `?magie=${a},${b}#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  assert.deepEqual(p.cache(), [false, false]);
  assert.equal(p.compteDeLaPage(), `${nbDeBase} armes`);
  p.clic(p.toutes());
  assert.deepEqual(p.visibles(), ancres(echantillon));
  assert.equal(p.toutes().hidden, true);
  assert.equal(p.adresse(), `#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  const q = await charger(`?magie=${b}`);
  assert.deepEqual(q.visibles(), ancres(deLaMagie(b)));
  assert.deepEqual(q.affiche(), [`famille-${familles[0].id}`], 'le filtre par magie ne fait passer nulle part');
});

test('R485 : avec Compétence, les deux se combinent ; plus rien ensemble, un message ; « Arme de départ » cache le tableau et son entrée', async () => {
  // une compétence et une magie dont aucune arme ne l'a
  const [competence, magie] = Object.keys((await charger()).filtre).flatMap((c) => offertesParLeFiltre.map((m) => [c, m]))
    .find(([c, m]) => deLaMagie(m).every((ae) => !ae.competences.includes(c)));
  const p = await charger(`#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  const offertes = echantillon.filter((ae) => ae.competences.includes(competence));
  p.clic(p.filtre[competence]);
  assert.deepEqual(p.visibles(), ancres(offertes));
  assert.equal(p.message(), false);
  p.clic(p.magie(magie));
  assert.deepEqual(p.visibles(), []);
  assert.equal(p.message(), true);
  assert.deepEqual(p.compte(), Array(2).fill(`0 arme sur ${n}`));
  assert.deepEqual(p.cache(), [false, false], 'le filtre par magie ne cache rien');
  assert.deepEqual(p.affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
  p.clic(p.toutes());
  assert.equal(p.message(), false);
  p.clic(p.depart);
  assert.deepEqual(p.cache(), [true, true], 'aucune arme élémentaire de départ (R401)');
  assert.notDeepEqual(p.affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
  assert.match(p.adresse(), /#famille-/, 'l’adresse suit');
});

test('R485 : la fiche s’ouvre depuis ce tableau, l’adresse la rouvre, le filtre qui l’écarte la ferme ; les anciennes adresses restent ; rien en mode modification', async () => {
  const ae = echantillon[0];
  const id = ancreDeLaListeElementaire(ae.id);
  const p = await charger(`#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  p.clic(p.q(`#${id} .arme__choisir`));
  assert.ok(p.q('.arme-fiche').textContent.includes(ae.nom));
  assert.ok(p.q(`#${id}`).classList.contains('est-choisie'));
  assert.equal(p.adresse(), `?arme=${id}#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  p.clic(p.magie(offertesParLeFiltre.find((m) => m !== cle(ae))));
  assert.ok(!p.q('.arme-fiche').textContent.includes(ae.nom), 'écartée : fermée');
  const q = await charger(`?arme=${id}#${ID_DE_LA_LISTE_ELEMENTAIRE}`);
  assert.ok(q.q('.arme-fiche').textContent.includes(ae.nom));
  assert.deepEqual(q.affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
  const ancienne = ancreDArmeElementaire(ae.id);
  const r = await charger(`?arme=${ancienne}`);
  assert.ok(r.q(`#${ancienne}`).classList.contains('est-depliee') && r.q(`#${ancienne}`).classList.contains('est-choisie'));
  assert.notDeepEqual(r.affiche(), [ID_DE_LA_LISTE_ELEMENTAIRE]);
  assert.ok(htmlDesBoutonsElementaires([ae]).includes(`aria-controls="${ancienne}"`), 'le bouton à l’écu vise toujours la ligne de la famille');
  const s = await charger(`?magie=${offertesParLeFiltre[0]}`, { edition: true });
  assert.deepEqual(s.visibles(), ancres(echantillon));
});
