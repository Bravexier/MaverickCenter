// Libellés des contrôles de la fiche (lib/fiche-controles.mjs) : chaque règle de la vue v_personnage_controle (data/schema.sql, section 13) a son
// libellé en français, et aucun libellé ne vise une règle disparue de la vue.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  controlesParGravite, GRAVITES_DES_CONTROLES, graviteDuControle, LIBELLES_DES_CONTROLES, LIBELLES_DES_CONTROLES_DE_LA_FICHE, libelleDuControle,
  ENDROITS_DES_CONTROLES, endroitsDuControle, pastilleDesControles,
} from '../src/lib/fiche-controles.mjs';

const schema = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const debut = schema.indexOf('CREATE VIEW v_personnage_controle AS');
const suite = schema.indexOf('\nCREATE ', debut + 1);
const vue = schema.slice(debut, suite < 0 ? undefined : suite);

test('chaque règle de v_personnage_controle a son libellé, et seulement elles', () => {
  const regles = [...new Set([...vue.matchAll(/SELECT\s+[\w.]+,\s*'([a-z0-9_]+)'/g)].map((m) => m[1]))].sort();
  assert.ok(regles.length >= 30, `${regles.length} règles lues dans la vue`);
  assert.deepEqual(Object.keys(LIBELLES_DES_CONTROLES).sort(), regles);
  // les règles que la fiche seule contrôle (R401) ne sont pas celles de la vue
  assert.deepEqual(Object.keys(LIBELLES_DES_CONTROLES_DE_LA_FICHE), ['arme_elementaire_sans_arme_de_base', 'bouclier_sans_classe']);
  assert.ok(!regles.includes('arme_elementaire_sans_arme_de_base'));
  assert.notEqual(libelleDuControle('arme_elementaire_sans_arme_de_base'), 'arme_elementaire_sans_arme_de_base');
  assert.equal(libelleDuControle('caracteristiques_total'), 'Total des caractéristiques différent de celui du niveau');
  assert.equal(libelleDuControle('regle_future'), 'regle_future', 'une règle ajoutée à la vue reste visible');
});

test('décision R170 : le plafond de maîtrise (maitrise_plafond) est un avertissement, toute autre règle une erreur ; la ligne du contrôle les distingue', () => {
  // le plafond de maîtrise et, parmi les règles de la fiche seule, l'arme de base non possédée (R401 : l'inventaire est du texte libre)
  assert.deepEqual(GRAVITES_DES_CONTROLES, { maitrise_plafond: 'avertissement', arme_elementaire_sans_arme_de_base: 'avertissement' }, 'seules deux règles ne sont pas des erreurs');
  for (const regle of [...Object.keys(LIBELLES_DES_CONTROLES), ...Object.keys(LIBELLES_DES_CONTROLES_DE_LA_FICHE)]) {
    assert.equal(graviteDuControle(regle), regle in GRAVITES_DES_CONTROLES ? 'avertissement' : 'erreur', regle);
  }
  assert.equal(graviteDuControle('maitrise_meme_famille'), 'erreur', 'la limite écrite d’un don (R150) reste une erreur');
  assert.equal(graviteDuControle('regle_future'), 'erreur', 'une règle inconnue reste une erreur');
  // les erreurs d'abord, puis les avertissements ; leurs nombres
  const controles = [
    { regle: 'maitrise_plafond', detail: 'epees = 5 / 4' }, { regle: 'sorts_nm_total', detail: '3 / 2' }, { regle: 'maitrise_meme_famille', detail: 'x' },
  ];
  const g = controlesParGravite(controles);
  assert.deepEqual([g.erreurs, g.avertissements], [2, 1]);
  assert.deepEqual(g.lignes.map((c) => [c.regle, c.gravite]), [['sorts_nm_total', 'erreur'], ['maitrise_meme_famille', 'erreur'], ['maitrise_plafond', 'avertissement']]);
  assert.deepEqual(g.lignes[2].detail, 'epees = 5 / 4', 'le détail est gardé');
  assert.deepEqual(controlesParGravite([{ regle: 'maitrise_plafond', detail: null }]).erreurs, 0, 'un avertissement seul : aucune erreur');
  assert.deepEqual(controlesParGravite(null), { erreurs: 0, avertissements: 0, lignes: [] }, 'fiche pas encore contrôlée');
  // la page range les erreurs avant les avertissements, marqués comme tels (src/scripts/fiche.mjs, lue comme un texte)
  const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
  const corps = script.slice(script.indexOf('function construireControles()'), script.indexOf('// ------------------------------------------------------------------ rafraîchissement'));
  assert.match(corps, /const g = controlesParGravite\(controles\);/);
  assert.match(corps, /\.\.\.controlesDArmeDeBase\(fiche, regles\)/, 'les règles de la fiche s’ajoutent à celles de la base');
  assert.match(corps, /dataset: \{ gravite: c\.gravite \}/);
  assert.match(corps, /poserLesPastillesDeControle\(g\.lignes\);/);
  const css = readFileSync(new URL('../src/styles/fiche/fiche.css', import.meta.url), 'utf8');
  assert.match(css, /\.onglet__compte\[data-avertissement\] \{ background: var\(--warn-bg\); color: var\(--warn-text\); \}/);
  assert.match(css, /\[data-a-revoir-gravite='avertissement'\]::after \{ background: var\(--warn-bg\); color: var\(--warn-text\); \}/);
  assert.match(css, /\.fiche-table--maitrises tr\[data-etat='avertissement'\] > \* \{ background: var\(--warn-bg\); \}/);
  assert.doesNotMatch(css, /tr\[data-etat='trop'\]|\.maitrise-alerte\[data-ton='trop'\]/, 'plus de rouge d’erreur pour le plafond');
});

