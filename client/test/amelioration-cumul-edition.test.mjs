// R460 en mode modification : la colonne « Coût cumulé » des tableaux d'amélioration (armes, armures, boucliers). Le script de la page l'additionne des cases
// de coût telles qu'affichées ; en mode modification ces cases sont des saisies, sans leurs valeurs en attributs : la colonne garde alors ses cumuls (elle
// affichait 0 partout), puis suit un coût enregistré.
// Le vrai éditeur (src/scripts/edition/editeur.mjs), les vrais scripts des pages et les vrais rendus des cases, dans un faux navigateur (test/aide-faux-dom.mjs)
// et face à un faux service. L'addition et son écriture (R397) : test/amelioration-cumul.test.mjs.
//   node --test test/amelioration-cumul-edition.test.mjs
// Les montants sont des valeurs d'essai : ceux du jeu viennent de la base.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setImmediate as laisserFaire } from 'node:timers/promises';
import { htmlDuCoutElementaire, RENDUS_DES_ARMES } from '../src/lib/armes-rendu.mjs';
import { htmlDeLigneDAmelioration, htmlDeLigneDAmeliorationDeBouclier } from '../src/lib/armures-rendu.mjs';
import { attributEd, cleDeLigne } from '../src/lib/edition-modele.mjs';
import { cliquer, el, Element, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });
const { demarrer } = await import('../src/scripts/edition/editeur.mjs');

const TABLE = 'amelioration_equipement';
let numero = 0;

/** La ligne d'une amélioration d'arme, comme components/armes/ArmesPage.astro : le coût et l'effet modifiables, le coût élémentaire et les cumuls en lecture. */
function ligneDArme(a) {
  const champ = (colonne, rendu) => {
    const td = el('td', { 'data-ed': attributEd(TABLE, { id: a.id }, colonne), 'data-ed-rendu': rendu });
    td.innerHTML = RENDUS_DES_ARMES[rendu](a[colonne], a);
    return td;
  };
  const elementaire = el('td', {});
  elementaire.innerHTML = htmlDuCoutElementaire(a);
  return el('tr', { class: 'amelioration', 'data-niveau': a.niveau }, champ('cout_brut', 'amelioration-cout'), elementaire,
    el('td', {}, el('span', { class: 'amelioration__cumul-ro' }), el('span', { class: 'amelioration__cumul-el' })), champ('effet_brut', 'amelioration-effet'));
}

/** La page Armes, réduite au tableau des améliorations et à une arme élémentaire à choisir. */
const pageDesArmes = (lignes) => el('div', { 'data-armes': '' }, el('div', { class: 'armes-vue' }), el('section', { class: 'arme-fiche' }),
  el('table', {}, el('tbody', {}, el('tr', { class: 'arme arme--elementaire', id: 'arme-essai', 'data-gemme': 'Grenat' }, el('th', {}, el('button', { class: 'arme__choisir' }, 'Arc de grenat'))))),
  el('table', {}, el('tbody', {}, ...lignes.map(ligneDArme))));

/** Un tableau d'amélioration d'armure ou de bouclier : ses lignes, par le rendu de la page (lib/armures-rendu.mjs). */
function tableauDeProtection(lignes, rendu) {
  const corps = el('tbody', {});
  corps.innerHTML = lignes.map((a) => rendu(a)).join('');
  return el('div', { 'data-armures': '' }, el('table', {}, corps));
}

