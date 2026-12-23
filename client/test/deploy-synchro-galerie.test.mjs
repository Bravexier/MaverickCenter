// Le chemin shell de la copie de la galerie entre la production et le site de dev (décision R450 ; deploy/installateur/activer.sh : `--synchro-galerie`, et la fin d'une
// activation réussie). Le vrai script, dans le monde factice de aide-synchro-essai.mjs. La logique de la fusion : test/synchro-galerie.test.mjs.
//   node --test test/deploy-synchro-galerie.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, chownSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { DEPOT, monde, skip, T0 } from './aide-synchro-essai.mjs';

const script = () => readFileSync(join(DEPOT, 'deploy', 'installateur', 'activer.sh'), 'utf8');
const ID = (n) => `illustration:${String(n).repeat(16)}`;

/** Une illustration (ligne et fichier) dans la base `chemin`. */
function illustrer(chemin, n) {
  const db = new DatabaseSync(chemin);
  db.prepare("INSERT INTO galerie_image (id, source, empreinte, genre, modifiee_le) VALUES (?, 'illustration', ?, 'artiste', ?)").run(ID(n), ID(n).slice(-16), T0);
  db.prepare("INSERT INTO galerie_fichier (image_id, type, largeur, hauteur, vignette, contenu) VALUES (?, 'image/webp', 1, 1, x'01', x'02')").run(ID(n));
  db.close();
}
function images(chemin) {
  const db = new DatabaseSync(chemin, { readOnly: true });
  const ids = db.prepare('SELECT id FROM galerie_image ORDER BY id').all().map((l) => l.id);
  db.close();
  return ids;
}
/** Un monde dont chaque site a son illustration. */
function mondeIllustre(t, options) {
  const m = monde(t, options);
  const prod = join(m.prod, 'db', 'vivante.db');
  illustrer(prod, 1);
  if (options?.avecBaseDev !== false) illustrer(m.dev, 2);
  const act = join(m.prod, 'activation');
  return {
    ...m, base: prod, sauvegardesGalerie: join(act, 'sauvegardes-galerie'),
    travail: () => readdirSync(act).filter((f) => f.startsWith('synchro.')),
    lancements: () => m.docker().split('\n').filter((l) => l.startsWith('run ')),
  };
}

test('--synchro-galerie --a-blanc : compté, rien d’écrit, ni sauvegarde ni dossier de travail laissé', { skip }, (t) => {
  const m = mondeIllustre(t);
  const r = m.lancer(['--synchro-galerie', '--a-blanc']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /1 image\(s\) lue\(s\) \(à blanc[^)]*\) : 1 ajoutée\(s\)/);
  assert.deepEqual([images(m.base), images(m.dev)], [[ID(1)], [ID(2)]]);
  assert.equal(existsSync(m.sauvegardesGalerie), false);
  assert.deepEqual(m.travail(), []);
  assert.equal(m.lancements().length, 2);
});

