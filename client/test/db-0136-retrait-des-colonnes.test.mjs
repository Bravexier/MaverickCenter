// Migration data/migrations/0136-retrait-des-colonnes-du-mot-cle.sql (chantier 4 des mots-clés, « le retrait des colonnes » : docs/chantier-retrait-des-colonnes.md,
// §1 à §4, §7 et §10) : le mot-clé ne garde que id, cle, verrou et monnaie_id ; son nom, son adresse, sa définition, sa couleur et son icône se lisent sur
// son élément (sa page, sinon son sort, sinon son repère), par lib/mots-cles-db.mjs (motsClesDeLaBase, lireUnMotCle, elementDuMotCle) et la vue v_mot_cle.
// Le sort porte, comme la page, la définition, la couleur et l'icône de son mot-clé (décision R309 (14) et (17)).
// Le test lit la structure sur une base neuve du schéma, la lecture sur des bases d'essai aux noms inventés, et rejoue la migration sur trois contenus :
// une base fabriquée à la structure d'avant (toujours, CI comprise), la copie du dépôt à la structure 135 (lue dans l'historique git : le parent du commit
// qui ajoute la migration, sinon HEAD) et la copie ancrée var/ancree/contenu-ancre.db (structure 134, 1 764 mots-clés, hors dépôt). Pour chaque mot-clé,
// l'objet lu avant et après est le même, champ par champ : aucune valeur n'est perdue. Les deux derniers sautent, en disant pourquoi, quand leur source
// manque (historique superficiel de la CI, fichier non fabriqué) : la base fabriquée couvre alors chaque cas.
//   node --test test/db-0136-retrait-des-colonnes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adresseDeLaPageEnBase, adresseDuSortEnBase } from '../src/lib/adresses-db.mjs';
import { lecteurDesMentions, mentionsDe } from '../src/lib/mentions-des-mots-cles.mjs';
import { elementDuMotCle, lireUnMotCle, motsClesDeLaBase } from '../src/lib/mots-cles-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { poserUnMotCle, uneCategorieDEssai } from './aide-mots-cles.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const SCHEMA = readFileSync(join(RACINE, 'data', 'schema.sql'), 'utf8');
const CHAMPS = ['libelle', 'url', 'description', 'couleur', 'icone'];
// Les colonnes que la 0136 laisse au mot-clé : la 0137 y ajoute `categorie_id` (son type), après elles.
const COLONNES_0136 = ['id', 'cle', 'verrou', 'monnaie_id'];
const VUE = ['id', 'cle', 'libelle', 'description', 'couleur', 'icone', 'verrou', 'monnaie_id', 'nb_pages'];

 // un « -- » collé à un caractère est dans un motif GLOB ('*--*'), pas un commentaire
const colonnesDe = (db, table) => db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all().map((c) => c.name);

/** Une base neuve du schéma, sans clés étrangères (les noms posés sont inventés). */
function baseNeuve() {
  const essai = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  essai.exec(SCHEMA);
  return essai;
}

const poserUnePage = (db, { slug, titre, motCle, definition = null, couleur = null, icone = null }) => db.prepare(`INSERT INTO page (id, type, slug, titre, titre_cle,
  corps_md, statut, origine, mot_cle_id, definition, couleur, icone) VALUES (?, 'guide', ?, ?, ?, '', 'draft', 'docs', ?, ?, ?, ?)`)
  .run(`guide/${slug}`, slug, titre, normalize(titre), motCle, definition, couleur, icone);
