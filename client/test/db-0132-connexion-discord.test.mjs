// Migration data/migrations/0132-connexion-discord.sql (décision R310 ; feuille de route E7 : le compte local, `discord_id` NULL, se retire) : la table
// utilisateur reconstruite pour la connexion par Discord. discord_id obligatoire ; niveau, avatar_url, banniere_url, serveur_rejoint_le et
// derniere_connexion_le en dernier ; rien d'autre (R310 (5) : ni e-mail, ni jeton, ni rôles bruts). Migration de structure seule : la table est vide
// partout (aucune connexion avant ce lot) ; une ligne trouvée la fait échouer plutôt que de perdre un compte ou d'inventer ses valeurs.
// Le test lit la structure sur une base neuve du schéma, puis rejoue la migration sur une base neuve ramenée à la forme d'avant (celle de la 0011).
//   node --test test/db-0132-connexion-discord.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');

/** R310 (5) : ce que la table garde, dans l'ordre (les colonnes d'avant, puis les nouvelles en dernier). */
const COLONNES = ['id', 'discord_id', 'nom_affichage', 'cree_le', 'niveau', 'avatar_url', 'banniere_url', 'serveur_rejoint_le', 'derniere_connexion_le'];
const OBLIGATOIRES = ['id', 'discord_id', 'nom_affichage', 'cree_le', 'niveau', 'avatar_url', 'derniere_connexion_le'];
/** R310 (2) : les quatre niveaux. */
const NIVEAUX = ['observateur', 'joueur', 'mj', 'createur'];

const INSTANT = '2026-11-27T10:00:00Z';
const ligne = (x = {}) => ({
  id: 'u1', discord_id: '80351110224678912', nom_affichage: 'Essai', cree_le: INSTANT, niveau: 'joueur',
  avatar_url: 'https://cdn.discordapp.com/embed/avatars/0.png', banniere_url: null, serveur_rejoint_le: INSTANT, derniere_connexion_le: INSTANT, ...x,
});

/** Une base neuve du schéma (clés étrangères actives : aucune ligne citante n'est posée par les essais de contraintes). */
function baseNeuve() {
  const essai = new DatabaseSync(':memory:');
  essai.exec(SCHEMA);
  return essai;
}

function poser(db, l) {
  db.prepare(`INSERT INTO utilisateur (${COLONNES.join(', ')}) VALUES (${COLONNES.map(() => '?').join(', ')})`).run(...COLONNES.map((c) => l[c]));
}

const forme = (db) => db.prepare("SELECT name, type, \"notnull\" AS nn, dflt_value AS defaut, pk FROM pragma_table_info('utilisateur') ORDER BY cid").all().map((c) => ({ ...c }));

test('0132 (R310 (5)) : utilisateur garde exactement l’identifiant Discord, le nom, les images, les dates et le niveau — les nouvelles colonnes en dernier', () => {
  const db = baseNeuve();
  const colonnes = forme(db);
  // R357 (migration 0143) : `version_session` s'ajoute en dernier, obligatoire, 0 par défaut
  assert.deepEqual(colonnes.map((c) => c.name), [...COLONNES, 'version_session']);
  assert.deepEqual(colonnes.filter((c) => c.nn).map((c) => c.name), [...OBLIGATOIRES, 'version_session'], 'obligatoires : tout sauf la bannière et la date d’arrivée');
  assert.ok(colonnes.filter((c) => c.name !== 'version_session').every((c) => c.defaut === null), 'aucune valeur par défaut : le service écrit chaque colonne (sauf la version de session)');
  assert.equal(colonnes.find((c) => c.name === 'version_session').defaut, '0');
  db.close();
});

test('0132 (E7, R310) : discord_id obligatoire, unique, en chiffres — plus de compte local', () => {
  const db = baseNeuve();
  assert.doesNotThrow(() => poser(db, ligne()));
  assert.throws(() => poser(db, ligne({ id: 'u2', discord_id: null })), /NOT NULL/, 'compte local refusé');
  for (const discord of ['', '8035abc', ' 80351110224678912', '-1']) assert.throws(() => poser(db, ligne({ id: 'u2', discord_id: discord })), /CHECK/, discord);
  assert.throws(() => poser(db, ligne({ id: 'u2' })), /UNIQUE/, 'un identifiant Discord, un compte');
  db.close();
});

test('0132 (R310 (2)) : niveau parmi les quatre, jamais absent', () => {
  const db = baseNeuve();
  NIVEAUX.forEach((niveau, i) => assert.doesNotThrow(() => poser(db, ligne({ id: `n${i}`, discord_id: String(1000 + i), niveau })), niveau));
  for (const niveau of ['admin', 'Joueur', 'touriste', '']) assert.throws(() => poser(db, ligne({ niveau })), /CHECK/, niveau);
  assert.throws(() => poser(db, ligne({ niveau: null })), /NOT NULL/);
  db.close();
});

test('0132 (R310 (5)) : avatar et bannière sont des adresses complètes du CDN de Discord ; la bannière peut manquer, l’avatar jamais', () => {
  const db = baseNeuve();
  assert.doesNotThrow(() => poser(db, ligne({ banniere_url: 'https://cdn.discordapp.com/banners/80351110224678912/a_1.gif' })));
  db.exec('DELETE FROM utilisateur');
  for (const mauvaise of ['http://cdn.discordapp.com/embed/avatars/0.png', 'https://cdn.discordapp.com/', 'https://exemple.org/a.png', 'avatars/1/2.png', '']) {
    assert.throws(() => poser(db, ligne({ avatar_url: mauvaise })), /CHECK/, `avatar ${mauvaise}`);
    assert.throws(() => poser(db, ligne({ banniere_url: mauvaise })), /CHECK/, `bannière ${mauvaise}`);
  }
  assert.throws(() => poser(db, ligne({ avatar_url: null })), /NOT NULL/);
  db.close();
});

test('0132 : dates ISO 8601 UTC à la seconde ; l’arrivée sur le serveur peut manquer, la dernière connexion jamais', () => {
  const db = baseNeuve();
  assert.doesNotThrow(() => poser(db, ligne({ serveur_rejoint_le: null })));
  db.exec('DELETE FROM utilisateur');
  for (const date of ['2026-11-27T10:00:00.123Z', '2026-11-27T10:00:00+00:00', '2026-11-27 10:00:00', '2026-11-27']) {
    assert.throws(() => poser(db, ligne({ serveur_rejoint_le: date })), /CHECK/, `arrivée ${date}`);
    assert.throws(() => poser(db, ligne({ derniere_connexion_le: date })), /CHECK/, `connexion ${date}`);
  }
  assert.throws(() => poser(db, ligne({ derniere_connexion_le: null })), /NOT NULL/);
  db.close();
});
