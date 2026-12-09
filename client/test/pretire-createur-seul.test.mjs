// R355 / R356 : un prétiré ne s'écrit que d'une session Créateur (la fiche passe en lecture seule quand le service dit `peut_ecrire: false`, la copie reste
// ouverte dès le niveau Joueur) ; la page Debug est réservée au Créateur et n'existe pas en production.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ficheEnLectureSeule, modeSelonLeNiveau, nouveauPretireInterdit, peutCopier } from '../src/lib/fiche-copie.mjs';
import { dossiersRetiresDuBuild } from '../src/lib/mode-site.mjs';
import { NAV, entreesAPlat } from '../src/lib/nav.mjs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');

test('R355 : lecture seule d’un prétiré dont peut_ecrire est faux ; une fiche de joueur ou un prétiré écrivable reste modifiable ; la copie reste ouverte', () => {
  assert.equal(ficheEnLectureSeule({ nature: 'pretire' }, false), true);
  assert.equal(ficheEnLectureSeule({ nature: 'pretire' }, true), false);
  assert.equal(ficheEnLectureSeule({ nature: 'joueur' }, false), false, 'une fiche de joueur suit sa propre règle (R351)');
  assert.equal(ficheEnLectureSeule(null, false), false);
  for (const niveau of ['joueur', 'mj', 'createur']) assert.equal(peutCopier(niveau, { nature: 'pretire' }), true, niveau);
});

test('R355 : un nouveau prétiré n’est interdit qu’à un niveau connu autre que Créateur ; le service reste juge sans niveau', () => {
  assert.equal(nouveauPretireInterdit('joueur', null), true);
  assert.equal(nouveauPretireInterdit('mj', null), true);
  assert.equal(nouveauPretireInterdit('createur', null), false);
  assert.equal(nouveauPretireInterdit(null, null), false);
  assert.equal(nouveauPretireInterdit('joueur', 'joueur'), false, 'une nouvelle fiche de joueur n’est pas un prétiré');
});

test('R322, R355 : hors Créateur, une fiche vierge s’enregistre en fiche de joueur au compte', () => {
  assert.equal(modeSelonLeNiveau(null, 'joueur'), 'joueur');
  assert.equal(modeSelonLeNiveau(null, 'mj'), 'joueur');
  assert.equal(modeSelonLeNiveau(null, 'createur'), null, 'le Créateur crée un prétiré');
  assert.equal(modeSelonLeNiveau(null, 'observateur'), null, 'un Observateur ne crée rien');
  assert.equal(modeSelonLeNiveau(null, null), null, 'niveau inconnu : le service reste juge');
  assert.equal(modeSelonLeNiveau('joueur', 'createur'), 'joueur');
  for (const niveau of ['joueur', 'mj']) assert.equal(nouveauPretireInterdit(niveau, modeSelonLeNiveau(null, niveau)), false, `${niveau} garde « Enregistrer »`);
  assert.match(lire('../src/scripts/fiche.mjs'), /if \(id === null\) nouvelleFiche = modeSelonLeNiveau\(nouvelleFiche, niveauDeSession\)/);
});

test('R355 : fiche.mjs lit peut_ecrire, retire Enregistrer et Supprimer en lecture seule', () => {
  const s = lire('../src/scripts/fiche.mjs');
  assert.match(s, /peutEcrire = donnees\.peut_ecrire !== false/);
  assert.match(s, /\$\('fiche-enregistrer'\)\.hidden = sansEcriture/);
  assert.match(s, /\$\('fiche-supprimer'\)\.hidden = id === null \|\| sansEcriture/);
});

test('R356 : l’entrée Debug est devSeulement et de niveau Créateur ; le build de production retire dist/debug', () => {
  const debug = NAV.flatMap((g) => entreesAPlat(g.items)).filter((i) => i.path === 'debug/');
  assert.equal(debug.length, 1);
  assert.equal(debug[0].devSeulement, true);
  assert.equal(debug[0].niveau, 'createur');
  assert.deepEqual(dossiersRetiresDuBuild({ SITE_MODE: 'prod' }), ['debug']);
  assert.deepEqual(dossiersRetiresDuBuild({ SITE_MODE: 'test' }), []);
  assert.deepEqual(dossiersRetiresDuBuild({}), []);
  assert.match(lire('../astro.config.mjs'), /dossiersRetiresDuBuild\(process\.env\)/);
});