/** Un sort de la magie d'essai ; `portes` : sa définition, sa couleur, son icône (structure 136 seulement). */
const poserUnSort = (db, { id, nom, motCle, ...portes }) => {
  const cols = Object.keys(portes);
  db.prepare(`INSERT INTO sort (id, magie_id, nom, nom_cle, niveau, ordre, type_brut, ic_direct, imparable,
  inesquivable, cout_brut, cout_chakra, portee_brut, portee_nature, zone_brut, zone_forme, origine, source_ref, mot_cle_id${cols.map((c) => `, ${c}`).join('')})
  VALUES (?, 'magies/magie-d-essai', ?, ?, 1, (SELECT count(*) + 1 FROM sort), 'Attaque', 0, 0, 0, '3', 3, 'Vue', 'vue', '1', 'unique', 'magies', 'essai', ?${cols.map(() => ', ?').join('')})`)
    .run(id, nom, normalize(nom), motCle, ...Object.values(portes));
};

/** Les champs que lireUnMotCle rend, sans l'élément. */
const champsLus = (m) => Object.fromEntries(['id', 'cle', 'verrou', 'monnaie_id', ...CHAMPS].map((c) => [c, m[c]]));

test('0136 : mot_cle ne garde que id, cle, verrou, monnaie_id (puis categorie_id, que la 0137 y ajoute) ; page et sort gagnent definition, couleur, icone (en dernier), avec les contraintes du repère', () => {
  const essai = baseNeuve();
  assert.deepEqual(colonnesDe(essai, 'mot_cle'), [...COLONNES_0136, 'categorie_id'], 'les quatre colonnes de la 0136, puis le type (0137)');
  assert.deepEqual(colonnesDe(essai, 'page').slice(-3), ['definition', 'couleur', 'icone'], 'les colonnes ajoutées vont en dernier');
  assert.deepEqual(colonnesDe(essai, 'sort').slice(-3), ['definition', 'couleur', 'icone'], 'le sort les porte comme la page (R309 (14))');
  assert.deepEqual(colonnesDe(essai, 'v_mot_cle'), VUE, 'la vue, sans l’adresse');
  // mêmes refus que le repère (définition vide, couleur et icône hors de leur forme)
  essai.prepare("INSERT INTO mot_cle (id, cle, categorie_id) VALUES (1, 'essai-1', ?)").run(uneCategorieDEssai(essai));
  for (const [colonne, valeur] of [['definition', ''], ['couleur', 'Rouge'], ['couleur', '#ABCDEF'], ['icone', 'monnaie'], ['icone', 'Monnaie:rf']]) {
    assert.throws(() => poserUnePage(essai, { slug: 'essai-refus', titre: 'Essai refus', motCle: 1, [colonne]: valeur }), /CHECK/, `page.${colonne} = ${valeur}`);
    assert.throws(() => poserUnSort(essai, { id: 'magies/magie-d-essai#sort:essai-refus', nom: 'Essai refus', motCle: 1, [colonne]: valeur }), /CHECK/, `sort.${colonne} = ${valeur}`);
    assert.throws(() => essai.prepare(`INSERT INTO repere (mot_cle_id, nom, ${colonne}) VALUES (1, 'Essai', ?)`).run(valeur), /CHECK/, `repere.${colonne} = ${valeur}`);
  }
  poserUnePage(essai, { slug: 'essai-admis', titre: 'Essai admis', motCle: 1, definition: 'Texte d’essai.', couleur: 'classe:melee', icone: 'monnaie:rf' });
  poserUnSort(essai, { id: 'magies/magie-d-essai#sort:essai-admis', nom: 'Essai admis', motCle: null, definition: 'Texte d’essai.', couleur: '#abcdef', icone: 'monnaie:rf' });
  essai.close();
});

