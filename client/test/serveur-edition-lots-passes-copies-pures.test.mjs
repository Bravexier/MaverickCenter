// Les migrations 0150 et 0151 (copies pures retirées, chantier 4 de la correction de la base) retirent des colonnes de contenu : un lot passé qui les nomme reste lu
// dans la forme d'aujourd'hui (R291 : jamais refusé), comme à la 0137 et à la 0144 (tables-de-la-base.mjs#COLONNES_DE_CONTENU_RETIREES) :
//   - l'adaptateur du journal ôte la colonne retirée de l'avant et de l'après d'une ligne de sa table, et saute la modification qui ne portait qu'elle ;
//   - le rejeu du journal d'un lot passé s'écrit sans conflit, avec ce qui reste de la ligne ;
//   - l'annulation d'un lot passé remet la colonne qui reste et ne touche pas à la colonne retirée.
//   node --test test/serveur-edition-lots-passes-copies-pures.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBaseVivante } from '../serveur/base-vivante.mjs';
import { annuler, deposerEtAppliquer } from '../serveur/edition-lots.mjs';
import { ancienneEcritureDuMenage0144, rejouerLeJournal } from '../serveur/edition.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { COLONNES_DE_CONTENU_RETIREES } from '../src/lib/tables-de-la-base.mjs';
import { copieDeLaBaseLegere } from './aide-base-legere.mjs';
import { chargerJournal } from './aide-journal.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('lots-passes-copies-pures');
let n = 0;
/**
 * Les tables des migrations 0150 et 0151 : celles que 0144 n'a pas retirées, ni les migrations 0153 et 0154 (clés d'avant traduites vers l'id du parent, pas
 * seulement ôtées : lib/lignes-d-avant-0154.mjs, test lignes-d-avant-0154 et serveur-edition-rejeu-capacites).
 */
const DE_0144 = new Set(['dieu', 'maitrise_arme_part', 'invocation', 'classe', 'classe_annexe_entree', 'monstre_attaque_type', 'monstre_capacite_valeur',
  // 0167 (maitrise_arme_part.source_id : la clé d'avant, sautée avec sa ligne, pas seulement ôtée : test lignes-d-avant-0167)
  // 0155 (amelioration_equipement.page_id : test serveur-edition-menage-0155) et 0156 (note_version_ligne.parties : une trace de la mise à jour, jamais écrite par un lot)
  'amelioration_equipement', 'note_version_ligne',
  // 0160 (page.donnees : test serveur-edition-lots-passes-page-donnees) ; 0163 (race : test lignes-d-avant-0163)
  'page', 'race',
  // 0165 (R401, armes élémentaires : arme_elementaire refaite, arme_famille.type_elementaire_id retirée : tests db-0165-armes-elementaires-r401 et serveur-edition-armes)
  'arme_elementaire', 'arme_famille',
  // 0168 (classe_maitrise_arme.arme_cle et sauf_cle : remplacées par les familles que la ligne nomme ; test serveur-edition-lots-passes-0168)
  'classe_maitrise_arme',
  // 0170 (monstre_espece.type_brut et alignement_brut : traduites vers type_id, type_ecriture… par lib/lignes-d-avant-0170.mjs, pas seulement ôtées : test db-0170-vocabulaires-du-bestiaire-en-tables)
  'monstre_espece']);
const COPIES_PURES = Object.entries(COLONNES_DE_CONTENU_RETIREES).filter(([table]) => !DE_0144.has(table));
const nouvelle = () => {
  n += 1;
  const dossier = join(racine, `essais${n}`);
  mkdirSync(dossier, { recursive: true });
  return { db: ouvrirBaseVivante(copieDeLaBaseLegere(racine, `b${n}`)), dossier };
};
const ecriture = (table, operation, cle, avant, apres) => ({ lot_id: 'L', rang: 1, table_nom: table, cle: JSON.stringify(cle), operation,
  avant: avant === null ? null : JSON.stringify(avant), apres: apres === null ? null : JSON.stringify(apres) });

