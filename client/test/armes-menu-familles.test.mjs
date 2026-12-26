// Les familles d'armes dans le menu latéral du site (R321 (2) : sous-entrées de l'entrée « Armes », sur /ressources/armes/ seulement) : lib/armes-rendu.mjs#ancreDeFamille,
// #ancresDesFamilles et lib/menu-ancre-rendu.mjs#htmlDeLEntreeDeFamille (purs). Familles d'essai : aucune valeur de la base.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ancreDeFamille, ancresDesFamilles, MODELE_DE_FAMILLE } from '../src/lib/armes-rendu.mjs';
import { htmlDeLEntreeDeFamille, htmlDUneAncre } from '../src/lib/menu-ancre-rendu.mjs';
import { INFOBULLE_DU_DE_DE_FAMILLE } from '../src/lib/armes-de-famille.mjs';

const arme = (id) => ({ id });
const famille = (id, categorie, extra = {}) => ({ id, nom: `Famille ${id}`, de_brut: 'D6', note_brut: null, categorie, armes: [arme('a')], armes_elementaires: [], ...extra });

test('ancresDesFamilles : mêlée puis distance (R127), la première seule affichée au départ, chacune vers #famille-<id>', () => {
  const familles = [famille('arc', 'distance'), famille('epee', 'contact'), famille('lance', 'contact'), famille('fronde', 'distance')];
  const ancres = ancresDesFamilles(familles);
  assert.deepEqual(ancres.map((a) => a.ancre), ['#famille-epee', '#famille-lance', '#famille-arc', '#famille-fronde']);
  assert.deepEqual(ancres.map((a) => a.famille.actif), [true, false, false, false]);
  assert.ok(ancres.every((a) => a.famille.id === `armes-menu-famille-${a.ancre.slice('#famille-'.length)}` && a.enfants.length === 0));
  assert.deepEqual(ancresDesFamilles([]), []);
  assert.throws(() => ancresDesFamilles([famille('x', 'autre')]), /sans menu/, 'une famille sans groupe arrête le build');
});

test('R485 : après la dernière famille, « Armes élémentaires » (#armes-elementaires), son compte de toutes les familles, sans dé ni champ', () => {
  const avec = (id, categorie, n) => famille(id, categorie, { armes_elementaires: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, magie_ordre: i })) });
  const ancres = ancresDesFamilles([avec('arc', 'distance', 2), avec('epee', 'contact', 1)]);
  assert.deepEqual(ancres.map((a) => a.ancre), ['#famille-epee', '#famille-arc', '#armes-elementaires']);
  const { famille: derniere } = ancres.at(-1);
  assert.deepEqual([derniere.id, derniere.compte, derniere.de, derniere.actif, derniere.edNom, derniere.edDe], ['armes-menu-armes-elementaires', '3 armes', '', false, undefined, undefined]);
});

test('ancreDeFamille : le nom, le dé, les data-ed-lecture (R159), le compte des armes de base (R401), l’infobulle du dé', () => {
  const a = ancreDeFamille(famille('epee', 'contact', { armes: [arme(1), arme(2)], armes_elementaires: [arme(3)] }));
  assert.equal(a.libelle, 'Famille epee');
  assert.equal(a.famille.compte, '2 armes', 'les armes de base : les élémentaires sont repliées sous elles (R401)');
  assert.equal(a.famille.de, 'D6');
  assert.equal(a.famille.infobulle, INFOBULLE_DU_DE_DE_FAMILLE);
  assert.deepEqual(JSON.parse(a.famille.edNom), ['arme_famille', { id: 'epee' }, 'nom']);
  assert.deepEqual(JSON.parse(a.famille.edDe), ['arme_famille', { id: 'epee' }, 'de_brut']);
  assert.equal(ancreDeFamille(famille('u', 'contact', { armes_elementaires: undefined })).famille.compte, '1 arme', 'singulier');
  assert.equal(ancreDeFamille(famille('v', 'contact', { armes: [] })).famille.compte, '0 arme', 'aucune : singulier, comme le tableau');
  assert.equal(ancreDeFamille(famille('w', 'contact', { de_brut: null })).famille.de, '');
});

test('htmlDeLEntreeDeFamille : un <li> d’un lien vers le tableau, nom, dé et compte échappés ; dé caché s’il est vide ; aria-current seulement pour la famille affichée', () => {
  const html = htmlDUneAncre(ancreDeFamille(famille('e<"x', 'contact', { nom: 'A & <b>"B"', de_brut: '<D8>' }), { actif: true }));
  assert.match(html, /^<li class="armes-menu__entree"><a class="menu-site__lien menu-site__lien--ancre menu-site__lien--famille" id="armes-menu-famille-e&lt;&quot;x" href="#famille-e&lt;&quot;x" aria-current="true">/);
  assert.ok(html.includes('<span class="armes-menu__nom" data-ed-lecture="'), 'le nom suit le tableau en mode modification');
  assert.ok(html.includes('>A &amp; &lt;b&gt;&quot;B&quot;</span>') && html.includes('>&lt;D8&gt;</span>'), 'nom et dé échappés');
  assert.ok(html.endsWith('<span class="armes-menu__compte" data-armes-menu-compte>1 arme</span></a></li>'));
  assert.ok(!/<span class="armes-menu__de"[^>]* hidden/.test(html), 'dé écrit : visible');
  const sansDe = htmlDUneAncre(ancreDeFamille(famille('s', 'contact', { de_brut: null })));
  assert.ok(/<span class="armes-menu__de"[^>]* hidden>\s*<\/span>/.test(sansDe), 'sans dé : la pastille reste écrite, cachée');
  assert.ok(!sansDe.includes('aria-current'), 'non affichée : pas aria-current');
  // l'appel direct donne le même HTML que par htmlDUneAncre
  const f = ancreDeFamille(famille('s', 'contact', { de_brut: null }));
  assert.equal(htmlDeLEntreeDeFamille({ ancre: f.ancre, libelle: f.libelle, ...f.famille }), sansDe);
  // une ancre sans `famille` reste l'ancre ordinaire
  assert.equal(htmlDUneAncre({ ancre: '#a', libelle: 'A' }), '<li><a class="menu-site__lien menu-site__lien--ancre" href="#a">A</a></li>');
});

test('R159 : le modèle d’une famille créée (famille fictive) donne une entrée aux jetons de MODELE_DE_FAMILLE, sans aria-current, dé non caché', () => {
  const html = htmlDUneAncre(ancreDeFamille(MODELE_DE_FAMILLE));
  for (const jeton of [MODELE_DE_FAMILLE.id, MODELE_DE_FAMILLE.nom, MODELE_DE_FAMILLE.de_brut]) assert.ok(html.includes(jeton), jeton);
  assert.ok(html.includes(`id="armes-menu-famille-${MODELE_DE_FAMILLE.id}"`) && !html.includes('aria-current'));
  assert.ok(html.includes('data-armes-menu-compte>0 arme<'));
});
