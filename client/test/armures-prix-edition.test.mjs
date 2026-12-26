// R93 et R207 (1) en mode modification : les prix calculés de la liste des armures et de celle des boucliers. Le script de la page les refait d'après la
// fabrication de l'armure complète et le prix de chaque forme, tels qu'affichés ; en mode modification ces cases sont des saisies : les listes gardent alors
// leurs prix (elles affichaient « — » partout), puis suivent la valeur enregistrée.
// Le vrai éditeur, le vrai script et les vrais rendus des lignes : test/aide-mode-modification.mjs. Les formules : test/armure-forge.test.mjs, test/armures-e6.test.mjs.
//   node --test test/armures-prix-edition.test.mjs
// Les montants sont des valeurs d'essai : ceux du jeu viennent de la base.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlDeLigneDArmure, htmlDeLigneDeBouclier, htmlDeLigneDeForme, htmlDeLigneDeMateriau, RENDUS_DES_ARMURES } from '../src/lib/armures-rendu.mjs';
import { attributEd } from '../src/lib/edition-modele.mjs';
import { el } from './aide-faux-dom.mjs';
import { ouvrirLaPage } from './aide-mode-modification.mjs';

/** Un tableau de la page : ses lignes, par leur rendu. */
function tableau(attributs, lignes) {
  const corps = el('tbody', {});
  corps.innerHTML = lignes.join('');
  return el('table', attributs, corps);
}

/** Un tableau où choisir un matériau (`role` : « m1 », « m2 », « matiere ») : ses prix, en lecture même en mode modification. */
const materiaux = (role, prix) => tableau({ 'data-choix': role }, Object.entries(prix)
  .map(([cle, p]) => htmlDeLigneDeMateriau({ cle, nom: cle, type: 'Léger', prix: p, ligne: { ressource_id: cle } }, role)));

const FABRICATION = { id: 'complete', nom: 'Armure Complète', cout_brut: '1 000 RF / 10 RO' };
const ARMURES = [['cuir', 'cuir'], ['cuir', 'fer']].map(([m1, m2]) => ({ id: `armure-${m1}-${m2}`, sorte: 'combinaison', nom: `Armure ${m1}/${m2}`, m1, m2, solidite: 1 }));
const FORMES = [
  { id: 'bocle', nom: 'Bocle', classe: 1, categorie_brut: 'Classe 1', prix_brut: '2,5' },
  { id: 'targe', nom: 'Targe', classe: 2, categorie_brut: 'Classe 2', prix_brut: '5' },
];
const BOUCLIERS = FORMES.map((f) => ({ id: `essai#bouclier:${f.id}:bois`, nom: `${f.nom} en bois`, classe_id: f.id, matiere: 'bois' }));

function pageDesArmures() {
  const fabrication = el('span', { 'data-armures-fabrication': '', 'data-ed': attributEd('armure_emplacement', { id: FABRICATION.id }, 'cout_brut'), 'data-ed-rendu': 'piece-cout' });
  fabrication.innerHTML = RENDUS_DES_ARMURES['piece-cout'](FABRICATION.cout_brut, FABRICATION);
  const prix = { cuir: '2 RO', fer: '10 RO' };
  return el('div', { 'data-armures': '', 'data-unites-par-materiau': '6' }, el('p', {}, fabrication), materiaux('m1', prix), materiaux('m2', prix),
    tableau({}, ARMURES.map((a) => htmlDeLigneDArmure(a))));
}

const pageDesBoucliers = () => el('div', { 'data-armures': '' }, tableau({}, FORMES.map(htmlDeLigneDeForme)), materiaux('matiere', { bois: '4 RO' }),
  tableau({}, BOUCLIERS.map((b) => htmlDeLigneDeBouclier(b, null))));

const LISTES = {
  // la fabrication + 6 unités de chaque matériau
  armures: {
    racine: pageDesArmures, prix: '.armure__prix',
    lignes: [{ table: 'armure_emplacement', ligne: FABRICATION }, ...ARMURES.map((ligne) => ({ table: 'armure', ligne }))],
    lus: ['34 RO', '82 RO'],
    champ: ['armure_emplacement', 'complete', 'cout_brut'],
    // un coût « / Classe » ne donne pas de montant (le service l'accepte) : le prix manque alors pour de bon
    enregistres: [['1 500 RF / 15 RO', ['39 RO', '87 RO']], ['250 RF / Classe', ['—', '—']], ['1 000 RF / 10 RO', ['34 RO', '82 RO']]],
  },
  // la classe de la forme × le prix de la matière + le prix de la forme : seuls les boucliers de cette forme changent
  boucliers: {
    racine: pageDesBoucliers, prix: '.bouclier__prix',
    lignes: [...FORMES.map((ligne) => ({ table: 'bouclier_classe', ligne })), ...BOUCLIERS.map((ligne) => ({ table: 'bouclier', ligne }))],
    lus: ['6 RO 50 RF', '13 RO'],
    champ: ['bouclier_classe', 'bocle', 'prix_brut'],
    enregistres: [['3,5', ['7 RO 50 RF', '13 RO']]],
  },
};

for (const [nom, { racine, lignes, prix, lus, champ, enregistres }] of Object.entries(LISTES)) {
  test(`${nom} : en mode modification, la liste garde ses prix calculés ; une valeur enregistrée, elle la suit`, async (t) => {
    const p = await ouvrirLaPage(t, { script: 'armures', evenement: 'armures:rafraichir', racine: racine(), lignes });
    assert.deepEqual(p.textes(prix), lus, 'en lecture');

    await p.crayon();
    assert.equal(p.enModification(), true);
    assert.ok(p.saisie(...champ), 'le prix dont la liste se déduit est une saisie');
    assert.deepEqual(p.textes(prix), lus, 'en mode modification');

    for (const [valeur, suivis] of enregistres) {
      p.saisie(...champ).value = valeur;
      await p.enregistrer();
      assert.equal(p.enModification(), false, 'enregistré, la page repasse en lecture');
      assert.deepEqual(p.textes(prix), suivis, `après l’enregistrement de « ${valeur} »`);
      await p.crayon();
      assert.deepEqual(p.textes(prix), suivis, `de nouveau en mode modification, après « ${valeur} »`);
    }
    await p.crayon();
    assert.equal(p.enModification(), false);
    assert.deepEqual(p.textes(prix), enregistres.at(-1)[1], 'ressorti sans rien changer');
  });
}