test('--synchro-galerie : chaque image arrive sur l’autre site ; conteneurs sans réseau, un seul db/ monté ; une sauvegarde datée de la production, trois gardées (R450)', { skip }, (t) => {
  const m = mondeIllustre(t);
  // chaque base a son propriétaire ; sans root, il est le même pour les deux
  if (process.getuid() === 0) { chownSync(m.base, 1234, 1235); chownSync(m.dev, 4321, 4322); }
  const proprietaire = (f) => `--user ${statSync(f).uid}:${statSync(f).gid} `;
  const attendus = [proprietaire(m.base), proprietaire(m.dev)];
  const r = m.lancer(['--synchro-galerie']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual([images(m.base), images(m.dev)], [[ID(1), ID(2)], [ID(1), ID(2)]]);
  assert.doesNotMatch(r.out, /== PASSEE|== REFUSEE|== RETOUR/);
  assert.equal(existsSync(join(m.prod, 'activation', 'rapport.json')), false);
  assert.equal(existsSync(join(m.prod, 'db', 'gel.json')), false);
  assert.deepEqual(m.travail(), []);

  const lignes = m.lancements();
  assert.equal(lignes.length, 2);
  for (const ligne of lignes) {
    for (const option of ['--network none', '--read-only', '--cap-drop ALL', 'no-new-privileges', '/kit:ro', '--tmpfs /tmp']) assert.ok(ligne.includes(option), option);
    assert.equal(ligne.split(' ').filter((x) => /\/db:\//.test(x)).length, 1, ligne);
    assert.match(ligne, /\/db:\/arrivee /);
  }
  assert.ok(lignes[0].includes(`${join(m.prod, 'db')}:/arrivee`), 'd’abord vers la production');
  assert.ok(lignes[1].includes(`${join(m.d('maverick-center-test'), 'db')}:/arrivee`), 'puis vers le site de dev');
  lignes.forEach((ligne, i) => assert.ok(ligne.includes(attendus[i]), `sous le propriétaire de la base d’arrivée : ${attendus[i]}`));
  assert.equal(m.docker().split('\n').filter((l) => l.startsWith('rm -f maverick-synchro-galerie-')).length, 2, 'chaque conteneur est retiré');

  const sauvegardes = () => readdirSync(m.sauvegardesGalerie).sort();
  assert.equal(sauvegardes().length, 1);
  assert.match(sauvegardes()[0], /^vivante-\d{8}T\d{6}Z-\d+\.db$/);
  assert.equal(statSync(m.sauvegardesGalerie).mode & 0o777, 0o700);
  assert.deepEqual(images(join(m.sauvegardesGalerie, sauvegardes()[0])), [ID(1)], 'la production d’avant');
  for (let i = 0; i < 3; i += 1) assert.equal(m.lancer(['--synchro-galerie']).code, 0);
  assert.equal(sauvegardes().length, 3);
});

test('sans base de dev, ou sans les tables d’un côté : sans objet, code 0', { skip }, (t) => {
  const sans = mondeIllustre(t, { avecBaseDev: false });
  let r = sans.lancer(['--synchro-galerie']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /synchronisation de la galerie[^\n]*: sans objet/);
  assert.equal(existsSync(sans.dev), false);
  assert.equal(sans.lancements().length, 0);

  const ancien = mondeIllustre(t);
  const db = new DatabaseSync(ancien.dev);
  db.exec('DROP TABLE galerie_fichier; DROP TABLE galerie_lien; DROP TABLE galerie_image');
  db.close();
  r = ancien.lancer(['--synchro-galerie']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /sans objet : une des deux bases n’a pas encore les tables/);
  assert.deepEqual(images(ancien.base), [ID(1)]);
});

test('premier geste en échec : dit, le second a lieu, rien d’écrit en production, aucun dossier de travail laissé', { skip }, (t) => {
  const m = mondeIllustre(t);
  const r = m.lancer(['--synchro-galerie'], { FAUX_PANNE: '1' });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /galerie \(vers la production\) : échec/);
  assert.equal(m.lancements().length, 2);
  assert.deepEqual([images(m.base), images(m.dev)], [[ID(1)], [ID(1), ID(2)]]);
  assert.deepEqual(m.travail(), []);
});

test('le second geste en échec : code 1, la production a reçu la sienne', { skip }, (t) => {
  const m = mondeIllustre(t);
  const r = m.lancer(['--synchro-galerie'], { FAUX_PANNE: '2' });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /galerie \(vers le site de dev\) : échec/);
  assert.deepEqual([images(m.base), images(m.dev)], [[ID(1), ID(2)], [ID(2)]]);
});

test('sans sauvegarde de la production, rien ne s’y écrit ; le sens vers le dev a lieu', { skip }, (t) => {
  const m = mondeIllustre(t);
  writeFileSync(m.sauvegardesGalerie, 'un fichier à la place du dossier');
  const r = m.lancer(['--synchro-galerie']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /n'a pas pu être sauvegardée ; rien n'a été écrit/);
  assert.equal(m.lancements().length, 1, 'aucun conteneur vers la production');
  assert.deepEqual([images(m.base), images(m.dev)], [[ID(1)], [ID(1), ID(2)]]);
  assert.deepEqual(m.travail(), []);
});

/** Des sauvegardes datées d'avance ; rend leurs noms. */
function anciennes(m) {
  mkdirSync(m.sauvegardesGalerie, { recursive: true });
  return [1, 2, 3].map((n) => { const nom = `vivante-2020010${n}T000000Z-1.db`; writeFileSync(join(m.sauvegardesGalerie, nom), ''); return nom; });
}
/** Une commande factice devant la vraie : elle échoue quand un argument correspond au motif. */
function enPanne(m, commande, motif) {
  const vraie = spawnSync('bash', ['-c', `command -v ${commande}`], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(m.d('bin', commande), `#!/bin/sh\nfor a in "$@"; do case "$a" in ${motif}) exit 1 ;; esac; done\nexec ${vraie} "$@"\n`);
  chmodSync(m.d('bin', commande), 0o755);
}

test('les trois sauvegardes gardées sont la neuve et les deux plus récentes', { skip }, (t) => {
  const m = mondeIllustre(t);
  const [, b, c] = anciennes(m);
  assert.equal(m.lancer(['--synchro-galerie']).code, 0);
  const restantes = readdirSync(m.sauvegardesGalerie).sort();
  assert.deepEqual(restantes.slice(0, 2), [b, c]);
  assert.equal(restantes.length, 3);
  assert.deepEqual(images(join(m.sauvegardesGalerie, restantes[2])), [ID(1)]);
});

test('une ancienne sauvegarde qui ne s’efface pas est dite ; la copie vers la production a lieu', { skip }, (t) => {
  const m = mondeIllustre(t);
  const [a] = anciennes(m);
  enPanne(m, 'rm', `*${a}`);
  const r = m.lancer(['--synchro-galerie']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`ATTENTION l'ancienne sauvegarde [^\\n]*${a}`));
  assert.deepEqual(images(m.base), [ID(1), ID(2)]);
});

test('un dossier de travail qui ne se prépare pas : la sortie en erreur est dite', { skip }, (t) => {
  const m = mondeIllustre(t);
  enPanne(m, 'mkdir', '*/synchro.*/source');
  const r = m.lancer(['--synchro-galerie']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /galerie \(vers la production\) : le dossier [^\n]*ne se crée pas/);
  assert.deepEqual(m.travail(), []);
});

test('les deux synchronisations se partagent un seul dossier de travail : en poser un efface le précédent', { skip }, (t) => {
  // une synchronisation sortie en erreur laisse le sien : une copie de la base de la production ne doit pas rester sous activation/
  const fonction = /^dossier_de_synchro\(\) \{[\s\S]*?^\}/m.exec(script())?.[0];
  assert.ok(fonction, 'la fonction dossier_de_synchro');
  const act = dossierTemporaire('dossier-de-synchro', { t });
  const r = spawnSync('bash', ['-c', `set -eu\nACT=$1; SYNCHRO_TRAVAIL=''\n${fonction}\ndossier_de_synchro; : > "$SYNCHRO_TRAVAIL/copie.db"; dossier_de_synchro; printf '%s' "$SYNCHRO_TRAVAIL"`, 'bash', act], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readdirSync(act).map((f) => join(act, f)), [r.stdout]);
  assert.equal(script().split('mktemp -d "$ACT/synchro.').length, 2, 'aucune autre création');
});

test('--synchro-galerie avec --reprendre, --correctif ou --synchro-fiches : usage (code 2)', { skip }, (t) => {
  const m = monde(t);
  mkdirSync(join(m.prod, 'activation'), { recursive: true });
  for (const autre of ['--reprendre', '--correctif', '--synchro-fiches']) assert.equal(m.lancer(['--synchro-galerie', autre]).code, 2, autre);
  assert.equal(m.docker(), '');
});

test('fin d’activation : rapport, puis galerie vers la production, fiches, galerie vers le dev, puis PASSEE ; un échec est dit sans rien arrêter (R450)', () => {
  const s = script();
  const rapport = s.lastIndexOf('ecrire_le_rapport passee');
  const reperes = ['if ! synchroniser_la_galerie "$DEV" "$PROD" production; then', 'if ! synchroniser_les_fiches; then', 'if ! synchroniser_la_galerie "$PROD" "$DEV" dev; then', 'dire "== PASSEE'];
  const places = reperes.map((x) => s.indexOf(x, rapport));
  assert.ok(rapport > 0 && places.every((p, i) => p > (i ? places[i - 1] : rapport)), places.join(' '));
  const fin = s.slice(places[0], places.at(-1));
  assert.equal(fin.split('sudo bash $PROD/activer.sh --synchro-galerie').length, 3, 'la commande de relance, à chaque sens');
  assert.doesNotMatch(fin, /\b(exit|retour_automatique|refuser|impossible|ecrire_le_rapport)\b/);
});
