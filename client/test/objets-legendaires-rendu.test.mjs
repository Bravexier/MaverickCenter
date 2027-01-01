// Écus, rendus et menu des objets légendaires (R523) : ce que la fiche et le mode modification écrivent. Objets fabriqués ici, aucun texte du contenu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cssDesFigures, fichierDeLEcuDObjet, svgDeLEcuDObjet } from '../src/lib/ecus.mjs';
import { SYMBOLES_DES_MAGIES } from '../src/lib/ecus-symboles.mjs';
import { rendreChamp } from '../src/lib/edition-rendu.mjs';
import { ancresDesObjets } from '../src/lib/objets-legendaires-ancres.mjs';
import { FIGURES_D_OBJET_LEGENDAIRE } from '../src/lib/objets-legendaires.mjs';
import { TAG_SELON_L_ORIGINE, htmlDesEffets, htmlDeCompetence, htmlDuTagDeFamille, introduction, nombresLies, titreAffiche } from '../src/lib/objets-legendaires-rendu.mjs';
import { NAV } from '../src/lib/nav.mjs';
import { poserLesAncres } from '../src/lib/menu-sous-entrees.mjs';

const champs = (magies) => magies.map((m) => SYMBOLES_DES_MAGIES[m].champ);
const remplissages = (svg) => [...svg.matchAll(/<(?:rect|path)[^>]*fill="(#[0-9a-fA-F]{3,8})"/g)].map((m) => m[1]);

test('écu : une magie plein, deux parti, quatre écartelé, sept en secteurs ; chaque champ est celui de sa magie', () => {
  for (const magies of [['feu'], ['feu', 'eau'], ['feu', 'eau', 'glace', 'terre'], ['feu', 'eau', 'glace', 'terre', 'vent', 'sang', 'ombre']]) {
    for (const relief of [false, true]) {
      const svg = svgDeLEcuDObjet({ magies }, { relief });
      for (const champ of champs(magies)) assert.ok(remplissages(svg).includes(champ), `${magies.length} magies, relief ${relief} : ${champ}`);
      assert.ok(svg.startsWith('<svg xmlns='));
    }
  }
  const [deux, quatre, sept] = [2, 4, 7].map((n) => svgDeLEcuDObjet({ magies: Object.keys(SYMBOLES_DES_MAGIES).slice(0, n) }));
  assert.ok(deux.includes('M50 0V112') && !deux.includes('M0 54H100'), 'parti : un seul filet');
  assert.ok(quatre.includes('M0 54H100'), 'écartelé');
  assert.equal(sept.match(/stroke-opacity="\.75"/g).length, 7, 'un trait par secteur');
});

test('écu : sans magie, la figure sur son champ ou l’écu neutre ; une figure inconnue ou une clé sans symbole n’ajoutent rien', () => {
  const neutre = svgDeLEcuDObjet({});
  assert.ok(remplissages(neutre).length >= 1);
  const epee = svgDeLEcuDObjet({ figure: 'epee' }, { relief: true });
  assert.ok(epee.includes('translate(50 47)'), 'l’épée');
  assert.equal(svgDeLEcuDObjet({ figure: 'inconnue', magies: ['pas-une-magie'] }), neutre);
  for (const figure of ['epee', 'champignon', 'baton', 'batons', 'gemme']) assert.notEqual(svgDeLEcuDObjet({ figure }), neutre, figure);
  const huit = Object.keys(SYMBOLES_DES_MAGIES).slice(0, 8);
  assert.ok(svgDeLEcuDObjet({ magies: huit, figure: 'gemme' }).includes('translate(50 51)'), 'huit magies autour de la gemme');
  assert.equal(fichierDeLEcuDObjet('lore/un-objet'), 'objet-un-objet.svg');
  assert.equal(fichierDeLEcuDObjet('lore/un-objet', { relief: true }), 'objet-un-objet-relief.svg');
});

test('fiche : chaque figure a ses deux teintes', () => {
  const css = cssDesFigures();
  for (const figure of FIGURES_D_OBJET_LEGENDAIRE) assert.match(css, new RegExp(`\\.obj-fiche--figure-${figure}\\{--couleur:#[0-9a-f]{6};--couleur-2:#[0-9a-f]{6}\\}`), figure);
});