const TABLEAUX = {
  armes: {
    script: 'armes', evenement: 'armes:rafraichir', cumuls: '.amelioration__cumul-ro',
    lignes: [
      { cout_brut: '20 RO', effet_brut: '+2 dégâts', cout_elementaire_brut: '1 gemme commune', cout_gemmes: 1, cout_gemmes_qualite: 'commune' },
      { cout_brut: '1 Matériel + 50 RO', effet_brut: '+4 dégâts', cout_elementaire_brut: '2 gemmes communes', cout_gemmes: 2, cout_gemmes_qualite: 'commune' },
      { cout_brut: '100 RO', effet_brut: '+6 dégâts', cout_elementaire_brut: '1 pièce élémentaire', cout_pieces_elementaires: 1 },
    ],
    page: pageDesArmes,
    lus: ['20 RO', '70 RO + 1 matériau', '170 RO + 1 matériau'],
    saisies: { cout_brut: '2 Matériels + 60 RO' },
    suivis: ['20 RO', '80 RO + 2 matériaux', '180 RO + 2 matériaux'],
  },
  armures: {
    script: 'armures', evenement: 'armures:rafraichir', cumuls: '[data-cout-cumule]',
    lignes: [
      { cible: 'armure', cout_brut: '100', effet_brut: '+1 AP/AM' }, { cible: 'armure', cout_brut: '100 + 1 Matériau', effet_brut: '+2 AP/AM' },
      { cible: 'armure', cout_brut: '300', effet_brut: '+3 AP/AM' },
    ],
    page: (lignes) => tableauDeProtection(lignes, htmlDeLigneDAmelioration),
    lus: ['100 RO', '200 RO + 1 matériau', '500 RO + 1 matériau'],
    saisies: { cout_brut: '150 + 2 Matériaux' },
    suivis: ['100 RO', '250 RO + 2 matériaux', '550 RO + 2 matériaux'],
  },
  // quatre cases : le coût en RO et le coût en matériaux sont deux saisies
  boucliers: {
    script: 'armures', evenement: 'armures:rafraichir', cumuls: '[data-cout-cumule]',
    lignes: [
      { cible: 'bouclier', cout_ro: 100, cout_materiaux: 1, bonus_ap: 1, bonus_cran: null }, { cible: 'bouclier', cout_ro: 200, cout_materiaux: null, bonus_ap: 2, bonus_cran: 1 },
      { cible: 'bouclier', cout_ro: 300, cout_materiaux: null, bonus_ap: 3, bonus_cran: null },
    ],
    page: (lignes) => tableauDeProtection(lignes, htmlDeLigneDAmeliorationDeBouclier),
    lus: ['100 RO + 1 matériau', '300 RO + 1 matériau', '600 RO + 1 matériau'],
    saisies: { cout_ro: '250', cout_materiaux: '1' },
    suivis: ['100 RO + 1 matériau', '350 RO + 2 matériaux', '650 RO + 2 matériaux'],
  },
};

/** Le service, réduit à ce que l'éditeur demande : les lignes de la base, lues à l'entrée en mode modification et réécrites par un enregistrement. */
function fauxService(lignes) {
  const base = new Map(lignes.map((l) => [cleDeLigne(TABLE, { id: l.id }), l]));
  const lire = ({ table, cle }) => ({ table, cle, ligne: base.get(cleDeLigne(table, cle)) });
  const reponses = {
    '/api/edition/listes/': () => ({ motsCles: [] }),
    '/api/edition/en-attente/': () => ({ lignes: [] }),
    '/api/edition/lignes/': (corps) => ({ lignes: corps.lignes.map(lire) }),
    '/api/edition/': ({ operations }) => {
      for (const { table, cle, valeurs } of operations) base.set(cleDeLigne(table, cle), { ...lire({ table, cle }).ligne, ...valeurs });
      return { lignes: operations.map(lire), modifications: operations.length };
    },
  };
  return async (adresse, { body }) => ({ ok: true, status: 200, json: async () => reponses[adresse](body && JSON.parse(body)) });
}

