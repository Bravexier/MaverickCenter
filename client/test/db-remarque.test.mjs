// Colonne `remarque` (texte libre, vide par défaut) dans les tables d'entités : les notes de cellule des classeurs y sont recopiées, dans la ligne de l'entité qu'elles
// commentent (migration data/migrations/0002-remarque.sql). La table `note_cellule` garde la cellule d'origine et la nature (note, commentaire résolu).
// Le site de dev est la source des remarques qu'il modifie (décision du propriétaire) : ce que l'import a écrit se lit dans historique_modification
// (lib/historique-site.mjs) ; une ligne que le site a créée n'a pas de note.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ouvrirBase, preparerTable } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';
import { baseDImport, cheminDImport } from './aide-base-d-import.mjs';

const client = fileURLToPath(new URL('../', import.meta.url));
const db = ouvrirBase({ sansExemples: false });
const historique = historiqueSite(db);
const LASER_NOIR = 'magies/magie-de-la-corruption#sort:laser-noir';
const colonnes = (t) => db.prepare(`PRAGMA table_info("${t}")`).all();
// arme_elementaire (migration 0165, R401) : table d'entités à remarque, sans note de cellule ni page d'entité (les 42 armes n'ont plus de ligne d'import)
// materiau_arme (0175) : ses écarts de prix sur la colonne retirée (0172) sont retirés, il n'est plus cité par ecart_source ; il garde sa remarque
// mode_hyper_effet (0178) : ses 58 lignes que le site de dev tient ne sont citées par aucun écart entre sources (les 29 écarts visent mode_hyper_lecture) ; elle garde sa remarque
const entitesSansNote = ['arme_elementaire', 'materiau_arme', 'mode_hyper_effet'];
const entites = db
  .prepare('SELECT entite_table FROM v_page_entite UNION SELECT entite_table FROM note_cellule UNION SELECT entite_table FROM ecart_source')
  .all()
  .map((r) => r.entite_table)
  .filter((t) => t !== 'page')
  .concat(entitesSansNote)
  .sort()
  .filter((t, i, tout) => t !== tout[i - 1]); // arme_elementaire a des notes de cellule dès que le lot des 42 armes est déposé
const tablesAvecNotes = db.prepare("SELECT DISTINCT entite_table AS t FROM note_cellule WHERE entite_table <> 'page' ORDER BY 1").all().map((r) => r.t);

