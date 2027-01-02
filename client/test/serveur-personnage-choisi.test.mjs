// Le personnage que lance /roll (serveur/personnage-choisi.mjs ; décision R526) : seuls les siens, un choix par compte, la propriété vérifiée à l'écriture et à la
// lecture, les cascades, et une base sans la table. Schéma de data/schema.sql, sans contenu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { enregistrerFiche } from '../serveur/fiches.mjs';
import { choisirPersonnage, compteDuDiscord, personnageChoisi, personnageDuJet, personnagesDuCompte } from '../serveur/personnage-choisi.mjs';
import { effacerLeCompte } from '../serveur/utilisateurs.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

function monde(t) {
  const dossier = dossierTemporaire('personnage-choisi', { t });
  const regles = join(dossier, 'maverick.db');
  const schema = new DatabaseSync(regles);
  schema.exec(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
  schema.close();
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles, dossier: join(dossier, 'db') }).chemin);
  t.after(() => db.close());
  const alice = poserUnCompte(db, 'u-a', 'Alice');
  poserUnCompte(db, 'u-b', 'Bob');
  const fiche = (nom, proprietaire = null, visibilite = 'tous') => {
    const id = enregistrerFiche(db, { nom }).personnage.id;
    if (proprietaire) db.prepare("UPDATE personnage SET nature = 'joueur', proprietaire_id = ?, visibilite = ? WHERE id = ?").run(proprietaire, visibilite, id);
    return id;
  };
  return { db, alice, fiche };
}

test('R526 : seulement ses propres personnages, par ordre alphabétique ; ni prétiré, ni fiche visible d’un autre, ni fiche détachée', (t) => {
  const { db, alice, fiche } = monde(t);
  const z = fiche('Zoé', 'u-a', 'privee');
  const a = fiche('Aria', 'u-a');
  const autre = fiche('Brume', 'u-b', 'tous');
  const pretire = fiche('Prétiré');
  const detachee = fiche('Partie', 'u-a');
  db.prepare("UPDATE personnage SET nature = 'detachee', proprietaire_id = NULL WHERE id = ?").run(detachee);
  assert.deepEqual(personnagesDuCompte(db, 'u-a').map((p) => p.id), [a, z]);
  for (const id of [autre, pretire, detachee, 'inconnu', undefined]) assert.equal(choisirPersonnage(db, 'u-a', id ?? null), false, String(id));
  assert.equal(personnageChoisi(db, 'u-a'), null);
  assert.deepEqual(compteDuDiscord(db, alice.discord_id), { id: 'u-a', niveau: 'joueur' });
  assert.equal(compteDuDiscord(db, '999999999999999999'), null);
});

test('R526 : un choix par compte, celui de l’autre intact ; la propriété revérifiée à la lecture ; l’unique sans choix ; cascades', (t) => {
  const { db, fiche } = monde(t);
  const a1 = fiche('Un', 'u-a');
  assert.equal(personnageDuJet(db, 'u-a', personnagesDuCompte(db, 'u-a')), a1, 'un seul personnage : pas besoin de choisir');
  const a2 = fiche('Deux', 'u-a');
  const b1 = fiche('Trois', 'u-b');
  assert.equal(personnageDuJet(db, 'u-a', personnagesDuCompte(db, 'u-a')), null);
  assert.equal(choisirPersonnage(db, 'u-b', b1), true);
  assert.equal(choisirPersonnage(db, 'u-a', a1), true);
  assert.equal(choisirPersonnage(db, 'u-a', a2), true);
  assert.equal(personnageChoisi(db, 'u-a'), a2);
  assert.equal(personnageChoisi(db, 'u-b'), b1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_choisi').get().n, 2);
  db.prepare("UPDATE personnage SET proprietaire_id = 'u-b' WHERE id = ?").run(a2);
  assert.equal(personnageChoisi(db, 'u-a'), null, 'la fiche rangée à un autre compte ne se lance plus');
  db.prepare('DELETE FROM personnage WHERE id = ?').run(b1);
  assert.equal(personnageChoisi(db, 'u-b'), null);
  choisirPersonnage(db, 'u-a', a1);
  effacerLeCompte(db, db.prepare('SELECT discord_id FROM utilisateur WHERE id = ?').get('u-a').discord_id);
  assert.equal(db.prepare('SELECT count(*) AS n FROM personnage_choisi').get().n, 0);
});

test('R526 : une base restée à un ancien schéma (sans la table) ne casse rien', (t) => {
  const { db, fiche } = monde(t);
  const a = fiche('Un', 'u-a');
  db.exec('DROP TABLE personnage_choisi');
  assert.equal(personnageChoisi(db, 'u-a'), null);
  assert.equal(choisirPersonnage(db, 'u-a', a), false);
  assert.equal(personnageDuJet(db, 'u-a', personnagesDuCompte(db, 'u-a')), a);
});