test('effets : puces, gras du titre, huit puces à titre sur deux colonnes avec l’écu de la magie ou un losange, tout est échappé', () => {
  const magies = [{ id: 'magies/a', nom: 'Feu' }];
  const html = htmlDesEffets('- Essai : valeur <b>\n- Une puce à 2 tours\n', magies);
  assert.ok(html.startsWith('<ul class="obj-effets">'));
  assert.ok(html.includes('<strong>Essai\u00a0:</strong>') && html.includes('&lt;b&gt;') && !html.includes('<b>valeur'));
  assert.ok(html.includes('2\u00a0tours'));
  const gemmes = htmlDesEffets(['Feu/Rubis', ...Array.from({ length: 7 }, (_, i) => `Autre ${i}`)].map((t) => `- ${t} : x`).join('\n'), magies);
  assert.equal(gemmes.match(/<li>/g).length, 8);
  assert.ok(gemmes.includes('icone--magie-feu'));
  assert.equal(gemmes.match(/obj-gemme__losange/g).length, 7);
  assert.equal(htmlDesEffets('Un paragraphe.').startsWith('<p class="obj-paragraphe">'), true);
  assert.equal(htmlDesEffets(''), '');
  assert.equal(nombresLies('2 {{a-1 b|3 tours}}'), '2 {{a-1 b|3 tours}}', 'les balises ne changent pas');
});

test('effets : une puce ordinaire dont le titre nomme une magie porte son écu à la place du losange', () => {
  const html = htmlDesEffets('- Feu : x\n- Autre : y\n- Sans titre', [{ id: 'magies/a', nom: 'Feu' }]);
  const puces = html.match(/<li[^>]*>.*?<\/li>/g);
  assert.equal(puces.length, 3);
  assert.ok(puces[0].startsWith('<li class="obj-effets__magie"><span class="icone icone--magie icone--magie-feu couleur-magie-feu obj-effets__ecu" aria-hidden="true"></span><strong>'));
  assert.ok(puces[1].startsWith('<li><strong>') && puces[2] === '<li>Sans titre</li>');
});

test('les rendus du mode modification sont ceux de la fiche : effets, valeur en capitale, compétences, titre', () => {
  const ctx = { magies: [{ id: 'magies/a', nom: 'Feu' }] };
  assert.equal(rendreChamp('objet-effets', '- x', {}, ctx), htmlDesEffets('- x', ctx.magies));
  assert.equal(rendreChamp('objet-valeur', 'essai', {}, ctx), 'Essai');
  assert.equal(rendreChamp('objet-valeur', null, {}, ctx), '');
  assert.equal(rendreChamp('objet-titre', "L'Essai", {}, ctx), titreAffiche("L'Essai"));
  const deux = htmlDeCompetence('les-deux');
  assert.equal(deux.match(/class="arme-comp/g).length, 2, 'une pastille par compétence');
  assert.equal(htmlDeCompetence('arme-lourde').match(/class="arme-comp/g).length, 1);
  assert.equal(rendreChamp('objet-competence', null, {}, ctx), '');
});

test('introduction : le compte des objets, en lettres, au singulier comme au pluriel ; vide sans objet', () => {
  assert.equal(introduction(15, 7), 'Quinze armes et sept autres objets\u00a0: leurs effets, leur Mode Super et leur lore.');
  assert.ok(introduction(1, 1).startsWith('Une arme et un autre objet\u00a0:'));
  assert.ok(introduction(0, 2).startsWith('Deux objets\u00a0:'));
  assert.ok(introduction(25, 0).startsWith('25 armes\u00a0:'));
  assert.equal(introduction(0, 0), '');
});

test('menu : l’entrée « Objets légendaires » suit « Factions » et porte « Armes » et « Autres » en ancres, par le mécanisme des ancres de page', () => {
  const monde = NAV.find((g) => g.key === 'monde').items;
  const entree = monde[monde.findIndex((i) => i.label === 'Factions') + 1];
  assert.equal(entree.path, 'objets-legendaires/');
  const [posee] = poserLesAncres([{ ...entree, enfants: [] }], entree.page, ancresDesObjets({ armes: 1, autres: 2 }).entrees);
  assert.deepEqual(posee.enfants.map((e) => e.ancre), ['#armes', '#autres']);
  assert.deepEqual(ancresDesObjets({ armes: 0, autres: 0 }).entrees, []);
});

test('tag de la famille (R524) : le nom puis le dé et son infobulle, lien vers le tableau ; le mode modification refait le même tag', () => {
  const famille = { id: 'essai-famille', libelle: 'Famille <d’essai>', de: 'D99', infobulle: 'Infobulle d’essai' };
  const tag = htmlDuTagDeFamille(famille, '/racine/');
  assert.match(tag, /^<a class="obj-tag" href="\/racine\/ressources\/armes\/#famille-essai-famille">/);
  assert.match(tag, /Famille &lt;d’essai&gt;<\/span><span class="obj-tag__de" title="Infobulle d’essai">D99</);
  assert.ok(!htmlDuTagDeFamille({ ...famille, de: null }).includes('obj-tag__de'));
  assert.equal(htmlDuTagDeFamille(null), '');
  assert.ok(!TAG_SELON_L_ORIGINE.includes('<a '));

  const ctx = { base: '/racine/', famillesDuTag: [famille] };
  assert.equal(rendreChamp('objet-famille', famille.id, {}, ctx), tag);
  assert.equal(rendreChamp('objet-famille', null, {}, ctx), '');
});