// Colonnes ajoutées APRÈS `remarque` par des migrations ultérieures (une colonne ajoutée va en dernier : l'export d'une base migrée = celui d'une base neuve) :
// table -> colonnes dans l'ordre. Migration 0004 : le mode du sort et ses bonus de niveau de maîtrise ; 0007 : le nom d'une capacité Mode Hyper ;
// 0010 : mono-magie (R15) ; 0015 : la magie innée qui réserve et impose une classe (R23) ; 0019 : celle qui la ferme (R25) ; 0022 : la race à une seule magie (R28) ;
// 0030 : la famille d'armes sans maîtrise (R45) ; 0037 : l'usage d'un effet d'accessoire (action, usage compté : R54) ; 0063 : le coût secondaire
// d'un sort (R105) ; 0069 : la catégorie d'une famille d'armes, contact ou à distance (R127) ; 0077 : son nom de lecture figé (R159) ; 0081 (R167) : le
// type élémentaire d'une famille d'armes, le coût élémentaire d'une amélioration d'arme (tableau fondu, table reconstruite avec sa colonne en dernier) ;
// 0092 : le rang d'une race dans le menu des races et la liste /races/ (race.rang_liste, ajoutée par ALTER TABLE après la remarque) ; 0099 : le sort
// dont le tableau est celui d'une invocation (invocation.tableau_sort_id, ALTER TABLE) ; 0117 : la spécialisation magique d'un sort de NPM 3 à 5
// (sort.specialisation_id, ALTER TABLE, R236 (1)) ; 0125 : le mot-clé du glossaire d'une magie (magie.mot_cle_id, ALTER TABLE ; retirée à la 0150 : page.mot_cle_id) ;
// 0131 : le mot-clé que le sort ancre (sort.mot_cle_id, ALTER TABLE, R309) ; 0136 : la définition, la couleur et l'icône de ce mot-clé, portées par le
// sort (sort.definition, sort.couleur, sort.icone, ALTER TABLE, R309 (14) et (17)) ; 0142 : le mot-clé d'une caractéristique et d'une compétence (mot_cle_id, ALTER TABLE) ; 0150 : l'ordre de la carte d'une caractéristique (ordre_carte, ALTER TABLE) ; 0178 : le plafond de NPM d'une magie (magie.npm_plafond, ALTER TABLE).
const APRES_REMARQUE = {
  peuple: ['ethnie_id'],
  sort: ['mode_brut', 'cout_secondaire', 'specialisation_id', 'mot_cle_id', 'definition', 'couleur', 'icone'], mode_hyper_effet: ['nom'], magie: ['mono_magie', 'npm_plafond'], race: ['mono_magie', 'rang_liste', 'onglet', 'description_generale', 'histoire', 'description', 'avantages', 'inconvenients', 'don_base', 'dons_rubrique', 'dons_rubrique_nom', 'dons_rubrique_don', 'dons_tableau_titre'], classe: ['magie_innee_id', 'magie_innee_exclue_id'],
  arme_famille: ['maitrisable', 'categorie', 'nom_lecture'], accessoire_effet: ['usage'], bouclier: ['poids_id'], amelioration_equipement: ['cout_elementaire_brut'],
  caracteristique: ['mot_cle_id', 'ordre_carte'], competence: ['mot_cle_id'], dieu: ['mot_cle_id'], maladie: ['page_id'], affinite: ['magie_id'],
  materiau_arme: ['genre'], materiau_armure: ['genre'],   // 0148 : le genre constant de l'extension de ressource (table reconstruite, colonne en dernier avant ses contraintes)
};

test('toute table d’entités a une colonne `remarque` TEXT facultative, en dernier (sauf colonnes ajoutées ensuite par migration) ; aucune autre table n’en a (la table page non plus)', () => {
  assert.ok(entites.length >= 58, `tables d'entités : ${entites.length}`);
  for (const t of entites) {
    const cols = colonnes(t);
    const apres = APRES_REMARQUE[t] ?? [];
    assert.deepEqual(cols.slice(cols.length - apres.length).map((c) => c.name), apres, `${t} : colonnes ajoutées après remarque`);
    const derniere = cols[cols.length - 1 - apres.length];
    assert.equal(derniere.name, 'remarque', `${t} : remarque en dernier (hors colonnes ajoutées ensuite : ${apres.join(', ') || 'aucune'})`);
    assert.equal(derniere.type, 'TEXT', t);
    assert.equal(derniere.notnull, 0, `${t} : facultative`);
  }
  const toutes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
  const avec = toutes.filter((t) => colonnes(t).some((c) => c.name === 'remarque'));
  assert.deepEqual(avec.sort(), entites, 'exactement les tables d’entités');
});

test('la note de « Laser noir » est directement dans la ligne du sort (à l’import)', () => {
  assert.equal(historique.valeurDImport('sort', { id: LASER_NOIR }, 'remarque'), 'Peut prendre un tour de concentration pour donner un bonus de +10 dégâts.');
});

test('plusieurs notes sur une ligne : réunies dans l’ordre, séparées par une ligne vide ; sans note, la remarque est vide (NULL) (à l’import)', () => {
  assert.equal(historique.valeurDImport('sort', { id: 'magies/magie-de-la-corruption#sort:verrouillage-magique' }, 'remarque'),
    'Si la cible est dans la posture indiquée à ce moment-là, il doit changer de posture de suite.\n\nLes verrouillages ne se cumulent pas.');
  assert.equal(historique.lignesDImport('competence').filter((c) => c.remarque !== null).length, 0, 'aucune note sur les compétences : aucune remarque inventée');
  const avecNote = new Set(db.prepare("SELECT entite_id FROM note_cellule WHERE entite_table = 'sort'").all().map((n) => n.entite_id));
  for (const s of historique.lignesDImport('sort')) assert.equal(s.remarque === null, !avecNote.has(s.id), `${s.id} : remarque vide ⇔ sans note`);
});

