// Le tag d'un portrait sur la fiche (src/lib/fiche-tag.mjs ; contrat C6, décision R447) : ce que la boîte demande, ce que la page montre et ce qu'elle dépose.
// Le tag voyage à côté de la fiche, jamais dedans.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { nouveauPretireInterdit } from '../src/lib/fiche-copie.mjs';
import { apresLaBoite, apresLImport, corpsAvecLeTag, optionsDeLaBoite } from '../src/lib/fiche-tag.mjs';

const TAG = { genre: 'artiste', nom: 'Un nom', proprietaire: null, liens: ['https://a.fr/'] };
const AUTRE = { genre: 'ia', nom: null, proprietaire: null, liens: [] };
const lu = (tag, modifiable = true) => ({ ...tag, modifiable });

test('R447 : la boîte demande le tag d’une image neuve, propose celui qu’on peut changer, sinon ne fait que recadrer', () => {
  assert.deepEqual(optionsDeLaBoite({ neuve: true, portraitTag: lu(TAG) }), { tag: null }, 'image neuve : le tag de l’ancienne ne suit pas');
  assert.deepEqual(optionsDeLaBoite({ neuve: false, portraitTag: lu(TAG) }), { tag: TAG }, 'sans la marque « modifiable »');
  assert.deepEqual(optionsDeLaBoite({ neuve: false, portraitTag: lu(TAG, false) }), {});
  assert.deepEqual(optionsDeLaBoite({ neuve: false, portraitTag: null }), {});
});

test('recadrage seul, ou tag inchangé : rien de neuf à déposer ; une image neuve pas encore enregistrée garde le sien', () => {
  const etat = { portraitTag: lu(TAG), tagDepose: TAG };
  assert.deepEqual(apresLaBoite({ neuve: false, tag: undefined, ...etat }), etat);
  assert.deepEqual(apresLaBoite({ neuve: false, tag: { ...TAG }, ...etat }), etat);
  assert.deepEqual(apresLaBoite({ neuve: false, tag: { ...TAG }, portraitTag: lu(TAG), tagDepose: null }), { portraitTag: lu(TAG), tagDepose: null });
});

test('tag changé, ou image neuve : il sera déposé, et la page peut encore le changer', () => {
  assert.deepEqual(apresLaBoite({ neuve: false, tag: AUTRE, portraitTag: lu(TAG), tagDepose: null }), { portraitTag: lu(AUTRE), tagDepose: AUTRE });
  // une image neuve qui porte le même tag que l'ancienne : à déposer, la place n'est pas la même
  assert.deepEqual(apresLaBoite({ neuve: true, tag: TAG, portraitTag: lu(TAG, false), tagDepose: null }), { portraitTag: lu(TAG), tagDepose: TAG });
});

test('le corps envoyé ne porte portrait_tag qu’avec un portrait et un tag à déposer', () => {
  const corps = { nom: 'x', version: 'v' };
  assert.deepEqual(corpsAvecLeTag(corps, { portrait: 'data:image/webp;base64,AAAA', tagDepose: TAG }), { ...corps, portrait_tag: TAG });
  assert.deepEqual(corpsAvecLeTag(corps, { portrait: null, tagDepose: TAG }), corps);
  assert.deepEqual(corpsAvecLeTag(corps, { portrait: 'data:image/webp;base64,AAAA', tagDepose: null }), corps);
  assert.equal('portrait_tag' in corps, false, 'le corps donné n’est pas écrit');
});

test('import d’un classeur : le tag suit le portrait', () => {
  // le portrait ouvert passe à une nouvelle fiche : son tag part avec elle
  assert.deepEqual(apresLImport({ portrait: 'garder', cible: 'creer', portraitTag: lu(TAG, false), tagDepose: null }), { portraitTag: lu(TAG, false), tagDepose: TAG });
  assert.deepEqual(apresLImport({ portrait: 'garder', cible: 'creer', portraitTag: null, tagDepose: null }), { portraitTag: null, tagDepose: null });
  assert.deepEqual(apresLImport({ portrait: 'garder', cible: 'mettre-a-jour', portraitTag: lu(TAG), tagDepose: null }), { portraitTag: lu(TAG), tagDepose: null });
  assert.deepEqual(apresLImport({ portrait: 'aucun', cible: 'creer', portraitTag: lu(TAG), tagDepose: TAG }), { portraitTag: null, tagDepose: null });
  assert.deepEqual(apresLImport({ portrait: 'image', cible: 'mettre-a-jour', portraitTag: lu(TAG, false), tagDepose: null, tag: AUTRE }), { portraitTag: lu(AUTRE), tagDepose: AUTRE });
});

