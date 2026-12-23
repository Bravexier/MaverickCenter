// Le vocabulaire des mots-clés côté outils Python (tools/db/maverick.py#vocabulaire_des_mots_cles, libelle_protege) se lit dans une base SQLite (un extrait du
// site de dev) comme dans un export SQL de la table mot_cle. Lot 12 : `data/rows` et `tools/db/exporter.py` n'existent plus, l'extrait est le seul vocabulaire ;
// les importeurs de tools/sheets (`--vocabulaire`) et codex.py le donnent à ces fonctions. Les cas : l'écriture d'un mot-clé (son libellé, sa clé s'il a des
// homonymes), la même lecture par la base et par l'export, un chemin absent (vide).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const outils = fileURLToPath(new URL('../../tools/db/', import.meta.url));
const sansPython = spawnSync('python3', ['--version']).error ? 'python3 absent' : false;

// [id, nom (celui de l'élément : le repère), clé] : « Alpha » mène à lui par son libellé ; les deux « Beta » sont des homonymes, leur écriture est leur clé
const MOTS = [[1, 'Alpha', 'alpha'], [2, 'Beta', 'beta-a'], [3, 'Beta', 'beta-b']];

test('maverick.py#vocabulaire_des_mots_cles : une base SQLite et un export SQL donnent le même vocabulaire, un chemin absent un vocabulaire vide', { skip: sansPython }, (t) => {
  const dossier = dossierTemporaire('mots-cles-vocabulaire-base-', { t });
  const p = spawnSync('python3', ['-X', 'utf8', '-I', '-'], { encoding: 'utf8', input: `
import json, os, re, sqlite3, sys
sys.path.insert(0, ${JSON.stringify(outils)})
sys.dont_write_bytecode = True
import maverick as T
dossier = ${JSON.stringify(dossier)}
mots = ${JSON.stringify(MOTS)}
schema = open(T.SCHEMA, encoding='utf-8').read()
creations = [re.search(r'CREATE TABLE ' + table + r' \\([\\s\\S]*?\\) STRICT;', schema).group(0) for table in ('mot_cle', 'repere')]
sql = lambda s: "'" + str(s).replace("'", "''") + "'"
inserts_mots = ''.join('INSERT INTO mot_cle (id, cle, categorie_id) VALUES (%d, %s, 1);\\n' % (i, sql(c)) for i, _, c in mots)
inserts_reperes = ''.join('INSERT INTO repere (mot_cle_id, nom) VALUES (%d, %s);\\n' % (i, sql(n)) for i, n, _ in mots)
# l'export : mot_cle.sql et son repere.sql voisin ; la base : le même contenu dans un fichier SQLite
open(os.path.join(dossier, 'mot_cle.sql'), 'w', encoding='utf-8').write(inserts_mots)
open(os.path.join(dossier, 'repere.sql'), 'w', encoding='utf-8').write(inserts_reperes)
base = os.path.join(dossier, 'extrait.db')
db = sqlite3.connect(base)
for creation in creations:
    db.execute(creation)
db.executescript(inserts_mots + inserts_reperes)
db.commit()
db.close()
par_export = T.vocabulaire_des_mots_cles(os.path.join(dossier, 'mot_cle.sql'))
par_base = T.vocabulaire_des_mots_cles(base)
absent = T.vocabulaire_des_mots_cles(os.path.join(dossier, 'absent.db'))
print(json.dumps({'export': par_export, 'base': par_base, 'absent': absent, 'est_une_base': [T._est_une_base(base), T._est_une_base(os.path.join(dossier, 'mot_cle.sql'))]}))
` });
  assert.equal(p.status, 0, p.stderr);
  const r = JSON.parse(p.stdout);
  assert.deepEqual(r.base, r.export, 'la base et l’export disent le même vocabulaire');
  assert.deepEqual(r.base, { 1: ['alpha', 'Alpha'], 2: ['beta-a', 'beta-a'], 3: ['beta-b', 'beta-b'] }, 'le libellé s’il mène au mot-clé, sa clé sinon (homonymes)');
  assert.deepEqual(r.absent, {});
  assert.deepEqual(r.est_une_base, [true, false]);
});