test('aucune note de cellule perdue : une remarque par entité qui a des notes, et chaque note (sans espaces de bordure) figure dans la remarque de sa ligne (à l’import)', () => {
  assert.deepEqual(tablesAvecNotes, ['accessoire_effet', 'arme', 'capacite', 'creature', 'maladie', 'race_don', 'sort']);
  // les notes de l'import (D11 : le site supprime des dons, et leurs notes avec eux ; historique_modification les remet)
  const notesDImport = historique.lignesDImport('note_cellule');
  // la note et la remarque toutes deux à l'import (test/aide-base-d-import.mjs) : le site de dev réécrit la note d'un don qu'il tient d'accord avec sa
  // remarque (dons du Médusain, serveur/edition.mjs) ; l'état courant, db:check le contrôle (note dans la remarque d'import ou dans l'actuelle)
  const imp = baseDImport();
  // arme_elementaire : les lignes de l'import ont été remplacées par les 42 armes (migration 0165, R401) ; ses notes ne figurent plus dans note_cellule
  for (const t of tablesAvecNotes) {
    const attendues = new Set(notesDImport.filter((n) => n.entite_table === t).map((n) => n.entite_id)).size;
    assert.equal(historique.lignesDImport(t).filter((r) => r.remarque !== null).length, attendues, `${t} : lignes avec remarque`);
    for (const n of db.prepare('SELECT entite_id FROM note_cellule WHERE entite_table = ?').all(t)) {
      assert.ok(!historique.creee(t, { id: n.entite_id }), `${t}:${n.entite_id} : une ligne créée par le site n’a pas de note de cellule`);
    }
    for (const n of imp.prepare('SELECT entite_id, cellule, texte FROM note_cellule WHERE entite_table = ?').all(t)) {
      const remarque = imp.prepare(`SELECT remarque FROM "${t}" WHERE id = ?`).get(n.entite_id)?.remarque;
      assert.ok(typeof remarque === 'string' && remarque.includes(n.texte.trim()), `${t}:${n.entite_id} (${n.cellule}) : note absente de la remarque`);
    }
  }
});

// La recherche plein texte des entités (entite_fts) est retirée avec la migration 0139 (décision R326) : son test de la remarque disparaît avec elle.
test('la remarque est visible dans l’explorateur : colonne `remarque` des tables d’entités, avec sa description', () => {
  const t = preparerTable(db, 'sort');
  const colonne = t.colonnes.find((c) => c.nom === 'remarque');
  assert.ok(colonne, 'colonne remarque');
  assert.match(colonne.note, /./, 'sa description est lue dans le schéma');
});

test('db:check détecte une remarque qui a perdu une note', (t) => {
  // une note d'un sort que le site n'a jamais touché : une ligne de l'historique serait comparée à sa remarque d'import, qui masquerait le défaut injecté.
  // Dans une copie de la base d'import (test/aide-base-d-import.mjs : les lots du site défaits et retirés de son historique), où aucun sort n'est touché,
  // même quand le site de dev a réécrit toutes les remarques
  const note = baseDImport().prepare("SELECT entite_id, cellule FROM note_cellule WHERE entite_table = 'sort' ORDER BY entite_id = ? DESC, entite_id").get(LASER_NOIR);
  const dir = dossierTemporaire('remarque', { t });
  const copie = join(dir, 'm.db');
  cpSync(cheminDImport(), copie);
  const d = new DatabaseSync(copie);
  d.prepare("UPDATE sort SET remarque = 'autre chose' WHERE id = ?").run(note.entite_id);
  d.close();
  const r = spawnSync(process.execPath, ['--no-warnings', join(client, 'scripts', 'db-check.mjs'), copie], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes(`remarque : la note sort:${note.entite_id} (${note.cellule}) ne figure pas`), r.stdout);
});
