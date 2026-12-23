// Troisième lot de R367 (« Toutes celles que le site ne laisse pas modifier doivent le devenir », chantier 14) : les valeurs chiffrées que le moteur de la fiche lit
// se modifient depuis le site de dev et par l'API : niveaux (niveau_global), seuils par niveau, constantes de règle, paliers d'entraînement, bonus d'initiative et
// paliers de résistance. Le service tient leurs bornes et leurs cohérences (lib/valeurs-du-moteur.mjs ; serveur/edition-valeurs-du-moteur.mjs : l'état APRÈS le lot,
// refus 400 ou 409, rien d'écrit), refait les écritures « brutes » tirées d'un nombre, et une édition CHANGE LE CALCUL : la route GET /api/fiche/regles/ (base
// vivante, ETag) rend la nouvelle valeur, le moteur (lib/fiche-moteur.mjs) en tire un autre résultat, les vues de la base et les contrôles des fiches la suivent,
// sans réécrire aucune fiche enregistrée (R42). Aucune valeur de règle figée : l'état du jour se lit avant d'écrire, les valeurs des décisions dans la base d'import.
//   node --test test/serveur-edition-valeurs-moteur.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { controlesDe, enregistrerFiche, lireFiche, niveauDe } from '../serveur/fiches.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { attributsDe, entrainementDe, niveauGlobal, puissanceMagique, resistancesDe } from '../src/lib/fiche-moteur.mjs';
import { RESSOURCES, capacitesDe } from '../src/lib/ressources.mjs';
import {
  COHERENCES_DES_CONSTANTES, bonusBrutDInitiative, bornesDeLaConstante, effetDeResistance, fautesDeLEntrainement, fautesDeLInitiative, fautesDesConstantes,
  fautesDesNiveaux, fautesDesPaliersDeResistance, fautesDesSeuils, resultatDeLEntrainement,
} from '../src/lib/valeurs-du-moteur.mjs';
import { FORMAT_DU_LOT } from '../src/lib/lot-de-changements.mjs';
import { baseDImport, cheminDImport, reglesDImport } from './aide-base-d-import.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const racine = dossierTemporaire('edition-valeurs-moteur');
const JSON_ = { 'content-type': 'application/json' };
let n = 0;

/** Une base vivante neuve (règles de l'import) et le service qui l'écrit. */
function nouvelle() {
  const chemin = preparerBaseVivante({ regles: cheminDImport(), dossier: join(racine, `b${(n += 1)}`) }).chemin;
  const db = ouvrirBaseVivante(chemin);
  const service = { base: () => db, etat: () => ({}), edition: true, journal: () => {}, lots: { enArrierePlan: false } };
  const appel = (methode, adresse, corps, entetes = {}) =>
    traiter({ methode, chemin: adresse, entetes: { ...JSON_, ...entetes }, corps: corps === undefined ? undefined : JSON.stringify(corps) }, service);
  const ecrire = (operations) => appel('POST', '/api/edition/', { page: 'regles/', operations });
  const modifier = (table, cle, valeurs) => ecrire([{ op: 'modifier', table, cle, valeurs }]);
  const lignes = (sql, ...p) => db.prepare(sql).all(...p).map((l) => ({ ...l }));
  const ligne = (sql, ...p) => lignes(sql, ...p)[0];
  /** Les règles de la fiche telles que la page les reçoit de la route (statut, ETag, document). */
  const regles = (entetes = {}) => {
    const r = appel('GET', '/api/fiche/regles/', undefined, entetes);
    return { statut: r.statut, etag: r.entetes?.ETag, cache: r.entetes?.['Cache-Control'], document: r.brut ? JSON.parse(r.brut) : null };
  };
  return { db, chemin, service, appel, ecrire, modifier, lignes, ligne, regles };
}
const ok = (r) => {
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps;
};
const refus = (r, statut, motif) => {
  assert.equal(r.statut, statut, JSON.stringify(r.corps));
  if (motif) assert.match(JSON.stringify(r.corps), motif);
  return r.corps;
};
/** Le contenu entier d'une table (dans l'ordre de sa clé), pour comparer avant / après un refus. */
const contenu = (m, table) => m.lignes(`SELECT * FROM ${table} ORDER BY ${LOT[table].cle.join(', ')}`);