test('le registre : les trente-trois tables des copies pures (0207 : objet_legendaire_bloc, arme_id, R525 ; 0192 : creature_attaque, type_brut ; 0187 : etat, meteo_effet, magie_ethnie_secondaire, initiative_agilite, mode_hyper_depassement, metier_bonus ; source : 0184, genre, google_id, fichier et onglets sont ceux de classeur et source_onglet ; mode_hyper_effet et sort_type : 0178 ; sort : 0177, R372 ; regle_constante : 0175, R373 ; race_magie_onglet, retirée par la 0162, n’en est plus ; monstre, R377 : 0169 ; creature_attaque_type : 0170 ; monstre_espece_lieu : 0171 ; materiau_arme et materiau_bouclier : 0172 ; arme et arme_type : 0174, de_faces et de_source) n’ont plus leurs colonnes, et chacune garde sa clé (rien d’autre n’est ôté)', () => {
  const m = nouvelle();
  assert.equal(COPIES_PURES.length, 33);
  for (const [table, colonnes] of COPIES_PURES) {
    const presentes = m.db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name);
    assert.ok(presentes.length, `${table} existe`);
    for (const c of colonnes) assert.ok(!presentes.includes(c), `${table}.${c} est retirée`);
  }
  m.db.close();
});

test('l’adaptateur : pour chacune des trente-trois tables, la colonne retirée est ôtée (insertion, suppression, modification) et la modification qui ne portait qu’elle est sautée', () => {
  const m = nouvelle();
  const adapte = ancienneEcritureDuMenage0144(m.db);
  for (const [table, colonnes] of COPIES_PURES) {
    const retiree = Object.fromEntries(colonnes.map((c) => [c, 'x']));
    const reste = { _autre: 'a' };
    const seule = adapte(ecriture(table, 'modifier', { id: 'k' }, { ...retiree }, { ...retiree }));
    assert.equal(seule.sansEffet, true, `${table} : modification de la seule colonne retirée`);
    const mixte = adapte(ecriture(table, 'modifier', { id: 'k' }, { ...retiree, ...reste }, { ...retiree, _autre: 'b' }));
    assert.equal(mixte.sansEffet, undefined, `${table} : modification mixte`);
    assert.deepEqual([JSON.parse(mixte.avant), JSON.parse(mixte.apres)], [reste, { _autre: 'b' }], table);
    const cree = adapte(ecriture(table, 'inserer', { id: 'k' }, null, { ...retiree, ...reste }));
    assert.deepEqual(JSON.parse(cree.apres), reste, `${table} : insertion`);
    const retire = adapte(ecriture(table, 'supprimer', { id: 'k' }, { ...retiree, ...reste }, null));
    assert.deepEqual(JSON.parse(retire.avant), reste, `${table} : suppression`);
  }
  m.db.close();
});

test('le rejeu d’un lot passé qui nomme des colonnes retirées : aucun conflit, ce qui reste des lignes s’écrit', () => {
  const m = nouvelle();
  const butin = m.db.prepare('SELECT espece_id, rang, categorie, texte FROM monstre_butin ORDER BY espece_id, rang, categorie LIMIT 1').get();
  const accessible = m.db.prepare('SELECT race_id, magie_id, accessible FROM race_magie WHERE accessible = 1 ORDER BY race_id, magie_id LIMIT 1').get();
  const ecrite = `Butin d’essai ${process.pid}`;
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: 'lot-passe-copies-pures', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0150', modifications: [
    { rang: 1, table: 'monstre_butin', cle: { espece_id: butin.espece_id, rang: butin.rang, categorie: butin.categorie }, operation: 'modifier',
      avant: { texte: butin.texte, score_brut: '3-15' }, apres: { texte: ecrite, score_brut: '3-15' } },
    { rang: 2, table: 'race_magie', cle: { race_id: accessible.race_id, magie_id: accessible.magie_id }, operation: 'modifier',
      avant: { accessible: 1, valeur_brut: '1' }, apres: { accessible: 1, valeur_brut: '1' } },
    { rang: 3, table: 'competence', cle: { id: 'x' }, operation: 'modifier', avant: { libelle_fiche: 'a' }, apres: { libelle_fiche: 'b' } },
  ] }] });
  const bilan = rejouerLeJournal(m.db);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.deepEqual(m.db.prepare("SELECT detail FROM modification WHERE etat = 'conflit'").all().map((x) => x.detail), []);
  assert.equal(m.db.prepare('SELECT texte FROM monstre_butin WHERE espece_id = ? AND rang = ? AND categorie = ?').get(butin.espece_id, butin.rang, butin.categorie).texte, ecrite);
  assert.deepEqual(m.db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-passe-copies-pures').map((x) => x.etat), ['en_attente', 'integree', 'integree']);
  m.db.exec('ROLLBACK');
  m.db.close();
});

