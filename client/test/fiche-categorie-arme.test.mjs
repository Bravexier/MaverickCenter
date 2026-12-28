// La catégorie et les mains d'une arme portée, sous « Arme 1 » et « Arme 2 » sur /fiche/ (demandes du propriétaire, 2026-12-26 : « mettre le tag de la
// catégorie de l'arme dans la fiche de personnage », puis « 1 main, 2 mains, mixte ») : la pastille de sa compétence sur la page Armes (décision R48 : Lourde,
// Légère, Arc, Arbalète, en dégradé pour deux), et celle de ses mains (arme.mains). Aucune valeur d'arme figée : chaque arme de la base, du catalogue ou
// élémentaire, est comparée à la page Armes (lib/armes-rendu.mjs). Les couleurs que la page émet : test/palette-css.test.mjs ; la carte elle-même, dans un
// vrai navigateur : test/navigateur/fiche.test.mjs.
//   node --test test/fiche-categorie-arme.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { competencesDArme, MAINS } from '../src/lib/arme-champs.mjs';
import { chargerArmes } from '../src/lib/armes-db.mjs';
import { htmlDeCompetence, htmlDeCompetencesElementaires } from '../src/lib/armes-rendu.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { armeDeLaLigne, trouver } from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { poserDesArmesElementaires, reglesAvecArmesElementaires } from './aide-armes-elementaires.mjs';
import { Element, el, fauxDocument } from './aide-faux-dom.mjs';

const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
const db = ouvrirBase({ sansExemples: false });
const regles = chargerReglesDeFiche(db);
const ecritures = new Map(db.prepare('SELECT id, competence_brut FROM arme').all().map((a) => [a.id, a.competence_brut]));

/** Une pastille du script de la page (`pastilleDeLArme`, `pastilleDesMains`), avec ses propres outils, sur un faux document. */
function duScript(pastille, r) {
  const fonction = (nom) => script.match(new RegExp(`\\nfunction ${nom}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n\\}\\n`))?.[0];
  const constante = (nom) => script.match(new RegExp(`\\nconst ${nom} = .*;\\n`))?.[0];
  const sources = { el: fonction('el'), teinteDe: constante('teinteDe'), secondRang: constante('secondRang'), pastilleDuBandeau: fonction('pastilleDuBandeau'),
    motCleAffiche: fonction('motCleAffiche'), [pastille]: fonction(pastille) };
  for (const [nom, source] of Object.entries(sources)) assert.ok(source, `${nom} introuvable dans src/scripts/fiche.mjs`);
  const contexte = { document: fauxDocument(), Node: Element, trouver, regles: r };
  vm.runInNewContext(`${Object.values(sources).join('\n')}\nglobalThis.f = ${pastille};`, contexte);
  return contexte.f;
}

/** Ce qui se voit d'une pastille : son texte, son infobulle et ses classes de couleur. */
const vue = (p) => ({ texte: p.textContent, titre: p.title, couleurs: [...p.classList].filter((c) => c.startsWith('couleur-')) });
/** Celle de la page Armes, d'après son HTML. */
function surLaPageArmes(html) {
  const cadre = el('div');
  cadre.innerHTML = html;
  return vue(cadre.firstElementChild);
}
function memePastille(pastille, html, nom) {
  const fiche = vue(pastille.firstElementChild);
  const armes = surLaPageArmes(html);
  assert.deepEqual([fiche.texte, fiche.titre], [armes.texte, armes.titre], nom);
  // la page Armes pose toujours les deux rangs (le second de la même couleur pour une seule compétence) ; la fiche ne pose le second que s'il change
  const [premier, second] = armes.couleurs;
  const uneCouleur = second === premier.replace('couleur-', 'couleur-2-');
  assert.deepEqual(fiche.couleurs, uneCouleur ? [premier] : [premier, second], nom);
}

test('regles.json : chaque arme porte ses compétences (arme.competence_brut, R48), aucune arme n’en est privée ; les compétences d’arme ont leur libellé court', () => {
  assert.equal(regles.armes.length, ecritures.size);
  for (const a of regles.armes) {
    assert.deepEqual(a.competences, competencesDArme(ecritures.get(a.id)).map((k) => k.id), a.id);
    assert.ok(a.competences.length > 0, `${a.id} : « ${ecritures.get(a.id)} » ne se lit pas`);
    assert.ok(a.competences.every((id) => trouver(regles.competences, id)?.libelle_arme), `${a.id} : une compétence sans libellé court`);
    assert.ok(!('competence_brut' in a), 'l’écriture de l’onglet reste hors de regles.json');
  }
});

test('la pastille de chaque arme du catalogue est celle de la page Armes : même texte, même infobulle, mêmes couleurs', () => {
  const pastille = duScript('pastilleDeLArme', regles);
  for (const a of regles.armes) memePastille(pastille(armeDeLaLigne(regles, { arme_id: a.id })), htmlDeCompetence(ecritures.get(a.id), regles), a.id);
});

