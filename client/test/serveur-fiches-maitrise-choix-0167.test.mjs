// Migration 0167 (chantier 9, PR 3 ; constat C4) : la source d'un choix de maîtrise d'arme (`maitrise_choix[].source` du JSON de la fiche : l'id du don, ou
// « <classe>#maitrise-arme:<rang> ») est rangée en colonnes typées (capacite_id, ou classe_id + classe_rang, sans clé étrangère), et le JSON ne change pas :
//   - une fiche enregistrée puis relue rend la même liste `maitrise_choix`, convertie à l'écriture, lue par la vue v_personnage_maitrise_choix ;
//   - une fiche qui se réenregistre telle quelle garde sa version ; une source vide est refusée (400) avec un message qui la nomme ;
//   - la reconstruction de la base vivante depuis une base d'avant (source en texte) convertit chaque ligne comme la migration, sans en perdre.
// Base d'essai mécanique : la base d'import des règles, des fiches d'essai ; aucune valeur de règle n'est figée (les familles et les sources sont choisies dans l'état courant).
//   node --test test/serveur-fiches-maitrise-choix-0167.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { ErreurFiche, enregistrerFiche, lireFiche } from '../serveur/fiches.mjs';
import { colonnesDeLaSourceDeMaitrise, ficheVide, sourceDeMaitrise } from '../src/lib/fiche-format.mjs';
import { cheminDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('fiches-maitrise-choix-0167');
const REGLES = cheminDImport();
const q = (db, sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));

test('colonnesDeLaSourceDeMaitrise : un don, ou une ligne de classe (classe + rang) ; une source qui ne se lit pas comme une ligne de classe est un don', () => {
  assert.deepEqual(colonnesDeLaSourceDeMaitrise('capacites/x'), { capacite_id: 'capacites/x' });
  assert.deepEqual(colonnesDeLaSourceDeMaitrise('classes/y#maitrise-arme:3'), { classe_id: 'classes/y', classe_rang: 3 });
  assert.deepEqual(colonnesDeLaSourceDeMaitrise('classes/y#maitrise-arme:0'), { capacite_id: 'classes/y#maitrise-arme:0' }, 'rang 0 : pas une ligne de classe');
  assert.deepEqual(colonnesDeLaSourceDeMaitrise('classes/y#maitrise-arme:x'), { capacite_id: 'classes/y#maitrise-arme:x' });
  assert.equal(colonnesDeLaSourceDeMaitrise(''), null);
  assert.equal(colonnesDeLaSourceDeMaitrise(undefined), null);
  for (const s of ['capacites/x', 'classes/y#maitrise-arme:3']) assert.equal(sourceDeMaitrise(colonnesDeLaSourceDeMaitrise(s)), s, 'l’inverse');
});

test('une fiche enregistrée puis relue rend le même JSON (source d’un don, source d’une ligne de classe), rangé en colonnes typées ; réenregistrée telle quelle, elle garde sa version', () => {
  const { chemin } = preparerBaseVivante({ regles: REGLES, dossier: join(racine, 'json') });
  const db = ouvrirBaseVivante(chemin);
  try {
    const classe = q(db, "SELECT classe_id, classe_rang FROM maitrise_arme_part WHERE classe_id IS NOT NULL AND genre = 'choix' ORDER BY classe_id, classe_rang LIMIT 1")[0];
    const don = q(db, "SELECT capacite_id FROM maitrise_arme_part WHERE capacite_id IS NOT NULL AND genre = 'choix' ORDER BY capacite_id LIMIT 1")[0].capacite_id;
    const famille = q(db, 'SELECT id FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre LIMIT 2').map((f) => f.id);
    const maitrise_choix = [
      { source: `${classe.classe_id}#maitrise-arme:${classe.classe_rang}`, rang: 1, arme_famille_id: famille[0] },
      { source: don, rang: 1, arme_famille_id: famille[1] },
    ];
    const cree = enregistrerFiche(db, { ...ficheVide(`Maîtrise 0167 ${process.pid}`), maitrise_choix });
    const id = cree.personnage.id;
    const relue = lireFiche(db, id);
    assert.deepEqual([...relue.maitrise_choix].sort((a, b) => (a.source < b.source ? -1 : 1)), [...maitrise_choix].sort((a, b) => (a.source < b.source ? -1 : 1)), 'le JSON ne change pas');
    assert.deepEqual(q(db, 'SELECT capacite_id, classe_id, classe_rang, rang, arme_famille_id FROM personnage_maitrise_choix WHERE personnage_id = ? ORDER BY classe_id NULLS LAST', id),
      [{ capacite_id: null, classe_id: classe.classe_id, classe_rang: classe.classe_rang, rang: 1, arme_famille_id: famille[0] },
        { capacite_id: don, classe_id: null, classe_rang: null, rang: 1, arme_famille_id: famille[1] }]);
    assert.deepEqual(q(db, 'SELECT source FROM v_personnage_maitrise_choix WHERE personnage_id = ? ORDER BY source', id).map((l) => l.source), maitrise_choix.map((l) => l.source).sort());
    // réenregistrée telle quelle : même contenu, même version (l'ordre de lecture est total : rang, source)
    const encore = enregistrerFiche(db, { ...relue }, { id, maintenant: new Date(Date.now() + 1000) });
    assert.deepEqual(encore.personnage.maitrise_choix, relue.maitrise_choix);
    const courante = encore.personnage;
    // une source vide ou absente : refusée, avec le champ nommé, rien n'est écrit
    for (const mauvais of [{ rang: 1, arme_famille_id: famille[0] }, { source: '', rang: 1, arme_famille_id: famille[0] }]) {
      assert.throws(() => enregistrerFiche(db, { ...courante, maitrise_choix: [mauvais] }, { id }), (e) => e instanceof ErreurFiche && e.statut === 400 && /maitrise_choix\[0\] : « source » est obligatoire/.test(JSON.stringify(e.details)));
    }
    assert.equal(lireFiche(db, id).maitrise_choix.length, 2, 'la fiche est inchangée');
    // le champ du JSON est `source` : les colonnes de la table ne sont pas acceptées à sa place
    assert.throws(() => enregistrerFiche(db, { ...courante, maitrise_choix: [{ capacite_id: don, rang: 1, arme_famille_id: famille[0] }] }, { id }), ErreurFiche);
  } finally {
    db.close();
  }
});

