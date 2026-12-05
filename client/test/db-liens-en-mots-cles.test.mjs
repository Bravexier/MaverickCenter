// Migration data/migrations/0098-liens-en-mots-cles.sql (générée par scripts/liens-en-mots-cles.mjs ; réponses du propriétaire du 2026-11-06 : `mot_cle`
// gagne `couleur` et `url`, « NULL par défaut, ajoutées en dernier », « URL interne seulement » ; les [[…]] et les liens Markdown internes [texte](/…)
// deviennent des balises, un mot-clé par page visée, libellé = titre de la page, sans définition ; « il ne faut pas de changement par rapport à avant en
// terme de résultat. Tu feras donc en sorte que le mot clé reprenne la couleur de la page d'avant » ; « Un mot-clé par page colorée » ; une route sans
// page a le libellé de son menu ; un mot-clé existant de même écriture : « Le mot-clé existant prend l'URL » ; homonymes race/classe : « La race garde
// le nom » ; « Fusionner dans l'existant » : « Pour chaque paire, le mot-clé existant prend l'URL de la page, comme Bouclier et Ceinture, et les liens
// convertis le visent. Le texte affiché reste le même, et le mot-clé nouveau n'est pas créé. ») et la conversion pure lib/liens-en-mots-cles.mjs.
// Lecture seule de la base construite ; les contraintes se vérifient sur une base en mémoire faite de data/schema.sql. Le site de dev est la source de
// ce qu'il modifie (tests-conventions) : ce que la migration a écrit ne se compare qu'aux lignes qu'aucun lot rapatrié après elle (absent de
// fixtures/lots-avant-0098.json) n'a retouchées ; l'état courant se contrôle par des invariants (aucun lien hors exemples et codes, formes canoniques,
// couleurs de la palette).
//   node --test test/db-liens-en-mots-cles.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { corpsDeMetier } from '../src/lib/corps-metiers.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { convertirLesLiens, liensDuTexte, tableDeConversion } from '../src/lib/liens-en-mots-cles.mjs';
import { motsClesDeLaBase, textesDeLaBase } from '../src/lib/mots-cles-db.mjs';

const db = ouvrirBase({ sansExemples: false });
const SCHEMA = readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8');
const LOTS_AVANT_0098 = new Set(JSON.parse(readFileSync(new URL('./fixtures/lots-avant-0098.json', import.meta.url), 'utf8')).lots);
// les lignes retouchées par un lot rapatrié après la 0098 : « table|clé JSON »
const retouchees = new Set(historiqueSite(db).entrees.filter((e) => !LOTS_AVANT_0098.has(e.lot)).map((e) => `${e.table}|${e.texte}`));
const intacte = (table, cle) => !retouchees.has(`${table}|${JSON.stringify(cle)}`);
const texte = (table, colonne, id) => db.prepare(`SELECT "${colonne}" AS v FROM "${table}" WHERE id = ?`).get(id)?.v;
const pageExemple = new Set(db.prepare("SELECT id FROM page WHERE statut = 'example'").all().map((p) => p.id));
const LIENS_GARDES = ['/#lien-discord'];

test('0098, puis 0136 : la couleur et l’adresse de la 0098 ont quitté mot_cle pour l’élément du mot-clé (repère : couleur, adresse ; page : couleur) ; v_mot_cle rend la couleur', () => {
  // la migration 0136 (chantier 4, « le retrait des colonnes ») ne laisse à mot_cle que son id, sa clé, son verrou et sa monnaie ; le nom, l'adresse, la
  // définition, la couleur et l'icône se lisent sur la page, le sort ou le repère du mot-clé (lib/mots-cles-db.mjs)
  const colonnes = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  // le type (categorie_id) s'y ajoute à la 0137
  assert.deepEqual(colonnes('mot_cle'), ['id', 'cle', 'verrou', 'monnaie_id', 'categorie_id']);
  assert.ok(['couleur', 'adresse'].every((c) => colonnes('repere').includes(c)), 'le repère porte la couleur et l’adresse');
  assert.ok(colonnes('page').includes('couleur'), 'la page porte la couleur de son mot-clé');
  assert.deepEqual(colonnes('v_mot_cle'), ['id', 'cle', 'libelle', 'description', 'couleur', 'icone', 'verrou', 'monnaie_id', 'nb_pages']);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version >= 136, true);
});

test('0098 : la base refuse une couleur qui n’est ni « famille:id » ni « #rrggbb », et une adresse externe (sur le repère du mot-clé depuis la 0136)', () => {
  const m = new DatabaseSync(':memory:');
  m.exec(SCHEMA);
  m.exec("INSERT INTO categorie_mot_cle (id, libelle, libelle_cle) VALUES (1, 'Essai', 'essai')"); // le type est obligatoire (0137)
  m.exec("INSERT INTO mot_cle (id, cle, categorie_id) VALUES (1, 'x', 1)");
  const poser = (couleur, url) => m.prepare("INSERT INTO repere (mot_cle_id, nom, couleur, adresse) VALUES (1, 'X', ?, ?)").run(couleur, url);
  for (const [couleur, url] of [['magie:sang', '/magies/magie-du-sang/'], ['#a1b2c3', null], ['magie:espace-temps', '/metiers/#metier-mineur'], [null, null]]) {
    poser(couleur, url);
    m.exec('DELETE FROM repere WHERE mot_cle_id = 1');
  }
  for (const couleur of ['Magie:sang', 'magie:', 'ma-gie:x', 'magie:x:y', 'magie:x-', '#A1B2C3', '#abc', 'rouge']) assert.throws(() => poser(couleur, null), /CHECK/, couleur);
  for (const url of ['//hote/', 'https://exemple.org/', 'magies/', '/a b/', '/\\hote', '/é/']) assert.throws(() => poser(null, url), /CHECK/, url);
  m.close();
});

