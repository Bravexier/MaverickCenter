// La redirection d'une page supprimée par un lot (décision R316 ; `ancrage: { redirige_vers }` sur la suppression d'une `page` ; serveur/edition-adresses.mjs#rediriger) :
// l'adresse de la page supprimée et celles qu'elle avait quittées mènent à la page vivante visée ; rejouable (journal) et annulable avec le lot ; refus si la cible
// n'existe pas, est supprimée par le même lot ou est la page elle-même ; aucune autre écriture de `page_ancienne_adresse` par un lot ne s'ouvre. Noms inventés.
//   node --test test/serveur-edition-lots-redirection.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { rejouerLeJournal } from '../serveur/edition.mjs';
import { annuler } from '../serveur/edition-lots.mjs';
import { controlerLeLot } from '../src/lib/lot-de-changements.mjs';
import { chargerJournal, journalExporte } from './aide-journal.mjs';
import { adresseDesRegles, idDesRegles, nom, outilsDesCas, photo, refusDuDepot } from './aide-adresses-lots.mjs';
import { poserPageLisible } from './aide-ancrage.mjs';
import { normalize } from '../src/lib/text.mjs';

const { cas, deposerDirect, renommerSurLeSite } = outilsDesCas('edition-lots-redirection');
const ligne = (db, id) => ({ ...db.prepare('SELECT * FROM page WHERE id = ?').get(id) });
const supprimer = (db, id, vers) => ({ table: 'page', cle: { id }, operation: 'supprimer', avant: ligne(db, id), ...(vers ? { ancrage: { redirige_vers: vers } } : {}) });
const monde = (db) => ({ a: poserPageLisible(db, idDesRegles(nom('a')), nom('a')), b: poserPageLisible(db, idDesRegles(nom('b')), nom('b')) });
const anciennes = (db) => photo(db).anciennes;

test('R316 : un lot qui supprime une page la redirige vers une page vivante (adresse d’aujourd’hui et anciennes adresses) ; annulé, tout revient ; rejoué, mêmes adresses', () => cas(monde,
  async (m) => {
    const { a, b } = m.monde;
    renommerSurLeSite(m, a, nom('a2')); // une ancienne adresse à emmener
    const ancienne = `regles/${normalize(nom('a'))}/`;
    const actuelle = adresseDesRegles(nom('a2')).slice(1);
    const avant = photo(m.db);
    assert.deepEqual(anciennes(m.db), [{ adresse: ancienne, page_id: a }]);

    const lot = await deposerDirect(m, [supprimer(m.db, a, b)]);
    assert.equal(lot.etat, 'applique', JSON.stringify(lot.refus ?? null));
    assert.equal(m.db.prepare('SELECT 1 FROM page WHERE id = ?').get(a), undefined);
    assert.deepEqual(anciennes(m.db), [{ adresse: actuelle, page_id: b }, { adresse: ancienne, page_id: b }].sort((x, y) => x.adresse.localeCompare(y.adresse)));

    // le journal rejoué sur la base de départ donne les mêmes adresses
    const neuve = ouvrirBaseVivante(m.depart);
    try {
      neuve.exec('PRAGMA foreign_keys = OFF');
      neuve.exec('BEGIN');
      chargerJournal(neuve, journalExporte(m.db));
      const bilan = rejouerLeJournal(neuve, {});
      neuve.exec('COMMIT');
      assert.equal(bilan.conflits, 0, JSON.stringify(bilan).slice(0, 2000));
      assert.deepEqual(photo(neuve), photo(m.db));
    } finally {
      neuve.close();
    }

    annuler(m.db, lot.id, {});
    assert.deepEqual(photo(m.db), avant, 'les anciennes adresses reviennent à leur page');
    assert.ok(m.db.prepare('SELECT 1 FROM page WHERE id = ?').get(a), 'la page revient');
  },
));

test('R316 : refus d’une redirection vers une page inconnue ou que le même lot supprime ; une suppression sans redirection retire les anciennes adresses', () => cas(monde,
  async (m) => {
    const { a, b } = m.monde;
    renommerSurLeSite(m, a, nom('a2'));
    const avant = photo(m.db);
    const inconnue = await refusDuDepot(deposerDirect(m, [supprimer(m.db, a, idDesRegles(nom('absente')))]));
    assert.ok(inconnue.details.motifs.some((x) => /autre page vivante/.test(x)), JSON.stringify(inconnue.details.motifs));
    await assert.rejects(deposerDirect(m, [supprimer(m.db, a, b), supprimer(m.db, b)]), /cible de la redirection/);
    assert.deepEqual(photo(m.db), avant, 'rien n’est écrit');

    const sans = await deposerDirect(m, [supprimer(m.db, a)]);
    assert.equal(sans.etat, 'applique');
    assert.deepEqual(anciennes(m.db), [], 'sans redirection, les anciennes adresses partent avec la page');
  },
));

test('R316 : l’ancrage de redirection ne se pose que sur la suppression d’une page, sans autre clé', () => {
  const op = (o) => ({ format: 'maverick-lot/1', titre: 't', nature: 'decision', decision: 'R316', operations: [o] });
  const structure = (t) => (t === 'page' ? { colonnes: ['id', 'titre'], cle: ['id'] } : null);
  const faute = (o) => controlerLeLot(op(o), { structure, tablesEdition: new Set(['page']), ouvertHorsEdition: true }).erreurs.map((e) => e.message).join(' | ');
  assert.match(faute({ table: 'page', cle: { id: 'guide/x' }, operation: 'supprimer', avant: { id: 'guide/x', titre: 'X' }, ancrage: { redirige_vers: 'guide/x' } }), /elle-même/);
  assert.match(faute({ table: 'page', cle: { id: 'guide/x' }, operation: 'supprimer', avant: { id: 'guide/x', titre: 'X' }, ancrage: { redirige_vers: 'guide/y', autre: 1 } }), /redirige_vers/);
  assert.match(faute({ table: 'page', cle: { id: 'guide/x' }, operation: 'modifier', avant: { titre: 'X' }, apres: { titre: 'Y' }, ancrage: { redirige_vers: 'guide/y' } }), /ancrage/);
});