test('une arme élémentaire a la sienne, au choix du porteur (R167)', () => {
  const { regles: r, posees } = reglesAvecArmesElementaires('categorie-arme', poserDesArmesElementaires);
  const pastille = duScript('pastilleDeLArme', r);
  const avec = posees.map(({ id }) => trouver(r.armes_elementaires, id)).filter((a) => a.competences.length);
  assert.ok(avec.length > 0);
  for (const a of avec) memePastille(pastille(armeDeLaLigne(r, { arme_elementaire_id: a.id })), htmlDeCompetencesElementaires(a.competences, r), a.id);
  // d'un type d'arme sans compétence au choix écrite (arme_elementaire_type_competence) : « — » sur la page Armes, rien sur la fiche
  for (const { id } of posees.filter((x) => !avec.some((a) => a.id === x.id))) assert.equal(pastille(armeDeLaLigne(r, { arme_elementaire_id: id })), null, id);
});

/** Ce qui se voit d'un tag de mains : son texte et son infobulle ; null sans tag. */
const tagVu = (p) => p && [p.textContent, p.firstElementChild.firstElementChild?.title || null];

test('les mains : un tag par valeur que la base accepte, au libellé de la page Armes (R504) ; la définition de son mot-clé en infobulle, sans lien', () => {
  const lien = { libelle: 'Nom d’essai', description: 'Définition d’essai.' };
  const sans = duScript('pastilleDesMains', { ...regles, liens: {} });
  const avec = duScript('pastilleDesMains', { ...regles, liens: { mains: Object.fromEntries(MAINS.map((m) => [m.valeur, lien])) } });
  for (const m of MAINS) {
    assert.deepEqual(tagVu(sans({ mains: m.valeur })), [m.affiche, null], 'sans mot-clé : le libellé nu');
    assert.deepEqual(tagVu(avec({ mains: m.valeur })), [m.affiche, `${lien.libelle}\n${lien.description}`]);
  }
  // l'arme portée donne bien la valeur de la base ; rien n'est déduit d'une arme dont les mains ne sont pas écrites
  const enBase = new Map(db.prepare('SELECT id, mains FROM arme').all().map((a) => [a.id, a.mains]));
  for (const a of regles.armes) assert.deepEqual(tagVu(sans(armeDeLaLigne(regles, { arme_id: a.id }))), enBase.get(a.id) ? tagVu(sans({ mains: enBase.get(a.id) })) : null, a.id);
});

test('les mains d’une arme élémentaire (R401, R518) : l’étiquette de la fiche est celle de la page Armes', () => {
  let page;
  const { regles: r } = reglesAvecArmesElementaires('mains-arme', (copie) => {
    const posees = poserDesArmesElementaires(copie);
    // à l'import, l'arbalète de l'aide est encore « une ou deux mains » : à une main, elle distingue l'arme de base (R518) de « s'adapte au porteur » (R167)
    copie.exec("UPDATE arme SET mains = 'une' WHERE famille_id = 'arbalete'");
    page = new Map(chargerArmes(copie).familles.flatMap((f) => f.armes_elementaires).map((ae) => [ae.id, ae.mains]));
    return posees;
  });
  const mains = duScript('pastilleDesMains', r);
  assert.equal(page.size, r.armes_elementaires.length);
  for (const [id, attendues] of page) assert.deepEqual(tagVu(mains(armeDeLaLigne(r, { arme_elementaire_id: id }))), tagVu(mains({ mains: attendues })), id);
  assert.deepEqual(new Set(page.values()), new Set(['une', 'deux', 'une_ou_deux']), 'des armes d’essai avec et sans la mention « deux mains », et une arbalète à une main');
});

test('sans arme, d’une compétence inconnue ou sans mains écrites : aucune pastille', () => {
  const pastille = duScript('pastilleDeLArme', regles);
  for (const arme of [null, undefined, {}, { competences: [] }, { competences: ['inconnue'] }]) assert.equal(pastille(arme), null);
  const mains = duScript('pastilleDesMains', regles);
  for (const arme of [null, undefined, {}, { mains: null }, { mains: 'inconnue' }]) assert.equal(mains(arme), null);
});

test('R517 : une arme de monstre porte le tag « Arme de monstre » sous l’arme et le dit dans la liste ; les autres, rien', () => {
  const tag = duScript('pastilleDeMonstre', regles);
  const nom = vm.runInNewContext(`${script.match(/\nconst nomDArmeDeLaListe = .*;\n/)[0]}\nnomDArmeDeLaListe;`);
  const deMonstre = new Set(db.prepare('SELECT id FROM arme WHERE de_monstre = 1').all().map((a) => a.id));
  for (const a of regles.armes) {
    const attendue = deMonstre.has(a.id);
    assert.equal(tag(armeDeLaLigne(regles, { arme_id: a.id }))?.textContent ?? null, attendue ? 'Arme de monstre' : null, a.id);
    assert.equal(nom(a), attendue ? `${a.nom} (arme de monstre)` : a.nom, a.id);
  }
  // le cas avec mention, même si la base courante n'en porte aucune
  assert.equal(tag({ de_monstre: true }).textContent, 'Arme de monstre');
  assert.equal(nom({ nom: 'Arme d’essai', de_monstre: true }), 'Arme d’essai (arme de monstre)');
  for (const arme of [null, undefined, {}, { de_monstre: false }]) assert.equal(tag(arme), null);
});