test('0098 : les métiers Alchimiste et Apothicaire — la balise à la source, le corps rendu de la ligne', () => {
  for (const id of ['metiers/alchimiste', 'metiers/apothicaire']) {
    const ligne = db.prepare('SELECT * FROM metier WHERE id = ?').get(id);
    if (!ligne) {
      // supprimé par le site de dev (cas admis, vérifié) : la balise à la source se lit à l'import (test précédent, registre)
      assert.ok(historiqueSite(db).supprimee('metier', { id }), `${id} absent sans que le site de dev l’ait supprimé`);
      continue;
    }
    if (intacte('metier', { id })) assert.match(ligne.artisanat_texte, /l’\{\{alchimie-primitive\|alchimie primitive\}\}$/, id);
    assert.ok(ligne.artisanat_brut.startsWith(`${ligne.artisanat_texte} [`), `${id} : artisanat_brut recopie artisanat_texte`);
    assert.equal(texte('page', 'corps_md', id), corpsDeMetier(ligne), `${id} : corps = corpsDeMetier(ligne)`);
  }
});

test('0098 : plus aucun lien interne hors pages d’exemple, codes et section 15 ; formes canoniques', () => {
  const vocabulaire = motsClesDeLaBase(db);
  const restes = [];
  for (const col of textesDeLaBase(db)) {
    const cols = db.prepare(`PRAGMA table_info("${col.table}")`).all().map((c) => c.name);
    const page = col.table === 'page' ? 'id' : cols.includes('page_id') ? 'page_id' : null;
    const lignes = db.prepare(`SELECT ${page ? `"${page}" AS p, ` : ''}"${col.colonne}" AS v FROM "${col.table}" WHERE instr("${col.colonne}", '[[') > 0 OR instr("${col.colonne}", '](/') > 0`).all();
    for (const l of lignes) {
      if (page && pageExemple.has(l.p)) continue;
      for (const lien of liensDuTexte(l.v, { markdown: col.markdown })) if (!LIENS_GARDES.includes(lien.cible)) restes.push(`${col.table}.${col.colonne} ${lien.brut}`);
    }
  }
  assert.deepEqual(restes, []);
  // les pages d'exemple gardent leurs liens, la page « Utiliser ce wiki » ses liens en code
  assert.ok(db.prepare("SELECT count(*) AS n FROM page WHERE statut = 'example' AND instr(corps_md, '[[') > 0").get().n > 0);
  assert.ok(texte('page', 'corps_md', 'guide/utiliser-ce-wiki').includes('[[Titre|texte affiché]]'));
});

test('convertirLesLiens : la conversion pure', () => {
  const table = tableDeConversion([
    { id: 'la-vitesse', libelle: 'La vitesse', cles: ['id:guide/vitesse', 'la-vitesse', 'vitesse'], adresses: ['/regles/vitesse/'] },
    { id: 'magies', libelle: 'Magies', cles: [], adresses: ['/magies/', '/magies/#relations'] },
  ]);
  const md = (t) => convertirLesLiens(t, table, { markdown: true });
  assert.equal(md('Voir [[La Vitesse]].').texte, 'Voir {{la-vitesse|La Vitesse}}.', 'casse écrite gardée');
  assert.equal(md('Voir [[la vitesse|La vitesse]] et [[guide/vitesse]].').texte, 'Voir {{la-vitesse}} et {{la-vitesse|guide/vitesse}}.');
  assert.equal(md('[les magies](/magies/#relations), [Magies](/magies/)').texte, '{{magies|les magies}}, {{magies}}');
  assert.equal(md('| a | [[vitesse|v]] |').texte, '| a | {{la-vitesse\\|v}} |', 'ligne de tableau : « \\| »');
  assert.equal(md('`[[vitesse]]` et\n```\n[[vitesse]]\n```\n').texte, '`[[vitesse]]` et\n```\n[[vitesse]]\n```\n', 'code gardé');
  const inconnu = md('[[Ailleurs]] et [accueil](/#lien-discord) et ![image](/a.png)');
  assert.equal(inconnu.texte, '[[Ailleurs]] et [accueil](/#lien-discord) et ![image](/a.png)');
  assert.deepEqual(inconnu.restes, ['[[Ailleurs]]', '[accueil](/#lien-discord)']);
  assert.equal(convertirLesLiens('Aux [[La vitesse]].', table).texte, 'Aux {{la-vitesse|La vitesse}}.', 'texte de case : toujours le texte');
  assert.deepEqual(md('[[vitesse|v]]').convertis, [{ brut: '[[vitesse|v]]', balise: '{{la-vitesse|v}}', id: 'la-vitesse' }]);
  assert.throws(() => tableDeConversion([{ id: 'a', libelle: 'A', cles: ['x'] }, { id: 'b', libelle: 'B', cles: ['x'] }]), /deux mots-clés/);
});