// table → { ressource, cle (colonnes de la clé), colonnes (les ouvertes), figees (refusées) }
const LOT = {
  niveau_global: {
    ressource: 'niveaux', cle: ['niveau'],
    colonnes: ['xp_min', 'points_competences', 'points_attributs', 'caracteristiques_a_repartir', 'maximum_naturel_bonus', 'niveaux_classe', 'niveaux_maitrise',
      'puissance_magique', 'puissance_magique_note', 'de_attributs_bonus', 'de_attributs_min', 'de_attributs_max'],
    figees: ['niveau', 'dons_brut', 'origine', 'source_ref'],
  },
  seuil_niveau: { ressource: 'seuils-de-niveau', cle: ['regle', 'niveau_min'], colonnes: ['valeur', 'libelle', 'remarque'], figees: ['regle', 'niveau_min', 'condition', 'formule', 'origine', 'source_ref'] },
  regle_constante: { ressource: 'constantes-de-regle', cle: ['id'], colonnes: ['valeur', 'remarque'], figees: ['id', 'unite', 'nature', 'page_id', 'origine', 'source_ref'] },
  entrainement_palier: {
    ressource: 'paliers-d-entrainement', cle: ['de_min'], colonnes: ['bonus_acquis_pct'], figees: ['de_min', 'de_max', 'rate', 'valeur_brut', 'resultat_brut', 'origine', 'source_ref'],
  },
  initiative_agilite: { ressource: 'bonus-d-initiative', cle: ['agilite'], colonnes: ['bonus', 'note'], figees: ['agilite', 'origine', 'source_ref'] },
  resistance_palier: {
    ressource: 'paliers-de-resistance', cle: ['id'], colonnes: ['valeur_min', 'valeur_max', 'multiplicateur', 'effet_brut'], figees: ['id', 'libelle', 'ordre', 'origine', 'source_ref'],
  },
};
const cleDe = (table, l) => Object.fromEntries(LOT[table].cle.map((c) => [c, l[c]]));

test('R367 : six ressources du moteur se modifient (modifier seulement) ; les déblocages d’un niveau restent en lecture seule', () => {
  assert.equal(Object.keys(LOT).length, 6);
  for (const [table, v] of Object.entries(LOT)) {
    const r = RESSOURCES.find((x) => x.cle === v.ressource);
    assert.equal(r.table, table);
    assert.deepEqual(capacitesDe(r), { lire: true, creer: false, modifier: true, supprimer: false }, `${v.ressource} : modifier seulement`);
    assert.deepEqual(Object.keys(TABLES[table].colonnes).sort(), [...v.colonnes].sort(), `${table} : les colonnes ouvertes, rien d'autre`);
    assert.doesNotMatch(r.description, /en lecture seule\.$/, `${v.ressource} : la description dit ce qui se modifie`);
    assert.match(r.description, /R367/);
  }
  const deblocages = RESSOURCES.find((x) => x.cle === 'niveaux').enfants.find((e) => e.cle === 'deblocages');
  assert.deepEqual(capacitesDe(deblocages), { lire: true, creer: false, modifier: false, supprimer: false });
  assert.equal(TABLES.niveau_deblocage, undefined);
});

// ▸ a) colonnes ouvertes, colonnes figées, ligne inchangée après refus -----------------------------------------------------------------------------------------

/** Une modification valable (colonne, valeur) pour chaque table, d'après l'état de la ligne `l` (jamais une valeur écrite d'avance). */
function modificationValable(table, l, m) {
  if (table === 'niveau_global') {
    const suivant = m.ligne('SELECT xp_min FROM niveau_global WHERE niveau = ?', l.niveau + 1);
    return { colonne: 'xp_min', valeur: l.xp_min + 1, ok: l.niveau > 1 && (!suivant || suivant.xp_min > l.xp_min + 1) };
  }
  if (table === 'seuil_niveau') return { colonne: 'remarque', valeur: `Essai du lot ${process.pid}`, ok: true };
  if (table === 'regle_constante') return { colonne: 'remarque', valeur: `Essai du lot ${process.pid}`, ok: true };
  if (table === 'entrainement_palier') return { colonne: 'bonus_acquis_pct', valeur: Math.max(1, l.bonus_acquis_pct - 1), ok: l.rate === 0 && l.bonus_acquis_pct > 1, suit: ['resultat_brut'] };
  if (table === 'initiative_agilite') return { colonne: 'note', valeur: `Essai du lot ${process.pid}`, ok: true };
  // l'effet suit le multiplicateur (jamais écrit seul quand l'écriture est sûre) : on écrit le multiplicateur, et l'effet est refait
  return { colonne: 'multiplicateur', valeur: l.multiplicateur === 5 ? 6 : 5, ok: true, suit: ['effet_brut'] };
}

for (const [table, v] of Object.entries(LOT)) {
  test(`R367 : ${table} se modifie (colonnes ouvertes seules), le reste est refusé sans rien écrire, ni création ni suppression`, () => {
    const m = nouvelle();
    const toutes = contenu(m, table);
    const l = toutes.find((x) => modificationValable(table, x, m).ok);
    assert.ok(l, `${table} : une ligne modifiable`);
    const cle = cleDe(table, l);
    const { colonne, valeur, suit = [] } = modificationValable(table, l, m);
    assert.ok(v.colonnes.includes(colonne));
    ok(m.modifier(table, cle, { [colonne]: valeur }));
    const apres = m.ligne(`SELECT * FROM ${table} WHERE ${v.cle.map((c) => `${c} = ?`).join(' AND ')}`, ...v.cle.map((c) => l[c]));
    assert.equal(apres[colonne], valeur);
    // le reste de la ligne ne bouge pas, sauf ce que le service refait (une écriture « brute » tirée du nombre)
    for (const c of Object.keys(l)) if (c !== colonne && !suit.includes(c)) assert.equal(apres[c], l[c], `${table}.${c} : inchangée`);
    // une colonne figée : refusée, la table ne change pas
    const avant = contenu(m, table);
    for (const c of v.figees) {
      assert.ok(c in l, `${table}.${c} : une colonne du schéma`);
      refus(m.modifier(table, cle, { [c]: l[c] }), 400);
      assert.deepEqual(contenu(m, table), avant, `${table}.${c} : rien d'écrit`);
    }
    // ni création ni suppression
    assert.ok(m.ecrire([{ op: 'supprimer', table, cle }]).statut >= 400, `${table} : pas de suppression`);
    assert.ok(m.ecrire([{ op: 'creer', table, valeurs: { ...l } }]).statut >= 400, `${table} : pas de création`);
    assert.deepEqual(contenu(m, table), avant);
  });
}

