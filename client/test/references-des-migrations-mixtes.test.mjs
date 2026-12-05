// Les fichiers de référence des migrations mixtes (data/references/, src/lib/references-des-migrations.mjs ; docs/chantier-base-de-dev.md, « Les lecteurs
// des migrations mixtes ») : ce que le service, le build et les outils lisent encore d'un registre de migration, sans texte de règle. Les registres sont
// sortis du dépôt (lot 12) : les références sont figées. Le test garde qu'elles sont là, bien formées, lues par leurs lecteurs, et qu'aucun code qui
// tourne ne lit un registre `data/migrations/*.json`.
//   node --test test/references-des-migrations-mixtes.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { registreDes0113, tableDesLiensDeLa0098 } from '../serveur/edition.mjs';
import { liensDuTexte } from '../src/lib/liens-en-mots-cles.mjs';
import { nomsDAvantDesMigrations } from '../src/lib/noms-d-avant-des-migrations.mjs';
import { REFERENCES } from '../src/lib/references-des-migrations.mjs';
import { evenementsDeLaMigration0121 } from '../../tools/chronologie/chronologie.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const lire = (chemin) => JSON.parse(readFileSync(join(RACINE, chemin), 'utf8'));

test('les références : chacune présente, du JSON avec son $commentaire, sans texte de règle ; le code qui tourne ne lit aucun registre data/migrations/*.json', () => {
  for (const chemin of Object.values(REFERENCES)) {
    assert.ok(existsSync(join(RACINE, chemin)), chemin);
    assert.match(lire(chemin).$commentaire, /Figé/, `${chemin} : d'où il est tiré et pourquoi il est figé`);
  }
  const ids = lire(REFERENCES.idsDesMotsCles);
  assert.ok(ids.ids.length > 0 && ids.ids.every(([ancien, id]) => typeof ancien === 'string' && Number.isInteger(id)));
  assert.equal(new Set(ids.ids.map(([ancien]) => ancien)).size, ids.ids.length, 'un ancien id une fois');
  assert.equal(ids.plancher, Math.max(...ids.ids.map(([, id]) => id)), 'le plancher est le plus grand id donné');
  assert.deepEqual([...registreDes0113()], ids.ids);
  const liens = lire(REFERENCES.liens);
  assert.ok(liens.motsCles.length > 0 && liens.motsCles.every((m) => m.id && m.libelle && Array.isArray(m.cles) && Array.isArray(m.adresses)));
  assert.ok(liens.remplacements.every((r) => !liensDuTexte(r.lien, { markdown: true }).length), 'seulement les textes simples balisés : les liens se lisent dans motsCles');
  assert.ok(tableDesLiensDeLa0098()?.parCle.size > 0);
  assert.ok(nomsDAvantDesMigrations().get('sort').size > 0);
  assert.ok(evenementsDeLaMigration0121().size > 0);
  // aucun lecteur en fonctionnement ne cite le chemin d'un registre de migration hors d'un commentaire
  const sources = [
    ...['client/serveur', 'client/src/lib', 'client/src/pages', 'client/src/components', 'tools/chronologie'].flatMap((d) => readdirSync(join(RACINE, d), { recursive: true })
      .filter((f) => /\.(mjs|ts|astro)$/.test(f)).map((f) => join(d, f))),
  ];
  // lib/references-des-migrations.mjs ne lit rien : il cite les registres dans le $commentaire des références qu'il calcule
  for (const fichier of sources.filter((f) => f !== join('client/src/lib', 'references-des-migrations.mjs'))) {
    const code = readFileSync(join(RACINE, fichier), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    assert.doesNotMatch(code, /data\/migrations\/\d{4}-[^'"`\s]*\.json/, `${fichier} lit un registre de migration`);
  }
});
