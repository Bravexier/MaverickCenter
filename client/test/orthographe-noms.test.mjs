// Migration 0006-orthographe-noms : les « noms à trancher » de 0003 et 0005, corrigés selon la décision du propriétaire (sens le plus probable ;
// pour un nom propre écrit de plusieurs façons, la graphie majoritaire). Le registre `data/migrations/0006-orthographe-noms.json` donne chaque
// renommage (cellule, avant, après, nombre, nature, raison) et chaque clé de nom recalculée. Ces tests vérifient qu'un nom corrigé l'est partout,
// que sa clé suit, que les identifiants ne bougent pas (une page renommée garde son adresse) et que rien d'autre n'est touché.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { liensDesPages } from './aide-liens-des-pages.mjs';
import { texteDImport } from './aide-base-d-import.mjs';

const db = ouvrirBase({ sansExemples: false });

// tables dont l'id était « préfixe || nom_cle » jusqu'à 0006 : l'id garde la clé du nom d'origine
const IDS_GELES = { sort: '#sort:', classe: 'classes/', invocation: 'bestiaire/', invocation_capacite_commune: '#commune:', creature: 'bestiaire/', creature_attaque: '#attaque:', creature_capacite: '#capacite:' };

test('schéma : plus aucune table ne dérive son id du nom (identifiants gelés), et toutes les cibles [[…]] se résolvent', () => {
  for (const t of Object.keys(IDS_GELES)) {
    const def = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(t).sql.replace(/--[^\n]*/g, '');
    assert.doesNotMatch(def, /CHECK\s*\(\s*id\s*=.*nom_cle/s, `${t} : l'id est encore contraint par le nom`);
  }
  // les liens relus dans les textes (la table `lien` est retirée : 0139) : tous résolus
  assert.deepEqual([...new Set(liensDesPages(db).map((l) => l.etat))], ['resolu']);
});

test('noms gardés tels quels, par décision : graphie majoritaire, mot existant ou trace de la source', () => {
  assert.equal(db.prepare("SELECT nom FROM classe WHERE id = 'classes/ocultomancien'").get().nom, 'Ocultomancien', 'graphie majoritaire (48 contre 3)');
  // les noms des sorts sont modifiables sur le site de dev (source de ce qu'il modifie) : gardés à l'import, lus par leur identifiant (figé)
  assert.equal(texteDImport('sort', { id: 'magies/magie-du-sang#sort:renfermement' }, 'nom'), 'Renfermement', '« renfermement » existe : nom gardé');
  assert.equal(texteDImport('sort', { id: 'magies/magie-de-la-lumiere#sort:explosion-glorifique' }, 'nom'), 'Explosion glorifique', '« glorifique » existe (vieilli) : nom gardé');
  assert.deepEqual(db.prepare("SELECT nom FROM dieu WHERE id IN ('seraphe', 'seraphin') ORDER BY id").all().map((d) => d.nom), ['Séraphe', 'Séraphin'], 'deux dieux distincts');
  assert.equal(db.prepare("SELECT count(*) AS n FROM ethnie WHERE race_brut = 'Felfle'").get().n, 3, 'colonne « Race » de l’onglet citée telle quelle');
  // le sort cité par la momie, gardé tel quel à l'import, est tranché depuis (« Vieillissement », décision R471 (2)) : le site l'écrit
  assert.equal(texteDImport('creature_capacite_sort', { capacite_id: 'bestiaire/momie#capacite:sort-supplementaire:npm5', rang: 2 }, 'sort_nom_brut'), 'Veilliessement');
  // le nom de l'invocation est corrigé, l'onglet du classeur garde le sien dans les sources
  assert.equal(db.prepare("SELECT nom FROM invocation WHERE id = 'bestiaire/marionette-de-lombre'").get().nom, "Marionnette de l'ombre");
  assert.ok(db.prepare("SELECT 1 FROM source WHERE texte LIKE '%onglet « Marionette de lombre »%'").get());
});