/** La page d'un tableau et son script, puis l'éditeur ; rend les cumuls affichés et les gestes du mode modification. */
async function ouvrir({ script, evenement, cumuls, lignes: valeurs, page }) {
  const lignes = valeurs.map((l, i) => ({ id: `essai-${i + 1}`, niveau: i + 1, ...l }));
  const racine = page(lignes);
  const edition = el('div', { 'data-edition': '', 'data-api': '/api/', 'data-page': 'essai', 'data-base': '/' });
  const document = fauxDocument(racine, edition);
  Object.assign(globalThis, {
    document, Element, window: new EventTarget(), location: new URL('http://site/essai/'), history: { state: null, replaceState() {} }, fetch: fauxService(lignes),
    Option: class extends Element {
      constructor(texte, valeur) { super('option', { value: valeur }, [texte]); }
    },
  });
  await import(`../src/scripts/${script}.mjs?cumul=${(numero += 1)}`);
  document.dispatchEvent(new CustomEvent(evenement));
  demarrer(edition);
  await laisserFaire();
  const cliquerSur = async (bouton) => {
    cliquer(document.querySelector(bouton));
    await laisserFaire();
  };
  return {
    cumuls: (cases = cumuls) => racine.querySelectorAll(cases).map((c) => c.textContent.replace(/\s/g, ' ')),
    saisie: (niveau, colonne) => racine.querySelectorAll('[data-ed]').find((c) => c.dataset.ed === attributEd(TABLE, { id: `essai-${niveau}` }, colonne)).querySelector('.ed-saisie'),
    choisir: (bouton) => cliquer(racine.querySelector(bouton), racine),
    enModification: () => document.body.classList.contains('ed-mode'),
    crayon: () => cliquerSur('.ed-crayon'),
    enregistrer: () => cliquerSur('.ed-confirmer'),
  };
}

for (const [nom, tableau] of Object.entries(TABLEAUX)) {
  test(`${nom} : en mode modification, « Coût cumulé » garde ses valeurs ; un coût enregistré, elle le suit`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] }); // l'éditeur retire ses annonces au bout de 6 s : le test n'attend pas
    const p = await ouvrir(tableau);
    assert.deepEqual(p.cumuls(), tableau.lus, 'en lecture');

    await p.crayon();
    assert.equal(p.enModification(), true);
    for (const colonne of Object.keys(tableau.saisies)) assert.ok(p.saisie(2, colonne), `${colonne} est une saisie`);
    assert.deepEqual(p.cumuls(), tableau.lus, 'en mode modification');

    for (const [colonne, valeur] of Object.entries(tableau.saisies)) p.saisie(2, colonne).value = valeur;
    await p.enregistrer();
    assert.equal(p.enModification(), false, 'enregistré, la page repasse en lecture');
    assert.deepEqual(p.cumuls(), tableau.suivis, 'après l’enregistrement, du niveau modifié au dernier');

    await p.crayon();
    assert.deepEqual(p.cumuls(), tableau.suivis, 'de nouveau en mode modification');
    await p.crayon();
    assert.equal(p.enModification(), false);
    assert.deepEqual(p.cumuls(), tableau.suivis, 'ressorti sans rien changer');
  });
}

test('armes : le cumul en gemmes, dont les coûts ne se modifient pas, reste écrit en mode modification', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = await ouvrir(TABLEAUX.armes);
  const gemmes = () => p.cumuls('.amelioration__cumul-el');
  const sansNom = ['1 gemme commune', '3 gemmes communes', '3 gemmes communes + 1 pièce élémentaire'];
  assert.deepEqual(gemmes(), sansNom, 'aucune arme choisie');
  p.choisir('.arme__choisir');
  assert.deepEqual(gemmes(), ['1 commune de Grenat', '3 communes de Grenat', '3 communes de Grenat + 1 pièce élémentaire'], 'l’arme élémentaire choisie nomme ses gemmes');
  await p.crayon();
  assert.deepEqual(gemmes(), sansNom, 'le mode modification ferme la fiche de l’arme : ses gemmes ne sont plus nommées');
  assert.deepEqual(p.cumuls(), TABLEAUX.armes.lus, 'le cumul en RO garde ses valeurs');
});
