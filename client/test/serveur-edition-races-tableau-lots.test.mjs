// Tableau en panneaux des dons d'une race, écrit par la voie générique d'un lot de changements (ecrire_inserer, ecrire_modifier, ecrire_supprimer : un lot
// de contenu qui ajoute des lignes et des cases sans passer par l'opération « modifier ») : chaque écriture refait le corps de la page de la race
// (« Nombre : N. » du tableau, lignes), comme le fait l'opération « modifier » d'une case. Aucune valeur de règle n'est lue : la race, ses colonnes et ses
// effectifs viennent de la base d'essai, les lignes ajoutées ont des rangs libres.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { appliquerUnLot } from '../serveur/edition.mjs';
import { cheminBase } from '../src/lib/donnees.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-races-tableau-lots');
const { chemin } = preparerBaseVivante({ regles: cheminBase({ sansExemples: false }), dossier: join(racine, 'db') });
const db = ouvrirBaseVivante(chemin);
const ligne = (sql, ...p) => db.prepare(sql).get(...p);
const lignes = (sql, ...p) => db.prepare(sql).all(...p);

const RACE = ligne('SELECT race_id FROM race_don_tableau_colonne GROUP BY race_id ORDER BY race_id LIMIT 1')?.race_id;
const colonnes = lignes('SELECT rang FROM race_don_tableau_colonne WHERE race_id = ? ORDER BY rang', RACE).map((c) => c.rang);
const SOURCE = 'essai';

/** Le nombre que le corps de la page annonce pour le tableau en panneaux (« Nombre : N. » suivi du tableau), et le nombre de lignes de la table. */
const nombreAnnonce = () => Number(/^Nombre : (\d+)\.\n\n\|/m.exec(ligne('SELECT corps_md FROM page WHERE id = ?', RACE).corps_md)?.[1]);
const nombreEnBase = () => ligne('SELECT count(*) AS n FROM race_don_tableau_ligne WHERE race_id = ?', RACE).n;
const lot = (travail) => appliquerUnLot(db, { titre: 'essai', nature: 'saisie', travail });

test('une race avec un tableau de dons et un corps d’accord avec lui au départ', () => {
  assert.ok(RACE, 'la base d’essai a une race avec un tableau de dons');
  assert.ok(colonnes.length > 0);
  assert.equal(nombreAnnonce(), nombreEnBase());
});

test('insérer une ligne et ses cases par un lot refait le corps de la race ; la modifier et la retirer aussi', () => {
  const rang = ligne('SELECT max(rang) AS m FROM race_don_tableau_ligne WHERE race_id = ?', RACE).m + 1;
  const avant = nombreEnBase();
  const valeurDeLaCase = (c) => `Valeur essai ${rang}-${c}`;

  lot((hote) => {
    hote.executer({ op: 'ecrire_inserer', table: 'race_don_tableau_ligne', valeurs: { race_id: RACE, rang, ethnie_id: null, origine: 'races', source_ref: SOURCE } });
    for (const c of colonnes) {
      hote.executer({ op: 'ecrire_inserer', table: 'race_don_tableau_cellule', valeurs: { race_id: RACE, ligne: rang, colonne: c, valeur: valeurDeLaCase(c), origine: 'races', source_ref: SOURCE } });
    }
  });
  assert.equal(nombreEnBase(), avant + 1);
  assert.equal(nombreAnnonce(), avant + 1, 'le corps annonce la ligne insérée');
  const corps = ligne('SELECT corps_md FROM page WHERE id = ?', RACE).corps_md;
  assert.ok(corps.includes(valeurDeLaCase(colonnes[0])), 'la ligne insérée est dans le tableau du corps');

  // modifier la sous-race de la ligne (colonne que le service d'édition ne connaît pas : voie générique) laisse le corps d'accord avec les tables
  lot((hote) => hote.executer({ op: 'ecrire_modifier', table: 'race_don_tableau_ligne', cle: { race_id: RACE, rang }, valeurs: { source_ref: `${SOURCE} 2` } }));
  assert.equal(nombreAnnonce(), nombreEnBase());

  // retirer les cases puis la ligne
  lot((hote) => {
    for (const c of colonnes) hote.executer({ op: 'ecrire_supprimer', table: 'race_don_tableau_cellule', cle: { race_id: RACE, ligne: rang, colonne: c } });
    hote.executer({ op: 'ecrire_supprimer', table: 'race_don_tableau_ligne', cle: { race_id: RACE, rang } });
  });
  assert.equal(nombreEnBase(), avant);
  assert.equal(nombreAnnonce(), avant, 'le corps ne cite plus la ligne retirée');
  assert.ok(!ligne('SELECT corps_md FROM page WHERE id = ?', RACE).corps_md.includes(valeurDeLaCase(colonnes[0])));
});