test('R367 : les niveaux refusent ce qui sort des bornes ou rompt une cohérence (rien n’est écrit)', () => {
  const m = nouvelle();
  const niveaux = m.lignes('SELECT * FROM niveau_global ORDER BY niveau');
  const avant = contenu(m, 'niveau_global');
  const essai = (cle, valeurs, statut, motif) => {
    refus(m.modifier('niveau_global', cle, valeurs), statut, motif);
    assert.deepEqual(contenu(m, 'niveau_global'), avant, 'rien d’écrit');
  };
  const [un, deux, trois] = niveaux;
  // bornes de type (400) : la puissance magique va de 1 à 5, l'XP et les gains sont des entiers positifs
  essai({ niveau: un.niveau }, { puissance_magique: 6 }, 400);
  essai({ niveau: un.niveau }, { puissance_magique: 0 }, 400);
  essai({ niveau: deux.niveau }, { xp_min: -1 }, 400);
  essai({ niveau: deux.niveau }, { points_competences: 0 }, 400);
  essai({ niveau: deux.niveau }, { xp_min: 1.5 }, 400);
  // cohérences (409)
  essai({ niveau: un.niveau }, { xp_min: 1 }, 409, /Niveau 1/);
  essai({ niveau: trois.niveau }, { xp_min: deux.xp_min - 1 }, 409, /doit dépasser/);
  const avecPuissance = niveaux.filter((x) => x.puissance_magique !== null);
  assert.ok(avecPuissance.length >= 2, 'des niveaux donnent une puissance magique');
  essai({ niveau: avecPuissance[0].niveau }, { puissance_magique: 5 }, 409, /puissance magique/);
  const avecDe = niveaux.find((x) => x.de_attributs_min !== null && x.de_attributs_max !== null);
  assert.ok(avecDe, 'un niveau porte les bornes du dé bonus');
  essai({ niveau: avecDe.niveau }, { de_attributs_min: avecDe.de_attributs_max + 1 }, 409, /minimum du dé bonus/);
  essai({ niveau: avecDe.niveau }, { de_attributs_min: null }, 409, /vont ensemble/);
});

test('R367 : les seuils par niveau refusent une valeur qui décroît ou sort de ses bornes', () => {
  const m = nouvelle();
  const seuils = m.lignes('SELECT * FROM seuil_niveau ORDER BY regle, niveau_min');
  const avant = contenu(m, 'seuil_niveau');
  const parRegle = Map.groupBy(seuils, (s) => s.regle);
  const regle = [...parRegle].find(([nom, ls]) => nom !== 'puissance_magique_max' && ls.length >= 2 && ls[0].valeur >= 2);
  assert.ok(regle, 'une règle à plusieurs seuils');
  const [premier, dernier] = [regle[1][0], regle[1].at(-1)];
  refus(m.modifier('seuil_niveau', cleDe('seuil_niveau', dernier), { valeur: premier.valeur - 1 }), 409, /ne peut pas être inférieure/);
  const puissance = parRegle.get('puissance_magique_max');
  assert.ok(puissance?.length >= 2);
  refus(m.modifier('seuil_niveau', cleDe('seuil_niveau', puissance[0]), { valeur: 6 }), 400, /au plus 5/);
  refus(m.modifier('seuil_niveau', cleDe('seuil_niveau', premier), { valeur: -1 }), 400);
  refus(m.modifier('seuil_niveau', cleDe('seuil_niveau', premier), { libelle: '' }), 400);
  assert.deepEqual(contenu(m, 'seuil_niveau'), avant);
});

