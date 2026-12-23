// Le chemin shell de la synchronisation des fiches de la production vers le site de dev (décision R405 ; deploy/installateur/activer.sh : `--synchro-fiches`, et la fin d'une
// activation réussie). Le vrai script, dans le monde factice de deploy-activer (faux docker qui exécute en local). La logique de la synchro : test/synchro-fiches.test.mjs.
//   node --test test/deploy-synchro-fiches.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { DEPOT, monde, skip } from './aide-synchro-essai.mjs';

test('--synchro-fiches --a-blanc n\'écrit rien ; --synchro-fiches copie dans un conteneur sans réseau, sauvegarde le dev, laisse la trace, n\'active rien (R405)', { skip }, (t) => {
  const m = monde(t);
  let r = m.lancer(['--synchro-fiches', '--a-blanc']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /synchronisation des fiches de la production vers le site de dev \(à blanc/);
  assert.match(r.out, /2 fiche\(s\) dans la production : 2 créée\(s\)/);
  assert.deepEqual(m.fiches(), []);
  assert.equal(existsSync(m.trace), false);
  r = m.lancer(['--synchro-fiches']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(m.fiches(), ['F1', 'F2']);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(m.trace, 'utf8')).fiches), ['F1', 'F2']);
  assert.equal(existsSync(m.sauvegardes), true);
  assert.doesNotMatch(r.out, /== PASSEE|== REFUSEE|== RETOUR/);
  assert.equal(existsSync(join(m.prod, 'activation', 'rapport.json')), false);
  assert.equal(existsSync(join(m.prod, 'db', 'gel.json')), false);
  const lignes = m.docker().split('\n').filter((l) => l.startsWith('run '));
  assert.equal(lignes.length, 2);
  for (const option of ['--network none', '--read-only', '--cap-drop ALL', 'no-new-privileges', '/kit:ro', '--tmpfs /tmp']) assert.ok(lignes[1].includes(option), option);
  // la production n'a jamais été ouverte en direct par un autre que sqlite3 .backup : sa base n'a pas bougé
  const prod = new DatabaseSync(join(m.prod, 'db', 'vivante.db'), { readOnly: true });
  assert.equal(prod.prepare('SELECT COUNT(*) n FROM personnage').get().n, 2);
  prod.close();
});

test('sans base du site de dev : sans objet, code 0 ; kit sans le script : échec dit (code 1), rien n\'est écrit', { skip }, (t) => {
  const sans = monde(t, { avecBaseDev: false });
  let r = sans.lancer(['--synchro-fiches']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /synchronisation des fiches : sans objet/);
  assert.equal(existsSync(sans.dev), false);
  const ancien = monde(t, { avecKit: false });
  r = ancien.lancer(['--synchro-fiches']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /n'a pas client\/scripts\/synchro-fiches\.mjs/);
  assert.equal(existsSync(ancien.trace), false);
});

test('--a-blanc seul, ou avec --reprendre : usage (code 2)', { skip }, (t) => {
  const m = monde(t);
  assert.equal(m.lancer(['--a-blanc']).code, 2);
  assert.equal(m.lancer(['--synchro-fiches', '--reprendre']).code, 2);
});

test('la fin d\'une activation réussie lance la synchro après le rapport, sans jamais défaire ni bloquer l\'activation (R405)', () => {
  const script = readFileSync(join(DEPOT, 'deploy', 'installateur', 'activer.sh'), 'utf8');
  const rapport = script.lastIndexOf('ecrire_le_rapport passee');
  const appel = script.indexOf('if ! synchroniser_les_fiches; then', rapport);
  const passee = script.indexOf('dire "== PASSEE', rapport);
  assert.ok(rapport > 0 && appel > rapport && passee > appel, 'rapport, puis synchro, puis la dernière ligne PASSEE');
  const apres = script.slice(appel);
  assert.match(apres, /sudo bash \$PROD\/activer\.sh --synchro-fiches/); // la commande de relance seule est dite
  assert.doesNotMatch(apres.slice(0, passee - appel), /\b(exit|retour_automatique|refuser|impossible|ecrire_le_rapport)\b/); // un échec ne défait ni ne bloque
});