// ------------------------------------------------------------------ le script de la page s'en sert (lu comme un texte : il touche au DOM)

const SCRIPT = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
/** Le texte du script entre deux repères. */
function entre(debut, fin) {
  const i = SCRIPT.indexOf(debut);
  assert.ok(i >= 0, debut);
  const j = SCRIPT.indexOf(fin, i + debut.length);
  assert.ok(j > i, fin);
  return SCRIPT.slice(i, j);
}

test('R447, src/scripts/fiche.mjs : la boîte porte le tag, pour une image choisie comme pour celle d’un classeur', () => {
  const recadrer = entre('async function recadrerPortrait(', '\n}');
  assert.match(recadrer, /ouvrirRecadrage\(source, cadrage, optionsDeLaBoite\(\{ neuve, portraitTag \}\)\);\s*if \(!c\) return;/);
  assert.match(recadrer, /\(\{ portraitTag, tagDepose \} = apresLaBoite\(\{ neuve, tag: c\.tag, portraitTag, tagDepose \}\)\);/);
  assert.match(SCRIPT, /recadrerPortrait\(await reduireImage\(f\), undefined, \{ neuve: true \}\)/, 'une image choisie est neuve');
  const importer = entre('async function importerClasseur(', '\n}');
  assert.match(importer, /ouvrirRecadrage\(image, undefined, optionsDeLaBoite\(\{ neuve: true, portraitTag \}\)\)/);
  assert.match(importer, /apresLImport\(\{ portrait, cible, portraitTag, tagDepose, tag: tagDuClasseur \}\)/);
});

test('src/scripts/fiche.mjs : le tag est lu de la réponse, envoyé à côté de la fiche, une seule fois, et retiré avec le portrait', () => {
  const appliquer = entre('function appliquer(donnees, ', '\n}');
  assert.match(appliquer, /portraitTag = donnees\.portrait_tag \?\? null;/);
  assert.match(appliquer, /tagDepose = null;/, 'déposé, il ne repart pas à chaque enregistrement');
  const envoyer = entre('async function envoyerLaFiche(', '\n}');
  assert.match(envoyer, /const corps = aEnvoyer\(\);/);
  assert.match(envoyer, /body: JSON\.stringify\(corpsAvecLeTag\(\{ \.\.\.corps, \[CHAMP_VERSION\]: version \}, \{ portrait: fiche\.portrait, tagDepose \}\)\)/);
  const enregistrer = entre('async function enregistrer()', '\n}');
  assert.match(enregistrer, /appliquer\(\{ personnage: donnees\.personnage, portrait_tag: donnees\.portrait_tag, portrait_floute: donnees\.portrait_floute \}, \{ saisieBio: [^}]+\}\)/, '« Recharger la fiche » garde le tag');
  const retirer = entre("$('portrait-retirer').addEventListener", 'changer();');
  assert.match(retirer, /portraitTag = null;\s*tagDepose = null;/);
});

test('R322, src/scripts/fiche.mjs : une fiche de joueur enregistrée garde « Enregistrer » (un portrait choisi ensuite part avec son tag)', () => {
  const [, condition] = /const sansEcriture = (.+);/.exec(SCRIPT);
  const sansEcriture = (etat) => new Function('lecture', 'id', 'niveauDeSession', 'nouvelleFiche', 'nouveauPretireInterdit', `return ${condition};`)(
    etat.lecture ?? false, etat.id, etat.niveau, etat.nouvelle ?? null, nouveauPretireInterdit);
  for (const niveau of ['joueur', 'mj']) {
    assert.equal(sansEcriture({ id: 'p1', niveau }), false, `${niveau} : la fiche enregistrée s’enregistre encore`);
    assert.equal(sansEcriture({ id: null, niveau }), true, `${niveau} : pas de nouveau prétiré (R355)`);
    assert.equal(sansEcriture({ id: 'p1', niveau, lecture: true }), true, 'prétiré en lecture seule (R355)');
  }
});