test('R367 : une constante reste dans ses bornes et ses cohérences avec les autres (une preuve par règle)', () => {
  const m = nouvelle();
  const constantes = m.lignes('SELECT id, valeur, unite FROM regle_constante');
  const valeur = (id) => constantes.find((c) => c.id === id)?.valeur;
  const avant = contenu(m, 'regle_constante');
  // bornes : un pourcentage va de 0 à 100, un nombre d'emplacements ou de colonnes vaut au moins 1, un malus n'est pas positif, un diviseur n'est pas 0
  const pourcentage = constantes.find((c) => c.unite === '%' && bornesDeLaConstante(c.id, c.unite).max === 100);
  refus(m.modifier('regle_constante', { id: pourcentage.id }, { valeur: 101 }), 400, /au plus 100/);
  refus(m.modifier('regle_constante', { id: pourcentage.id }, { valeur: -1 }), 400, /au moins 0/);
  refus(m.modifier('regle_constante', { id: 'inventaire.colonnes_max' }, { valeur: 0 }), 400, /au moins 1/);
  refus(m.modifier('regle_constante', { id: 'barriere.diviseur_chakra' }, { valeur: 0 }), 400, /au moins 1/);
  refus(m.modifier('regle_constante', { id: 'competence.croix_1_malus' }, { valeur: 1 }), 400, /au plus 0/);
  refus(m.modifier('regle_constante', { id: 'critique.palier_1_score_min' }, { valeur: 0 }), 400);
  refus(m.modifier('regle_constante', { id: 'inventaire.colonnes_max' }, { valeur: 1.5 }), 400);
  refus(m.modifier('regle_constante', { id: 'inventaire.colonnes_max' }, { valeur: '' }), 400);
  // cohérences : le petit passe au-dessus du grand (ou l'égale, quand l'ordre est strict)
  for (const { petit, grand, strict } of COHERENCES_DES_CONSTANTES) {
    assert.ok(valeur(petit) !== undefined && valeur(grand) !== undefined, `${petit} et ${grand} : deux constantes de la base`);
    const r = m.modifier('regle_constante', { id: petit }, { valeur: valeur(grand) + (strict ? 0 : 1) });
    refus(r, 409, new RegExp(`${petit.replaceAll('.', '\\.')}[^"]*${grand.replaceAll('.', '\\.')}`));
    assert.deepEqual(contenu(m, 'regle_constante'), avant, `${petit} : rien d'écrit`);
  }
});

test('R367 (R104) : le bonus d’un palier d’entraînement reste au plus le plafond d’entraînement, et la ligne « raté » ne se modifie pas', () => {
  const m = nouvelle();
  const paliers = m.lignes('SELECT * FROM entrainement_palier ORDER BY de_min');
  const plafond = m.ligne("SELECT valeur FROM regle_constante WHERE id = 'entrainement.bonus_max_pct'").valeur;
  const avant = contenu(m, 'entrainement_palier');
  const normal = paliers.find((p) => p.rate === 0);
  const rate = paliers.find((p) => p.rate === 1);
  assert.ok(normal && rate);
  refus(m.modifier('entrainement_palier', { de_min: normal.de_min }, { bonus_acquis_pct: plafond + 1 }), 409, /plafond d’entraînement/);
  refus(m.modifier('entrainement_palier', { de_min: normal.de_min }, { bonus_acquis_pct: 0 }), 400);
  refus(m.modifier('entrainement_palier', { de_min: normal.de_min }, { bonus_acquis_pct: '' }), 400);
  refus(m.modifier('entrainement_palier', { de_min: rate.de_min }, { bonus_acquis_pct: 1 }), 400, /raté/);
  // le plafond lui-même ne passe pas sous le plus haut bonus des paliers
  const haut = Math.max(...paliers.map((p) => p.bonus_acquis_pct ?? 0));
  refus(m.modifier('regle_constante', { id: 'entrainement.bonus_max_pct' }, { valeur: haut - 1 }), 409, /plafond d’entraînement/);
  assert.deepEqual(contenu(m, 'entrainement_palier'), avant);
  // un bonus valable : le texte « brut » est refait par le service (jamais saisi), au format qu'il a dans l'import
  const ecrit = Math.min(plafond, normal.bonus_acquis_pct + 1);
  ok(m.modifier('entrainement_palier', { de_min: normal.de_min }, { bonus_acquis_pct: ecrit }));
  assert.equal(m.ligne('SELECT resultat_brut FROM entrainement_palier WHERE de_min = ?', normal.de_min).resultat_brut, resultatDeLEntrainement(ecrit));
});

test('R367 : le bonus d’initiative ne décroît pas avec l’Agilité ; son écriture « brute » est refaite', () => {
  const m = nouvelle();
  const [un, deux] = m.lignes('SELECT * FROM initiative_agilite ORDER BY agilite');
  const avant = contenu(m, 'initiative_agilite');
  refus(m.modifier('initiative_agilite', { agilite: un.agilite }, { bonus: deux.bonus + 1 }), 409, /ne peut pas être inférieur/);
  refus(m.modifier('initiative_agilite', { agilite: un.agilite }, { bonus: 1.5 }), 400);
  refus(m.modifier('initiative_agilite', { agilite: un.agilite }, { bonus: '' }), 400);
  assert.deepEqual(contenu(m, 'initiative_agilite'), avant);
  for (const nouveau of [deux.bonus - 3, deux.bonus - 1]) {
    ok(m.modifier('initiative_agilite', { agilite: un.agilite }, { bonus: nouveau }));
    const l = m.ligne('SELECT bonus FROM initiative_agilite WHERE agilite = ?', un.agilite);
    assert.equal(l.bonus, nouveau);
    // l'écriture « +N initiative » n'est plus stockée (0187) : elle se rend du bonus
    assert.equal(m.regles().document.initiative.find((i) => i.agilite === un.agilite).bonus_brut, bonusBrutDInitiative(nouveau));
  }
  // un bonus négatif, nul, positif : le signe s'écrit toujours
  assert.equal(bonusBrutDInitiative(-2), '-2 initiative');
  assert.match(bonusBrutDInitiative(0), /^\+0 /);
  assert.match(bonusBrutDInitiative(3), /^\+3 /);
});

