// La catégorie d'une arme portée, sous « Arme 1 » et « Arme 2 » sur /fiche/ (demande du propriétaire, 2026-12-26 : « mettre le tag de la catégorie de
// l'arme dans la fiche de personnage ») : la pastille de sa compétence sur la page Armes (décision R48 : Lourde, Légère, Arc, Arbalète, en dégradé pour deux).
// Aucun texte figé : chaque arme de la base, du catalogue ou élémentaire, est comparée à sa pastille de la page Armes (lib/armes-rendu.mjs). Les couleurs que la
// page émet : test/palette-css.test.mjs ; la carte elle-même, dans un vrai navigateur : test/navigateur/fiche.test.mjs.
//   node --test test/fiche-categorie-arme.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { competencesDArme } from '../src/lib/arme-champs.mjs';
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

/** `pastilleDeLArme` du script de la page, avec ses propres outils, sur un faux document. */
function pastilleDeLArme(r) {
  const fonction = (nom) => script.match(new RegExp(`\\nfunction ${nom}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n\\}\\n`))?.[0];
  const constante = (nom) => script.match(new RegExp(`\\nconst ${nom} = .*;\\n`))?.[0];
  const sources = { el: fonction('el'), teinteDe: constante('teinteDe'), secondRang: constante('secondRang'), pastilleDuBandeau: fonction('pastilleDuBandeau'), pastilleDeLArme: fonction('pastilleDeLArme') };
  for (const [nom, source] of Object.entries(sources)) assert.ok(source, `${nom} introuvable dans src/scripts/fiche.mjs`);
  const contexte = { document: fauxDocument(), Node: Element, trouver, regles: r };
  vm.runInNewContext(`${Object.values(sources).join('\n')}\nglobalThis.f = pastilleDeLArme;`, contexte);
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
  const pastille = pastilleDeLArme(regles);
  for (const a of regles.armes) memePastille(pastille(armeDeLaLigne(regles, { arme_id: a.id })), htmlDeCompetence(ecritures.get(a.id), regles), a.id);
});

test('une arme élémentaire a la sienne, au choix du porteur (R167)', () => {
  const { regles: r, posees } = reglesAvecArmesElementaires('categorie-arme', poserDesArmesElementaires);
  const pastille = pastilleDeLArme(r);
  const avec = posees.map(({ id }) => trouver(r.armes_elementaires, id)).filter((a) => a.competences.length);
  assert.ok(avec.length > 0);
  for (const a of avec) memePastille(pastille(armeDeLaLigne(r, { arme_elementaire_id: a.id })), htmlDeCompetencesElementaires(a.competences, r), a.id);
  // d'un type d'arme sans compétence au choix écrite (arme_elementaire_type_competence) : « — » sur la page Armes, rien sur la fiche
  for (const { id } of posees.filter((x) => !avec.some((a) => a.id === x.id))) assert.equal(pastille(armeDeLaLigne(r, { arme_elementaire_id: id })), null, id);
});

test('sans arme, ou d’une compétence inconnue : aucune pastille', () => {
  const pastille = pastilleDeLArme(regles);
  for (const arme of [null, undefined, {}, { competences: [] }, { competences: ['inconnue'] }]) assert.equal(pastille(arme), null);
});