test('la reconstruction de la base vivante depuis une base d’avant la 0167 (source en texte) convertit chaque choix comme la migration, sans en perdre', () => {
  const dossier = join(racine, 'reconstruction');
  const { chemin: vivante } = preparerBaseVivante({ regles: REGLES, dossier: join(dossier, 'db') });
  const avant = new DatabaseSync(vivante);
  const classe = avant.prepare("SELECT classe_id, classe_rang FROM maitrise_arme_part WHERE classe_id IS NOT NULL AND genre = 'choix' ORDER BY classe_id, classe_rang LIMIT 1").get();
  const don = avant.prepare("SELECT capacite_id FROM maitrise_arme_part WHERE capacite_id IS NOT NULL AND genre = 'choix' ORDER BY capacite_id LIMIT 1").get().capacite_id;
  const [f1, f2, f3] = avant.prepare('SELECT id FROM arme_famille WHERE maitrisable = 1 ORDER BY ordre LIMIT 3').all().map((f) => f.id);
  const SOURCES = [[`${classe.classe_id}#maitrise-arme:${classe.classe_rang}`, 1, f1], [`${classe.classe_id}#maitrise-arme:${classe.classe_rang}`, 2, f2], [don, 1, f3], ['source-ancienne-sans-parent', 1, f1]];
  // la base « d'avant » : personnage_maitrise_choix à sa structure d'avant la 0167 (`source`, clé (personnage_id, source, rang)), sans les vues qui la lisent
  avant.exec(`DROP VIEW v_personnage_controle; DROP VIEW v_personnage_maitrise_arme; DROP VIEW v_personnage_maitrise_part; DROP VIEW v_personnage_maitrise_choix;
    DROP TABLE personnage_maitrise_choix;
    CREATE TABLE personnage_maitrise_choix (
      personnage_id TEXT NOT NULL REFERENCES personnage(id) ON DELETE CASCADE, source TEXT NOT NULL CHECK (length(source) > 0), rang INTEGER NOT NULL CHECK (rang >= 1),
      arme_famille_id TEXT NOT NULL REFERENCES arme_famille(id), PRIMARY KEY (personnage_id, source, rang)
    ) STRICT, WITHOUT ROWID;`);
  const COMMUNE = { visibilite: 'tous', mode_classe: 'mono', xp: 0, alignement_loyal: 0, alignement_chaotique: 0, alignement_bon: 0, alignement_mauvais: 0,
    bourse_pp: 0, bourse_ro: 0, bourse_rf: 0, ambidextrie: 0, cree_le: '2026-10-10T12:00:00Z', modifie_le: '2026-10-10T12:00:00Z', nature: 'pretire' };
  const colonnes = Object.keys({ ...COMMUNE, id: 1, nom: 1, notes: 1 });
  avant.prepare(`INSERT INTO personnage (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`).run(...Object.values({ ...COMMUNE, id: 'm-0167', nom: 'Prétiré 0167', notes: 'Note.' }));
  for (const [source, rang, famille] of SOURCES) avant.prepare('INSERT INTO personnage_maitrise_choix (personnage_id, source, rang, arme_famille_id) VALUES (?, ?, ?, ?)').run('m-0167', source, rang, famille);
  avant.close();

  const livraison = join(dossier, 'livraison.db');
  copyFileSync(REGLES, livraison);
  const l = new DatabaseSync(livraison, { enableForeignKeyConstraints: false });
  l.exec("UPDATE race SET nom = 'Humain (livraison)' WHERE id = 'races/humain'");
  l.close();
  const r = preparerBaseVivante({ regles: livraison, dossier: join(dossier, 'db'), instant: new Date('2026-12-17T09:00:00Z') });
  assert.equal(r.refaite, true);

  const apres = new DatabaseSync(vivante, { readOnly: true });
  try {
    assert.deepEqual(q(apres, 'SELECT capacite_id, classe_id, classe_rang, rang, arme_famille_id FROM personnage_maitrise_choix WHERE personnage_id = ? ORDER BY classe_id NULLS LAST, capacite_id, rang', 'm-0167'),
      [{ capacite_id: null, classe_id: classe.classe_id, classe_rang: classe.classe_rang, rang: 1, arme_famille_id: f1 },
        { capacite_id: null, classe_id: classe.classe_id, classe_rang: classe.classe_rang, rang: 2, arme_famille_id: f2 },
        { capacite_id: don, classe_id: null, classe_rang: null, rang: 1, arme_famille_id: f3 },
        { capacite_id: 'source-ancienne-sans-parent', classe_id: null, classe_rang: null, rang: 1, arme_famille_id: f1 }],
      'chaque ligne est convertie ; une source qui ne se lit pas comme une ligne de classe est un don, jamais écartée');
    assert.deepEqual(q(apres, 'SELECT source, rang, arme_famille_id FROM v_personnage_maitrise_choix WHERE personnage_id = ? ORDER BY source, rang', 'm-0167'),
      [...SOURCES].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1])).map(([source, rang, arme_famille_id]) => ({ source, rang, arme_famille_id })), 'la vue redonne les sources écrites d’avant');
  } finally {
    apres.close();
  }
});