test('R367 : les paliers de résistance ne se recouvrent pas et ne laissent aucun trou hors de la zone neutre ; effet et multiplicateur vont ensemble', () => {
  const m = nouvelle();
  const rangs = m.lignes('SELECT * FROM resistance_palier ORDER BY ordre');
  assert.equal(rangs.length, 6);
  const avant = contenu(m, 'resistance_palier');
  const essai = (ops, statut, motif) => {
    refus(m.ecrire(ops.map(([id, valeurs]) => ({ op: 'modifier', table: 'resistance_palier', cle: { id }, valeurs }))), statut, motif);
    assert.deepEqual(contenu(m, 'resistance_palier'), avant, 'rien d’écrit');
  };
  const [haut, deuxieme, , , , bas] = rangs;
  const avantBas = rangs.at(-2);
  essai([[deuxieme.id, { valeur_min: deuxieme.valeur_max + 1 }]], 422, /règle de la base/); // min > max : la contrainte du schéma, avant notre contrôle
  essai([[deuxieme.id, { valeur_max: haut.valeur_min }]], 409, /se recouvrent/);
  essai([[bas.id, { valeur_max: bas.valeur_max - 1 }]], 409, /un trou/); // l'écart n'est pas la zone neutre
  essai([[haut.id, { valeur_max: haut.valeur_min + 5 }]], 409, /borne haute/); // l'immunité n'a pas de borne haute
  essai([[bas.id, { valeur_min: bas.valeur_max - 5 }]], 409, /borne basse/); // la sensibilité n'a pas de borne basse
  essai([[deuxieme.id, { valeur_min: null, valeur_max: null }]], 422, /règle de la base/); // la contrainte du schéma : au moins une borne
  essai([[deuxieme.id, { multiplicateur: -1 }]], 400);
  // un multiplicateur sans écriture sûre demande l'effet dans le même lot
  essai([[deuxieme.id, { multiplicateur: 0.4 }]], 400, /écriture sûre/);
  // deux paliers qui bougent ensemble : l'état après le lot est contigu, le lot passe (la frontière descend d'un cran)
  ok(m.ecrire([
    { op: 'modifier', table: 'resistance_palier', cle: { id: avantBas.id }, valeurs: { valeur_min: bas.valeur_max } },
    { op: 'modifier', table: 'resistance_palier', cle: { id: bas.id }, valeurs: { valeur_max: bas.valeur_max - 1 } },
  ]));
  // l'effet suit le multiplicateur quand l'écriture est sûre ; sinon il s'écrit à la main
  ok(m.modifier('resistance_palier', { id: deuxieme.id }, { multiplicateur: 0.25 }));
  assert.equal(m.ligne('SELECT effet_brut FROM resistance_palier WHERE id = ?', deuxieme.id).effet_brut, effetDeResistance(0.25));
  ok(m.modifier('resistance_palier', { id: deuxieme.id }, { multiplicateur: 0.4, effet_brut: 'dégâts subis x0,4' }));
  assert.equal(m.ligne('SELECT effet_brut FROM resistance_palier WHERE id = ?', deuxieme.id).effet_brut, 'dégâts subis x0,4');
});

test('R367 : le format des écritures « brutes » refaites par le service est celui de l’import, ligne par ligne', () => {
  const db = baseDImport();
  const lignes = (sql) => db.prepare(sql).all().map((l) => ({ ...l }));
  for (const p of lignes('SELECT bonus_acquis_pct AS pct, resultat_brut AS brut FROM entrainement_palier WHERE rate = 0')) assert.equal(resultatDeLEntrainement(p.pct), p.brut);
  for (const r of lignes('SELECT multiplicateur AS mult, effet_brut AS brut FROM resistance_palier')) assert.equal(effetDeResistance(r.mult), r.brut);
});

test('R367 : l’état d’import respecte toutes les bornes et cohérences (le service ne refuse pas ce qu’il a reçu)', () => {
  const db = baseDImport();
  const lignes = (sql) => db.prepare(sql).all().map((l) => ({ ...l }));
  assert.deepEqual(fautesDesNiveaux(lignes('SELECT * FROM niveau_global')), []);
  assert.deepEqual(fautesDesSeuils(lignes('SELECT * FROM seuil_niveau')), []);
  assert.deepEqual(fautesDesConstantes(lignes('SELECT id, valeur, unite FROM regle_constante')), []);
  assert.deepEqual(fautesDeLInitiative(lignes('SELECT * FROM initiative_agilite')), []);
  assert.deepEqual(fautesDesPaliersDeResistance(lignes('SELECT * FROM resistance_palier')), []);
  const plafond = db.prepare("SELECT valeur FROM regle_constante WHERE id = 'entrainement.bonus_max_pct'").get().valeur;
  assert.deepEqual(fautesDeLEntrainement(lignes('SELECT * FROM entrainement_palier'), plafond), []);
  // les plages du dé d'entraînement (figées) couvrent 1 à 100 sans trou
  const plages = lignes('SELECT de_min, de_max FROM entrainement_palier ORDER BY de_min');
  assert.equal(plages[0].de_min, 1);
  assert.equal(plages.at(-1).de_max, 100);
  plages.slice(1).forEach((p, i) => assert.equal(p.de_min, plages[i].de_max + 1));
});

// ▸ b) une édition change le calcul ------------------------------------------------------------------------------------------------------------------------