test('R377 (0169) : un lot passé qui nomme l’échelle, le type, l’alignement ou la phrase « varie » d’une carte se rejoue sans conflit, le nom qu’il changeait s’écrit', () => {
  const m = nouvelle();
  const carte = m.db.prepare('SELECT id, nom FROM monstre ORDER BY id LIMIT 1').get();
  const ecrit = `Carte d’essai ${process.pid}`;
  m.db.exec('PRAGMA foreign_keys = OFF');
  m.db.exec('BEGIN');
  chargerJournal(m.db, { format: 'maverick-edition/1', lots: [{ id: 'lot-passe-r377', fait_le: '2026-12-01T00:00:00Z', resume: 'lot d’avant la 0169', modifications: [
    { rang: 1, table: 'monstre', cle: { id: carte.id }, operation: 'modifier',
      avant: { nom: carte.nom, echelle_brut: '2', ep_min: 2, ep_max: 2, type_brut: 'Vermine', alignement_brut: 'Neutre', variable: 0 },
      apres: { nom: ecrit, echelle_brut: '3-5', ep_min: 3, ep_max: 5, type_brut: 'Bête', alignement_brut: 'Chaotique', variable: 1 } },
    { rang: 2, table: 'monstre', cle: { id: carte.id }, operation: 'modifier', avant: { type_brut: 'Bête' }, apres: { type_brut: 'Autre' } },
  ] }] });
  const bilan = rejouerLeJournal(m.db);
  assert.equal(bilan.conflits, 0, JSON.stringify(bilan));
  assert.equal(m.db.prepare('SELECT nom FROM monstre WHERE id = ?').get(carte.id).nom, ecrit);
  assert.deepEqual(m.db.prepare('SELECT etat FROM modification WHERE lot_id = ? ORDER BY rang').all('lot-passe-r377').map((x) => x.etat), ['en_attente', 'integree'], 'le nom s’écrit (en attente de clic), la modification qui ne portait que la colonne retirée est sautée');
  m.db.exec('ROLLBACK');
  m.db.close();
});

test('l’annulation d’un lot passé qui nomme une colonne retirée remet la colonne qui reste (R291)', async () => {
  const m = nouvelle();
  const butin = m.db.prepare('SELECT espece_id, rang, categorie, texte FROM monstre_butin ORDER BY espece_id, rang, categorie LIMIT 1').get();
  const cle = { espece_id: butin.espece_id, rang: butin.rang, categorie: butin.categorie };
  const ecrite = `Butin annulable ${process.pid}`;
  const fait = await deposerEtAppliquer(() => m.db, { format: FORMAT_DU_LOT, titre: 'Butin d’essai', nature: 'decision', decision: 'R309',
    operations: [{ table: 'monstre_butin', cle, operation: 'modifier', avant: { texte: butin.texte }, apres: { texte: ecrite } }] },
  { par: 'cle_de_depot', enArrierePlan: false, dossier: m.dossier, controle: { ouvertHorsEdition: true } });
  assert.equal(m.db.prepare('SELECT texte FROM monstre_butin WHERE espece_id = ? AND rang = ? AND categorie = ?').get(butin.espece_id, butin.rang, butin.categorie).texte, ecrite);
  // le journal de ce lot, tel qu'il était noté avant la 0150 : la colonne retirée (score_brut) figure dans l'avant et l'après de la ligne
  const reecrites = m.db.prepare(`UPDATE modification SET avant = json_set(avant, '$.score_brut', '3-15'), apres = json_set(apres, '$.score_brut', '3-15')
    WHERE table_nom = 'monstre_butin' AND lot_id IN (SELECT lot_id FROM lot_de_changements WHERE id = ?)`).run(fait.id).changes;
  assert.ok(reecrites >= 1, 'le journal du lot est réécrit à l’ancienne');
  const annule = annuler(m.db, fait.id);
  assert.equal(annule.etat, 'annule');
  assert.equal(m.db.prepare('SELECT texte FROM monstre_butin WHERE espece_id = ? AND rang = ? AND categorie = ?').get(butin.espece_id, butin.rang, butin.categorie).texte, butin.texte);
  m.db.close();
});