// « Où corriger » (demande du propriétaire : une pastille montre l'endroit de chaque règle à revoir)
const page = readFileSync(new URL('../src/pages/fiche/index.astro', import.meta.url), 'utf8');
const regles = [...Object.keys(LIBELLES_DES_CONTROLES), ...Object.keys(LIBELLES_DES_CONTROLES_DE_LA_FICHE)];
const ficheDEssai = { classes: [{ rang: 1, classe_id: 'classes/a' }, { rang: 2, classe_id: 'classes/b', specialite_id: 'specialites/s' }] };

test('chaque règle a un endroit où la corriger, et chaque endroit est un bloc de la page, dans un onglet', () => {
  assert.deepEqual(Object.keys(ENDROITS_DES_CONTROLES).sort(), [...regles].sort(), 'un endroit par règle, et seulement elles');
  const debut = page.indexOf('<Onglets />');
  const fin = page.indexOf('<dialog');
  const details = [null, 'classes/b', 'specialites/s', 'accessoire:1 = 1', 'armure : x', 'bouclier : x', '1 : x'];
  for (const regle of regles) {
    for (const detail of details) {
      const endroits = endroitsDuControle({ regle, detail }, ficheDEssai);
      assert.ok(endroits.length > 0, regle);
      for (const id of endroits) {
        const position = page.indexOf(`id="${id}"`);
        assert.ok(position > debut && position < fin, `${regle} : « ${id} » est un bloc d’un onglet de la page`);
      }
    }
  }
});

test('l’endroit suit le détail du contrôle : le rang de la classe, la nature de l’objet ; une règle inconnue n’en a pas', () => {
  const premier = (regle, detail) => endroitsDuControle({ regle, detail }, ficheDEssai)[0];
  assert.equal(premier('classe_exclue', 'classes/b'), 'choix-classe-2');
  assert.equal(premier('classe_exclue', 'classes/a'), 'choix-classe-1');
  assert.equal(premier('specialite_trop_tot', 'specialites/s'), 'choix-specialite-2');
  assert.equal(premier('maitrise_a_choisir', 'accessoire:1 = 1'), 'etape-accessoires');
  assert.equal(premier('maitrise_a_choisir', 'classes/a = 1'), 'maitrises');
  assert.equal(premier('amelioration_cible', 'bouclier : x'), 'etape-bouclier');
  assert.equal(premier('amelioration_cible', '2 : x'), 'etape-armes');
  assert.deepEqual(endroitsDuControle({ regle: 'regle_a_venir' }, ficheDEssai), []);
});

test('la pastille dit un signe et un mot (jamais la seule couleur) ; l’erreur l’emporte sur l’avertissement', () => {
  assert.equal(pastilleDesControles([]), null);
  assert.deepEqual(pastilleDesControles(['avertissement', 'erreur']).gravite, 'erreur');
  for (const gravites of [['erreur'], ['avertissement'], ['erreur', 'erreur']]) {
    const { texte } = pastilleDesControles(gravites);
    assert.match(texte, /^⚠ \S/);
    assert.doesNotMatch(texte, /choix/i, 'ne se confond pas avec « N choix »');
  }
  assert.match(pastilleDesControles(['erreur', 'erreur']).texte, /\(2\)/);
  // posée au-dessus du bloc, dans une marge réservée : sur le bloc, elle couvrait la valeur à corriger (gain de chakra)
  const css = readFileSync(new URL('../src/styles/fiche/fiche.css', import.meta.url), 'utf8');
  assert.match(css, /\.fiche \[data-a-revoir\] \{[^}]*margin-top: /);
  assert.match(css.match(/\.fiche \[data-a-revoir\]::after \{[^}]*\}/)[0], /bottom: calc\(100% \+ /);
});