test('R367 : la route GET /api/fiche/regles/ rend la base vivante, avec ETag, no-cache et 304 ; une édition, puis son annulation, la changent', async () => {
  const m = nouvelle();
  const premiere = m.regles();
  assert.equal(premiere.statut, 200);
  assert.equal(premiere.cache, 'no-cache');
  assert.match(premiere.etag, /^"[0-9a-f-]+"$/);
  assert.ok(Array.isArray(premiere.document.niveaux) && premiere.document.niveaux.length > 0);
  // le même document que le build (/fiche/regles.json : chargerReglesDeFiche), au JSON près
  assert.deepEqual(premiere.document, JSON.parse(JSON.stringify(reglesDImport())));
  // 304 tant que rien ne change, et la clé ne bouge pas
  const inchangee = m.regles({ 'if-none-match': premiere.etag });
  assert.equal(inchangee.statut, 304);
  assert.equal(inchangee.etag, premiere.etag);
  assert.equal(m.regles().etag, premiere.etag);

  // une modification d'une valeur du moteur : la route rend la nouvelle valeur, avec un autre ETag (le navigateur n'a plus de 304)
  const constante = 'entrainement.bonus_max_pct';
  const avant = m.ligne('SELECT valeur FROM regle_constante WHERE id = ?', constante).valeur;
  const proposition = ok2(await m.appel('POST', '/api/edition/lots/', unLot([{ table: 'regle_constante', cle: { id: constante }, operation: 'modifier', avant: { valeur: avant }, apres: { valeur: avant + 1 } }])), 201);
  const applique = ok2(await m.appel('POST', `/api/edition/lots/${proposition.id}/appliquer/`, {}), 200);
  const apres = m.regles({ 'if-none-match': premiere.etag });
  assert.equal(apres.statut, 200, 'l’ETag d’avant ne vaut plus');
  assert.notEqual(apres.etag, premiere.etag);
  assert.equal(apres.document.constantes[constante], avant + 1);
  assert.equal(premiere.document.constantes[constante], avant);

  // l'annulation du lot (ligne remise) : la route redevient exacte
  const annule = ok2(await m.appel('POST', `/api/edition/lots/${applique.id}/annuler/`, {}), 200);
  assert.equal(annule.etat, 'annule');
  const retour = m.regles();
  assert.equal(retour.document.constantes[constante], avant);
  assert.deepEqual(retour.document, premiere.document);

  // un lot refusé (cohérence) n'écrit rien : la clé ne bouge pas
  const stable = m.regles().etag;
  refus(m.modifier('regle_constante', { id: constante }, { valeur: 0 }), 400);
  assert.equal(m.regles().etag, stable);
  // une édition par la route d'édition : la route la lit aussitôt
  ok(m.modifier('regle_constante', { id: constante }, { valeur: avant + 2 }));
  assert.equal(m.regles().document.constantes[constante], avant + 2);
  // sans base : 503 ; une autre méthode : 405
  assert.equal(traiter({ methode: 'GET', chemin: '/api/fiche/regles/', entetes: {} }, { base: () => null, etat: () => ({}), edition: true }).statut, 503);
  assert.equal(m.appel('POST', '/api/fiche/regles/', {}).statut, 405);
});

const ok2 = (r, statut) => {
  assert.equal(r.statut, statut, JSON.stringify(r.corps));
  return r.corps;
};
const unLot = (operations) => ({ format: FORMAT_DU_LOT, titre: `Lot des valeurs du moteur ${(n += 1)}`, nature: 'code', operations });