test('0136 (C3) : lireUnMotCle et elementDuMotCle lisent la page, sinon le sort, sinon le repère ; la vue et motsClesDeLaBase disent pareil', () => {
  const essai = baseNeuve();
  const type = uneCategorieDEssai(essai);
  essai.exec(`INSERT INTO mot_cle (id, cle, verrou, categorie_id) VALUES (1, 'essai-de-page', 1, ${type}), (2, 'essai-de-sort', 0, ${type})`);
  poserUnePage(essai, { slug: 'essai-de-page', titre: 'Essai de page', motCle: 1, definition: 'Définition d’essai.', couleur: '#123abc', icone: 'monnaie:ro' });
  poserUnSort(essai, { id: 'magies/magie-d-essai#sort:essai-de-sort', nom: 'Essai de sort', motCle: 2, definition: 'Définition du sort.', couleur: 'classe:melee', icone: 'monnaie:pp' });
  const repere = poserUnMotCle(essai, { libelle: 'Essai de repère', url: '/fiche/', description: 'Autre définition.', couleur: 'classe:melee', icone: 'monnaie:pp' });

  assert.deepEqual(lireUnMotCle(essai, 1), {
    id: 1, cle: 'essai-de-page', verrou: 1, monnaie_id: null, libelle: 'Essai de page', url: adresseDeLaPageEnBase(essai, 'guide/essai-de-page'),
    description: 'Définition d’essai.', couleur: '#123abc', icone: 'monnaie:ro', element: { table: 'page', id: 'guide/essai-de-page' },
  });
  assert.deepEqual(lireUnMotCle(essai, 2), {
    id: 2, cle: 'essai-de-sort', verrou: 0, monnaie_id: null, libelle: 'Essai de sort', url: adresseDuSortEnBase(essai, 'magies/magie-d-essai#sort:essai-de-sort'),
    description: 'Définition du sort.', couleur: 'classe:melee', icone: 'monnaie:pp', element: { table: 'sort', id: 'magies/magie-d-essai#sort:essai-de-sort' },
  }, 'un mot-clé de sort lit sa définition, sa couleur et son icône sur le sort (R309 (14))');
  assert.deepEqual(lireUnMotCle(essai, repere), {
    id: repere, cle: normalize('Essai de repère'), verrou: 0, monnaie_id: null, libelle: 'Essai de repère', url: '/fiche/', description: 'Autre définition.',
    couleur: 'classe:melee', icone: 'monnaie:pp', element: { table: 'repere', id: repere },
  });
  assert.equal(lireUnMotCle(essai, 99999), null);
  for (const id of [1, 2, repere]) assert.deepEqual(elementDuMotCle(essai, id), lireUnMotCle(essai, id).element);
  assert.equal(elementDuMotCle(essai, 99999), null);

  // la page l'emporte sur le sort (un mot-clé n'a qu'un élément : db:check le contrôle ; la lecture reste déterministe)
  poserUnSort(essai, { id: 'magies/magie-d-essai#sort:essai-double', nom: 'Essai double', motCle: 1 });
  assert.equal(elementDuMotCle(essai, 1).table, 'page');

  const vocabulaire = new Map(motsClesDeLaBase(essai).map((m) => [m.id, m]));
  const vue = new Map(essai.prepare('SELECT * FROM v_mot_cle').all().map((l) => [l.id, l]));
  for (const id of [1, 2, repere]) {
    const lu = lireUnMotCle(essai, id);
    assert.deepEqual(champsLus(vocabulaire.get(id)), champsLus(lu), `motsClesDeLaBase, mot-clé ${id}`);
    const ligne = { ...vue.get(id) };
    assert.deepEqual(VUE.filter((c) => c !== 'nb_pages').map((c) => ligne[c]), VUE.filter((c) => c !== 'nb_pages').map((c) => lu[c]), `v_mot_cle, mot-clé ${id}`);
  }
  assert.equal(vue.size, 3, 'une ligne par mot-clé, même avec deux éléments');
  essai.close();
});

test('0136 (C3) : une base à l’ancienne structure (colonne mot_cle.libelle) se lit dans les colonnes du mot-clé, élément compris', () => {
  const essai = baseNeuve();
  // la structure d'avant la migration, pour ce que la lecture en voit : les cinq colonnes sur la ligne du mot-clé
  essai.exec('DROP VIEW v_mot_cle');
  for (const c of CHAMPS) essai.exec(`ALTER TABLE mot_cle ADD COLUMN ${c} TEXT`);
  const id = poserUnMotCle(essai, { libelle: 'Essai ancien', url: '/fiche/', description: 'Définition ancienne.', couleur: '#00ff00', icone: 'monnaie:rf' });
  assert.equal(essai.prepare('SELECT count(*) n FROM repere').get().n, 0, 'aucun repère posé à l’ancienne structure');
  const page = poserUnMotCle(essai, { libelle: 'Essai ancré', url: '/guide/essai-ancre/', description: 'Écrite sur le mot-clé.' });
  poserUnePage(essai, { slug: 'essai-ancre', titre: 'Titre de la page', motCle: page });

  const lu = lireUnMotCle(essai, id);
  assert.deepEqual(champsLus(lu), { id, cle: normalize('Essai ancien'), verrou: 0, monnaie_id: null, libelle: 'Essai ancien', url: '/fiche/',
    description: 'Définition ancienne.', couleur: '#00ff00', icone: 'monnaie:rf' });
  assert.equal(lu.element, null, 'ni page, ni sort, ni repère');
  const ancre = lireUnMotCle(essai, page);
  assert.equal(ancre.libelle, 'Essai ancré', 'les colonnes font foi à l’ancienne structure');
  assert.equal(ancre.description, 'Écrite sur le mot-clé.');
  assert.deepEqual(ancre.element, { table: 'page', id: 'guide/essai-ancre' });
  assert.deepEqual(elementDuMotCle(essai, page), ancre.element);
  const vocabulaire = new Map(motsClesDeLaBase(essai).map((m) => [m.id, m]));
  for (const k of [id, page]) assert.deepEqual(champsLus(vocabulaire.get(k)), champsLus(lireUnMotCle(essai, k)), `mot-clé ${k}`);
  essai.close();
});

test('0136 (C7) : le repère et la définition d’une page sont des textes qui mentionnent ; la sienne ne compte pas, ni son adresse, sa couleur, son icône', () => {
  const essai = baseNeuve();
  const a = poserUnMotCle(essai, { libelle: 'Essai a', url: '/fiche/', couleur: 'classe:melee', description: 'Voir {{essai-b}} et {{essai-a}}.' });
  essai.prepare("INSERT INTO mot_cle (id, cle, categorie_id) VALUES (?, 'essai-b', ?)").run(a + 1, uneCategorieDEssai(essai));
  poserUnePage(essai, { slug: 'essai-b', titre: 'Essai b', motCle: a + 1, definition: 'Lui-même : {{essai-b}} ; l’autre : {{essai-a}}.' });
  const vues = (id) => mentionsDe(essai, id).map((m) => `${m.table} ${JSON.stringify(m.cle)} ${m.colonne} ${m.libelle}`);
  assert.deepEqual(vues(a), ['page {"id":"guide/essai-b"} definition Mot-clé « Essai b »'], 'la définition d’une autre page ; pas la sienne');
  assert.deepEqual(vues(a + 1), [`repere {"mot_cle_id":${a}} definition Mot-clé « Essai a »`], 'la définition d’un autre repère ; pas la sienne');
  // la définition d'un sort (R309 (14)) : la sienne ne compte pas non plus
  essai.prepare("INSERT INTO mot_cle (id, cle, categorie_id) VALUES (?, 'essai-c', ?)").run(a + 2, uneCategorieDEssai(essai));
  poserUnSort(essai, { id: 'magies/magie-d-essai#sort:essai-c', nom: 'Essai c', motCle: a + 2, definition: 'Lui-même : {{essai-c}}.' });
  assert.deepEqual(vues(a + 2), [], 'la définition de son sort n’est pas une mention');
  // un mot-clé retiré depuis la lecture : la définition de son repère ne mentionne plus (lecteurDesMentions)
  const lecteur = lecteurDesMentions(essai);
  assert.equal(lecteur.de(a + 1).length, 1);
  essai.prepare('DELETE FROM mot_cle WHERE id = ?').run(a);
  assert.deepEqual(lecteur.de(a + 1), []);
  essai.close();
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// La migration rejouée sur deux contenus figés : rien ne se perd.