test('R367 : une valeur modifiée change le calcul du moteur (niveaux, constante, initiative, résistance) lu par la route', () => {
  const m = nouvelle();
  const avantRegles = m.regles().document;

  // niveaux : l'XP du niveau 2 monte, le personnage qui avait cette XP reste au niveau 1 (niveauGlobal) ; la puissance magique obtenue change (puissanceMagique)
  const niveaux = avantRegles.niveaux;
  const deux = niveaux.find((x) => x.niveau === 2);
  const xpAvant = deux.xp_min;
  assert.equal(niveauGlobal(avantRegles, xpAvant), 2);
  ok(m.modifier('niveau_global', { niveau: 2 }, { xp_min: xpAvant + 1 }));
  const apresNiveaux = m.regles().document;
  assert.equal(niveauGlobal(apresNiveaux, xpAvant), 1, 'le moteur lit la nouvelle XP');
  const avecPuissance = niveaux.filter((x) => x.puissance_magique);
  const premierePuissance = avecPuissance[0];
  const derniere = avecPuissance.at(-1);
  // la puissance du dernier niveau qui en donne une : un cran de moins, tant qu'elle reste supérieure à celle d'avant
  assert.equal(puissanceMagique(apresNiveaux, derniere.niveau), derniere.puissance_magique);
  const reduite = derniere.puissance_magique - 1;
  assert.ok(reduite >= (avecPuissance.at(-2)?.puissance_magique ?? 1), 'un cran de moins reste au-dessus de la puissance précédente');
  ok(m.modifier('niveau_global', { niveau: derniere.niveau }, { puissance_magique: reduite }));
  assert.equal(puissanceMagique(m.regles().document, derniere.niveau), reduite);
  assert.notEqual(premierePuissance, undefined);

  // constante : le plafond d'entraînement lu par le moteur
  const plafond = avantRegles.constantes['entrainement.bonus_max_pct'];
  assert.equal(entrainementDe(avantRegles, {}).valeurMax, plafond);
  ok(m.modifier('regle_constante', { id: 'entrainement.bonus_max_pct' }, { valeur: plafond + 5 }));
  assert.equal(entrainementDe(m.regles().document, {}).valeurMax, plafond + 5);

  // initiative : le bonus de l'Agilité d'une fiche (attributsDe)
  const agilite = avantRegles.initiative[1];
  const fiche = { xp: 0, caracteristiques: [{ caracteristique_id: 'agilite', base: agilite.agilite, croix: 0 }] };
  assert.equal(attributsDe(avantRegles, fiche).initiativeBonus, agilite.bonus);
  ok(m.modifier('initiative_agilite', { agilite: agilite.agilite }, { bonus: agilite.bonus + 1 }));
  const initiative = m.regles().document;
  assert.equal(attributsDe(initiative, fiche).initiativeBonus, agilite.bonus + 1);
  assert.equal(initiative.initiative.find((i) => i.agilite === agilite.agilite).bonus_brut, bonusBrutDInitiative(agilite.bonus + 1));

  // résistance : la frontière entre les deux derniers paliers descend d'un cran, la cible de ce cran change de palier (resistancesDe) ; l'effet suit le multiplicateur
  const paliers = avantRegles.resistance_paliers;
  const [bas, avantBas] = [paliers.at(-1), paliers.at(-2)];
  const crans = bas.max;
  const magie = { ...avantRegles.magies[0], resistances: [{ type: 'etat', id: avantRegles.etats[0].id, crans }] };
  const reglesDeLEssai = (regles) => ({ ...regles, magies: [magie, ...regles.magies.slice(1)] });
  const ficheMagie = { magie_innee_id: magie.id };
  const palierDe = (regles) => resistancesDe(reglesDeLEssai(regles), ficheMagie).paliers.find((p) => p.cibles.length)?.id;
  assert.equal(palierDe(avantRegles), bas.id);
  ok(m.ecrire([
    { op: 'modifier', table: 'resistance_palier', cle: { id: avantBas.id }, valeurs: { valeur_min: crans } },
    { op: 'modifier', table: 'resistance_palier', cle: { id: bas.id }, valeurs: { valeur_max: crans - 1 } },
  ]));
  assert.equal(palierDe(m.regles().document), avantBas.id, 'la même somme de crans mène à un autre palier');
  const [haut] = paliers;
  ok(m.modifier('resistance_palier', { id: haut.id }, { multiplicateur: 5 }));
  const effet = m.regles().document.resistance_paliers.find((p) => p.id === haut.id);
  assert.equal(effet.multiplicateur, 5);
  assert.equal(effet.effet, effetDeResistance(5));
  assert.equal(resistancesDe(reglesDeLEssai(m.regles().document), ficheMagie).paliers.find((p) => p.id === haut.id).effet, effetDeResistance(5));
});

test('R367 : les seuils par niveau et le niveau suivent dans les vues de la base (v_niveau, v_personnage_niveau) et les contrôles d’une fiche', () => {
  const m = nouvelle();
  // niveau : un personnage à l'XP exacte du niveau 2 passe au niveau 1 quand l'XP du niveau 2 monte (v_personnage_niveau)
  const deux = m.ligne('SELECT xp_min FROM niveau_global WHERE niveau = 2');
  const race = m.ligne('SELECT id FROM race ORDER BY id LIMIT 1').id;
  const metier = m.ligne('SELECT id FROM metier ORDER BY id LIMIT 1').id;
  const { personnage } = enregistrerFiche(m.db, { ...ficheVide('Essai du lot'), race_id: race, metier_id: metier, xp: deux.xp_min });
  assert.equal(niveauDe(m.db, personnage.id).niveau_global, 2);
  const controlesAvant = controlesDe(m.db, personnage.id);
  const avant = lireFiche(m.db, personnage.id, null);
  const ligneAvant = m.ligne('SELECT * FROM personnage WHERE id = ?', personnage.id);
  ok(m.modifier('niveau_global', { niveau: 2 }, { xp_min: deux.xp_min + 1 }));
  assert.equal(niveauDe(m.db, personnage.id).niveau_global, 1, 'v_personnage_niveau lit la nouvelle XP');
  assert.notDeepEqual(controlesDe(m.db, personnage.id), controlesAvant, 'les contrôles de la fiche suivent la règle');
  // R42 et voisines : la fiche est toujours là, lisible, enregistrée comme avant (non réécrite)
  assert.deepEqual(m.ligne('SELECT * FROM personnage WHERE id = ?', personnage.id), ligneAvant);
  assert.deepEqual(lireFiche(m.db, personnage.id, null), avant);

  // seuil : la somme des caractéristiques d'une fiche au niveau 1 doit valoir le seuil ; le seuil monte, le contrôle apparaît (v_personnage_controle)
  const seuil = m.ligne("SELECT niveau_min, valeur FROM seuil_niveau WHERE regle = 'caracteristiques_total' ORDER BY niveau_min LIMIT 1");
  const cles = m.lignes('SELECT id FROM caracteristique ORDER BY ordre').map((c) => c.id);
  const bases = cles.map((_, i) => Math.floor(seuil.valeur / cles.length) + (i < seuil.valeur % cles.length ? 1 : 0));
  assert.ok(bases.every((b) => b >= 1 && b <= 4), 'une répartition possible des bases');
  const juste = enregistrerFiche(m.db, {
    ...ficheVide('Essai des seuils'), race_id: race, metier_id: metier, xp: 0, caracteristiques: cles.map((c, i) => ({ caracteristique_id: c, base: bases[i], croix: 0 })),
  }).personnage;
  const regle = (id) => controlesDe(m.db, id).filter((c) => c.regle === 'caracteristiques_total');
  assert.deepEqual(regle(juste.id), [], 'la somme des bases vaut le seuil : aucun contrôle');
  const ligneJuste = m.ligne('SELECT * FROM personnage WHERE id = ?', juste.id);
  ok(m.modifier('seuil_niveau', { regle: 'caracteristiques_total', niveau_min: seuil.niveau_min }, { valeur: seuil.valeur + 1 }));
  assert.equal(regle(juste.id).length, 1, 'le contrôle suit le nouveau seuil');
  assert.equal(m.ligne('SELECT caracteristiques_total AS v FROM v_niveau WHERE niveau = 1').v, seuil.valeur + 1, 'v_niveau lit le seuil');
  assert.deepEqual(m.ligne('SELECT * FROM personnage WHERE id = ?', juste.id), ligneJuste, 'la fiche n’est pas réécrite');
});

// ▸ d) les valeurs des décisions se lisent dans la base d'import, et restent modifiables (R367 est la plus récente) --------------------------------------------

test('R367 plus récente que R327, R41, R16, R73, R104, R155, R203, R225 : leurs valeurs du jour se lisent à l’import, et se modifient', () => {
  const db = baseDImport();
  const un = (sql, ...p) => db.prepare(sql).get(...p);
  // R327 : les constantes de la fiche (les 11 groupes confirmés) existent dans la base d'import, dans leurs bornes
  for (const id of ['barriere.diviseur_chakra', 'entrainement.bonus_max_pct', 'entrainement.competences_max', 'potentiel_illimite.sante_max_par_niveau', 'caracteristique.base_min',
    'caracteristique.base_max', 'caracteristique.bonus_magie_innee', 'competence.acquis_max_par_point_caracteristique', 'ceinture.exemplaires_par_emplacement',
    'inventaire.force_tout_l_inventaire', 'maitrise_arme.des_sans_maitrise']) {
    const c = un('SELECT id, valeur, unite FROM regle_constante WHERE id = ?', id);
    assert.ok(c, `R327 : ${id}`);
    assert.deepEqual(fautesDesConstantes([{ ...c }]), []);
  }
  // R16 : la puissance magique 5 vient au niveau 16 dans le guide (niveau_global), et la feuille la met plus haut (seuil_niveau)
  const p5 = un('SELECT niveau FROM niveau_global WHERE puissance_magique = 5');
  assert.ok(p5, 'R16 : un niveau donne la puissance magique 5');
  assert.ok(un("SELECT niveau_min FROM seuil_niveau WHERE regle = 'puissance_magique_max' AND valeur = 5").niveau_min >= p5.niveau, 'R16 : la feuille ne la donne pas avant le guide');
  // R73 : les bornes du dé bonus d'un niveau (au moins 1, au plus son maximum)
  for (const l of db.prepare('SELECT niveau, de_attributs_min AS mn, de_attributs_max AS mx FROM niveau_global WHERE de_attributs_bonus IS NOT NULL').all()) assert.ok(l.mn >= 1 && l.mn <= l.mx, `R73 : niveau ${l.niveau}`);
  // R155 : six paliers de résistance, l'immunité sans borne haute, la sensibilité sans borne basse
  assert.equal(un('SELECT count(*) AS n FROM resistance_palier').n, 6);
  // R104 : l'entraînement donne au plus le plafond d'entraînement
  assert.ok(un("SELECT max(bonus_acquis_pct) AS b FROM entrainement_palier").b <= un("SELECT valeur FROM regle_constante WHERE id = 'entrainement.bonus_max_pct'").valeur);
  // R203 : plancher <= base <= plafond de la réussite critique ; R225 : la santé par niveau d'un Potentiel Illimité
  assert.deepEqual(fautesDesConstantes(db.prepare("SELECT id, valeur, unite FROM regle_constante WHERE id LIKE 'critique.%'").all().map((c) => ({ ...c }))), []);
  // R367 est plus récente : la valeur reste modifiable, la décision R327 n'est pas un verrou (le propriétaire la change sur le site)
  const m = nouvelle();
  const avant = m.ligne("SELECT valeur FROM regle_constante WHERE id = 'caracteristique.bonus_magie_innee'").valeur;
  ok(m.modifier('regle_constante', { id: 'caracteristique.bonus_magie_innee' }, { valeur: avant + 1 }));
  assert.equal(m.ligne("SELECT valeur FROM regle_constante WHERE id = 'caracteristique.bonus_magie_innee'").valeur, avant + 1);
});
