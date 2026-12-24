// Base vivante d'une instance (dossier db/, voir docs/serveur.md) : une copie de la base des règles que publie le site (site/donnees/maverick.db,
// construite depuis l'extrait), dans laquelle le service écrit les fiches de personnages, les utilisateurs et les groupes (section 13 de
// data/schema.sql) et, sur le site de dev, les modifications des règles et leur journal (section 14). Quand une livraison change les règles, la base
// vivante est refaite : nouvelle copie des règles, puis les lignes des sections 13 et 14 y sont recopiées, colonne par colonne, et les modifications
// en attente du journal sont rejouées sur les nouvelles règles (serveur/edition-journal.mjs). Un don, une spécialité (avec les dons choisis qui en
// dépendent), un sort ou un métier que les nouvelles règles n'ont plus est retiré des fiches qui l'utilisent, avec une note datée dans chacune (décision
// R42 : serveur/fiches-retraits.mjs ; la liste dans vivante.json, rendue par /api/etat). Toute autre ligne qui ne passe pas (une fiche cite une race, une
// classe, une magie… disparue, une colonne remplie n'existe plus — sauf une colonne que les règles retirent exprès, COLONNES_RETIREES de
// src/lib/fiche-format.mjs : le statut des fiches, migration 0038, perdu sans bloquer —, une contrainte a changé) fait garder la base en place telle quelle, et l'erreur dit
// pourquoi. Une table que les règles retirent de la section 13 (TABLES_RETIREES de src/lib/fiche-format.mjs) n'est plus recopiée : ses lignes sont
// converties (CONVERSIONS : personnage_progression, migration 0045, devient la somme des gains de niveau, personnage.gains_sante et gains_chakra,
// décision R73 ; personnage_armure, migration 0055, devient l'armure de la fiche, la pièce devenue l'armure complète et chaque autre pièce notées
// dans la fiche, décision R95 ; personnage_bouclier_materiau, migration 0060, devient la matière du bouclier, chaque autre matériau noté, décision R96 ;
// personnage_maitrise_arme, migration 0076, ses dés notés avec l'arme choisie de R119 en une ligne datée, aucun choix posé, décision R153),
// l'armure d'une fiche d'avant la migration 0080 (une armure et son élément) devient l'armure élémentaire, et une armure « Familier » ou une armure
// élémentaire d'une magie absente ou trop lourde pour le poids portable est retirée et notée (décision R165 : retirerLesArmuresHorsRegle de
// serveur/fiches-retraits.mjs, à chaque reconstruction ; le poids, lib/poids-portable-db.mjs),
// et les lignes qu'une table garde mais que ses nouvelles règles refusent ne sont pas recopiées (LIGNES_ECARTEES : un accessoire de la Ceinture ou
// d'« Autre », un effet hors table seul, décision R97), notées dans la fiche comme ce que perd une ligne gardée (son nom, son effet hors table) ; une
// arme du catalogue qui porte un élément (décision R167, migration 0081) est écrite convertie (COLONNES_CONVERTIES) ; jamais perdues sans le dire. Une base remplacée qui avait des lignes est d'abord archivée (db/archives/, les ARCHIVES_GARDEES
// dernières) : l'archive garde donc la base d'avant les retraits et les conversions.
// Métriques : `evenement` (facultatif, serveur/metriques.mjs) reçoit la durée du rejeu du journal, des retraits des fiches et de l'archivage.
// Node seulement (node:sqlite), sans dépendance.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  accessoiresGardes, acquisRetires, armeDAvant, armeElementaireRetiree, colonnesDeLaSourceDeMaitrise, armureDesArmures, COLONNES_DE_L_ARMURE, COLONNES_DEPLACEES, COLONNES_RETIREES, entrainementEnLignes, maitrisesDAvant, matiereDuBouclier,
  retraitsDeLArmure, retraitsDuBouclier, TABLES_FICHES, TABLES_RETIREES,
} from '../src/lib/fiche-format.mjs';
import { CLASSES_DE_TABLES, TABLES_DU_JOURNAL, classeDeLaTable } from '../src/lib/tables-de-la-base.mjs';
import { rejouerLeJournal } from './edition.mjs';
import { instant as ecrireInstant } from './instant.mjs';
import { sha256 } from './partage.mjs';
import { empreinteLogique } from './empreintes.mjs';
import { noterLesMigrationsRecues } from './structure-sur-place.mjs';
import { noterLesRetraits, nouveauxRetraitsDeFiches, retirerLesArmuresHorsRegle, retirerLesManquants } from './fiches-retraits.mjs';
import { retirerLesElementsManquants } from './fiches-retraits-elements.mjs';
import { poidsPortableDeLaBase } from '../src/lib/poids-portable-db.mjs';

/** Tables de la section 13 (« PERSONNAGES ») de data/schema.sql : définies dans src/lib/fiche-format.mjs (le journal en tire ses tables interdites). */
export { TABLES_FICHES };
/**
 * Tables de la section 14 (« ÉDITION ») : le journal des modifications faites depuis le site de dev (serveur/edition-journal.mjs) et le brouillon de
 * la note de version (page /mise-a-jour/, serveur/notes-de-version.mjs).
 */
export const TABLES_EDITION = TABLES_DU_JOURNAL;
/** Ce que le service écrit et qui survit à un changement de règles : les fiches, puis le journal des modifications. */
export const TABLES_VIVANTES = Object.freeze([...TABLES_FICHES, ...TABLES_EDITION]);

/**
 * Conversion des lignes d'une table que les règles ont retirée (TABLES_RETIREES), de la base `ancienne` (attachée) vers les nouvelles règles (`main`),
 * après la copie des tables encore présentes. personnage_progression (une ligne par niveau atteint) : la somme par fiche, points du niveau plus le dé sur
 * la santé, le chakra ou les deux, un résultat absent comptant 0 (décision R73 ; la même que la migration 0045 et que gainsDeLaProgression de
 * src/lib/fiche-format.mjs). personnage_armure (une armure par emplacement) : l'armure de la fiche est la ligne de son premier emplacement, l'armure
 * complète d'abord (décision R95 ; la même que la migration 0055 et que armureDesArmures) ; une pièce gardée qui devient l'armure complète, et chaque
 * autre pièce qui ne porte pas la même armure (ou pas la même amélioration, le même élément), un retrait rangé dans `retraits` (retraitsDeLArmure,
 * noms lus dans les nouvelles règles) : noterLesRetraits en écrit la ligne datée dans les notes, marque la fiche modifiée et la liste dans /api/etat,
 * avec ceux de la décision R42. personnage_maitrise_arme (les dés par famille) : décision R153, noterLesMaitrisesDAvant. Une conversion est une
 * instruction SQL, ou une fonction (db, { retraits }) quand elle retire quelque chose. Une table retirée sans conversion bloque la reconstruction (ses
 * lignes seraient perdues).
 */
export const CONVERSIONS = Object.freeze({
  personnage_progression: `UPDATE main.personnage SET
    gains_sante = (SELECT COALESCE(SUM(pp.points_sante + CASE WHEN pp.de_choix IN ('sante', 'les_deux') THEN COALESCE(pp.de_resultat, 0) ELSE 0 END), 0)
                   FROM ancienne.personnage_progression pp WHERE pp.personnage_id = personnage.id),
    gains_chakra = (SELECT COALESCE(SUM(pp.points_chakra + CASE WHEN pp.de_choix IN ('chakra', 'les_deux') THEN COALESCE(pp.de_resultat, 0) ELSE 0 END), 0)
                    FROM ancienne.personnage_progression pp WHERE pp.personnage_id = personnage.id)
    WHERE id IN (SELECT personnage_id FROM ancienne.personnage_progression)`,
  personnage_armure: (db, { retraits }) => {
    const nom = (table) => {
      const lire = db.prepare(`SELECT nom FROM main."${table}" WHERE id = ?`);
      return (id) => lire.get(id)?.nom ?? null;
    };
    const noms = { armure: nom('armure'), emplacement: nom('armure_emplacement') };
    const parFiche = new Map();
    for (const l of db.prepare('SELECT * FROM ancienne.personnage_armure').all()) {
      if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
      parFiche.get(l.personnage_id).push({ ...l });
    }
    const colonnes = Object.keys(COLONNES_DE_L_ARMURE);
    const ecrire = db.prepare(`UPDATE main.personnage SET ${colonnes.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`);
    const notes = [];
    for (const [id, lignes] of parFiche) {
      const conversion = armureDesArmures(lignes);
      ecrire.run(...colonnes.map((c) => conversion.colonnes[c]), id);
      notes.push([id, retraitsDeLArmure(conversion, noms)]);
    }
    ajouterLesRetraits(db, retraits, notes);
  },
  // le bouclier (décision R96) : la matière est le matériau du premier rang (matiereDuBouclier, comme la migration 0060), chaque autre matériau noté
  personnage_bouclier_materiau: (db, { retraits }) => {
    const nom = db.prepare('SELECT nom FROM main.ressource WHERE id = ?');
    const noms = { ressource: (id) => nom.get(id)?.nom ?? null };
    const parFiche = new Map();
    for (const l of db.prepare('SELECT * FROM ancienne.personnage_bouclier_materiau').all()) {
      if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
      parFiche.get(l.personnage_id).push({ ...l });
    }
    const ecrire = db.prepare('UPDATE main.personnage SET bouclier_materiau_id = ? WHERE id = ?');
    const notes = [];
    for (const [id, lignes] of parFiche) {
      const conversion = matiereDuBouclier(lignes);
      ecrire.run(conversion.materiau_id, id);
      notes.push([id, retraitsDuBouclier(conversion, noms)]);
    }
    ajouterLesRetraits(db, retraits, notes);
  },
  // les maîtrises d'armes (décisions R148, R153) : aucun choix posé, les anciens dés et l'arme choisie notés
  personnage_maitrise_arme: (db, { retraits }) => noterLesMaitrisesDAvant(db, retraits),
});

/** Les accumulateurs de retraits dont les maîtrises d'avant sont déjà notées (une seule ligne par fiche : noterLesMaitrisesDAvant). */
const MAITRISES_NOTEES = new WeakSet();

/**
 * Décision R153 (« Tout remettre à choisir », avec « une note datée de l'ancien tableau ») : range dans `retraits`, pour chaque fiche de `ancienne`, un
 * descripteur « maitrises_armes » (maitrisesDAvant de src/lib/fiche-format.mjs) avec ses anciens dés par famille (personnage_maitrise_arme) et l'arme
 * choisie de ses choix d'acquis (personnage_acquis_choix.arme_famille_id, décision R119, retirée par R152) ; noterLesRetraits en écrit la ligne datée à
 * la fin des notes. Aucun choix de maîtrise n'est posé (personnage_maitrise_choix reste vide) ; les lignes des choix d'acquis sont recopiées sans la
 * colonne, leur compétence gardée (R152). Appelée par la conversion de la table et par celle de la colonne : une base d'avant la migration 0067 n'a que
 * la table, et une fiche peut n'avoir qu'une arme choisie ; une seule ligne par fiche (une seule fois par accumulateur). Noms, dés et ordre des familles
 * lus dans les nouvelles règles, sinon dans l'ancienne base.
 */
function noterLesMaitrisesDAvant(db, retraits) {
  if (MAITRISES_NOTEES.has(retraits)) return;
  MAITRISES_NOTEES.add(retraits);
  const parFiche = new Map();
  const de = (id) => {
    if (!parFiche.has(id)) parFiche.set(id, { maitrises: [], armes: [] });
    return parFiche.get(id);
  };
  if (colonnes(db, 'ancienne', 'personnage_maitrise_arme').length) {
    for (const l of db.prepare('SELECT personnage_id, arme_famille_id, des FROM ancienne.personnage_maitrise_arme ORDER BY personnage_id, arme_famille_id').all()) {
      de(l.personnage_id).maitrises.push({ arme_famille_id: l.arme_famille_id, des: l.des });
    }
  }
  if (colonnes(db, 'ancienne', 'personnage_acquis_choix').includes('arme_famille_id')) {
    for (const l of db.prepare(`SELECT personnage_id, source, arme_famille_id FROM ancienne.personnage_acquis_choix WHERE arme_famille_id IS NOT NULL
      ORDER BY personnage_id, source, rang, competence_id`).all()) {
      de(l.personnage_id).armes.push({ source: l.source, arme_famille_id: l.arme_famille_id });
    }
  }
  if (!parFiche.size) return;
  const familles = ['main', 'ancienne'].map((b) => db.prepare(`SELECT nom, de_brut AS de, ordre FROM ${b}.arme_famille WHERE id = ?`));
  const dons = ['main', 'ancienne'].map((b) => db.prepare(`SELECT k.nom, c.nom AS classe FROM ${b}.capacite k LEFT JOIN ${b}.classe c ON c.id = k.classe_id WHERE k.id = ?`));
  const premier = (requetes) => (id) => {
    for (const r of requetes) {
      const l = r.get(id);
      if (l) return { ...l };
    }
    return null;
  };
  const noms = { famille: premier(familles), don: premier(dons) };
  ajouterLesRetraits(db, retraits, [...parFiche].map(([id, x]) => [id, [maitrisesDAvant(x.maitrises, x.armes, noms)].filter(Boolean)]));
}

/**
 * Lignes qu'une table de la section 13 garde mais que ses nouvelles règles refusent, par table : { ou (prédicat SQL des lignes à NE PAS recopier, valable
 * sur l'ancienne et la nouvelle forme de la table), noter (db, retraits) : range dans `retraits` ce que la copie perd, lu dans `ancienne` avant elle }.
 * personnage_accessoire (décision R97, migration 0060) : un accessoire de la Ceinture ou d'« Autre », ou sans effet de la table (effet hors table seul),
 * n'est pas recopié ; il est noté, comme le nom ou l'effet hors table qu'un accessoire gardé perd (COLONNES_RETIREES), par accessoiresGardes.
 * personnage_arme (décision R167, migration 0081 : CHECK « une arme du catalogue OU une arme élémentaire ») : une arme du catalogue qui porte un
 * élément n'est pas recopiée telle quelle ; la conversion de la colonne retirée amelioration_elementaire_id (COLONNES_CONVERTIES, juste après la copie)
 * l'écrit dans sa nouvelle forme et note ce qu'elle perd (convertirLesArmesDAvant) : rien n'est noté ici.
 */
export const LIGNES_ECARTEES = Object.freeze({
  personnage_accessoire: Object.freeze({
    ou: "emplacement IN ('ceinture', 'autre') OR accessoire_effet_id IS NULL",
    noter: (db, retraits) => {
      const cols = colonnes(db, 'ancienne', 'personnage_accessoire');
      if (!cols.includes('nom') && !cols.includes('texte')) {
        // l'ancienne base est déjà au format de 0060 : aucune ligne n'y est refusée
        if (!db.prepare(`SELECT 1 FROM ancienne.personnage_accessoire WHERE ${LIGNES_ECARTEES.personnage_accessoire.ou} LIMIT 1`).get()) return;
      }
      const libelle = db.prepare('SELECT libelle FROM main.accessoire_effet WHERE id = ?');
      const noms = { accessoire: (id) => libelle.get(id)?.libelle ?? null };
      const parFiche = new Map();
      for (const l of db.prepare('SELECT * FROM ancienne.personnage_accessoire ORDER BY personnage_id, emplacement').all()) {
        if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
        parFiche.get(l.personnage_id).push({ ...l });
      }
      ajouterLesRetraits(db, retraits, [...parFiche].map(([id, lignes]) => [id, accessoiresGardes(lignes, noms).retraits]));
    },
  }),
  // décision R401 (migration 0165) : une ligne qui porte une arme élémentaire absente des nouvelles règles (les anciennes sont toutes retirées : « Retirée de la
  // fiche ») n'est pas recopiée ; une ligne d'une arme du catalogue qui porte un élément (avant 0081) est écrite convertie par convertirLesArmesDAvant
  personnage_arme: Object.freeze({
    ou: 'arme_elementaire_id IS NOT NULL AND (arme_id IS NOT NULL OR arme_elementaire_id NOT IN (SELECT id FROM main.arme_elementaire))',
    noter: (db, retraits) => {
      if (!colonnes(db, 'ancienne', 'personnage_arme').includes('arme_elementaire_id')) return;
      const nom = colonnes(db, 'ancienne', 'arme_elementaire').includes('nom') ? db.prepare('SELECT nom FROM ancienne.arme_elementaire WHERE id = ?') : null;
      const parFiche = new Map();
      for (const l of db.prepare(`SELECT personnage_id, rang, arme_elementaire_id FROM ancienne.personnage_arme
        WHERE arme_id IS NULL AND arme_elementaire_id IS NOT NULL AND arme_elementaire_id NOT IN (SELECT id FROM main.arme_elementaire)
        ORDER BY personnage_id, rang`).all()) {
        if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
        parFiche.get(l.personnage_id).push(armeElementaireRetiree({ ...l }, nom?.get(l.arme_elementaire_id)?.nom ?? null));
      }
      ajouterLesRetraits(db, retraits, [...parFiche]);
    },
  }),
});

/**
 * Décisions R167 (migration 0081) et R401 : les armes des fiches d'une base vivante d'avant (un élément posé sur une arme du catalogue, l'amélioration de
 * l'élément) dans la forme d'aujourd'hui, par armeDAvant de src/lib/fiche-format.mjs (l'élément est retiré et noté, l'arme garde matériau et amélioration ;
 * amélioration de l'élément sans élément : retirée). Les lignes écartées de la copie (LIGNES_ECARTEES) sont écrites converties, sauf celles d'une ancienne
 * arme élémentaire sans arme du catalogue (notées par LIGNES_ECARTEES) ; chaque perte est rangée dans `retraits` (une ligne datée par arme : noterLesRetraits).
 * Noms et familles lus dans les nouvelles règles, sinon dans l'ancienne base.
 */
function convertirLesArmesDAvant(db, retraits) {
  const premier = (requetes) => (x) => {
    for (const r of requetes) {
      const l = r.get(x);
      if (l) return { ...l };
    }
    return null;
  };
  const arme = premier(['main', 'ancienne'].map((b) => db.prepare(`SELECT a.nom, coalesce(mf.nom, af.nom) AS famille
    FROM ${b}.arme a LEFT JOIN main.arme_famille mf ON mf.id = a.famille_id LEFT JOIN ancienne.arme_famille af ON af.id = a.famille_id WHERE a.id = ?`)));
  const armeElementaire = premier(['main', 'ancienne'].map((b) => db.prepare(`SELECT nom FROM ${b}.arme_elementaire WHERE id = ?`)));
  const niveau = premier(['main', 'ancienne'].map((b) => db.prepare(`SELECT niveau FROM ${b}.amelioration_equipement WHERE id = ?`)));
  const noms = { arme, armeElementaire, niveau: (x) => niveau(x)?.niveau ?? null };
  const cibles = colonnes(db, 'main', 'personnage_arme');
  const ecartee = db.prepare(`SELECT 1 FROM ancienne.personnage_arme WHERE personnage_id = ? AND rang = ? AND (${LIGNES_ECARTEES.personnage_arme.ou})`);
  const parFiche = new Map();
  for (const l of db.prepare('SELECT * FROM ancienne.personnage_arme ORDER BY personnage_id, rang').all()) {
    const { ligne, retrait } = armeDAvant({ ...l }, noms);
    if (ecartee.get(l.personnage_id, l.rang) && (ligne.arme_id || !ligne.arme_elementaire_id)) {
      const cols = cibles.filter((c) => c in ligne);
      db.prepare(`INSERT INTO main.personnage_arme (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => ligne[c]));
    }
    if (!retrait) continue;
    if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
    parFiche.get(l.personnage_id).push(retrait);
  }
  ajouterLesRetraits(db, retraits, [...parFiche]);
}

/**
 * Range des descripteurs de retrait par fiche (`parFiche` : [[id, descripteurs]]) dans `retraits` (nouveauxRetraitsDeFiches), nom et nature lus dans
 * `ancienne` : une table écartée (LIGNES_ECARTEES) se note pendant la copie, que la fiche y soit déjà recopiée ou non (l'ordre de TABLES_VIVANTES n'y
 * change rien).
 */
function ajouterLesRetraits(db, retraits, parFiche) {
  const lire = db.prepare('SELECT nom, nature FROM ancienne.personnage WHERE id = ?');
  for (const [id, d] of parFiche) {
    const p = d.length ? lire.get(id) : null;
    if (!p) continue;
    if (!retraits.has(id)) retraits.set(id, { personnage: id, nom: p.nom, nature: p.nature, retraits: [] });
    retraits.get(id).retraits.push(...d);
  }
}

/**
 * Recopie les choix de maîtrise d'arme d'une base d'avant la migration 0167 (`ancienne.personnage_maitrise_choix.source` : l'id du don, ou
 * « <classe>#maitrise-arme:<rang> » pour une ligne de classe) dans la table d'aujourd'hui (capacite_id, ou classe_id + classe_rang), comme la migration : ligne à
 * ligne, une source qui ne se lit pas comme une ligne de classe est un don, jamais écartée (lib/fiche-format.mjs#colonnesDeLaSourceDeMaitrise).
 */
function copierLesChoixDeMaitriseDAvant(db) {
  const ecrire = db.prepare('INSERT INTO main.personnage_maitrise_choix (personnage_id, capacite_id, classe_id, classe_rang, rang, arme_famille_id) VALUES (?, ?, ?, ?, ?, ?)');
  for (const l of db.prepare('SELECT personnage_id, source, rang, arme_famille_id FROM ancienne.personnage_maitrise_choix ORDER BY personnage_id, source, rang').all()) {
    const c = colonnesDeLaSourceDeMaitrise(l.source) ?? { capacite_id: String(l.source) };
    ecrire.run(l.personnage_id, c.capacite_id ?? null, c.classe_id ?? null, c.classe_rang ?? null, l.rang, l.arme_famille_id);
  }
}

/**
 * Colonnes que les règles ont retirées (COLONNES_RETIREES) et dont le contenu ne se perd pas sans le dire, par table et colonne : une conversion
 * (db, { retraits }) lue dans `ancienne`, faite après la copie des fiches. Décision R104 (migration 0062) : `personnage.entrainement`, le texte libre de
 * R71, devient une ligne de texte de l'entraînement (entrainementEnLignes) ; l'acquis saisi d'une compétence (`personnage_competence.acquis`) se perd,
 * noté, daté, dans la fiche (acquisRetires). Décision R118 (migration 0066) : les NM du MJ d'un sort (`personnage_sort.nm_cadeau`) deviennent ceux de
 * la fiche, `personnage.nm_mj`, leur somme (comme la migration et nmDuMjDesSorts) ; le NM de chaque sort, recopié, ne change pas. Décision R169
 * (migration 0082) : le livre d'un sort (`personnage_sort.nm_livre` = 1) devient une ligne de personnage_livre_sort, rangée dans l'ordre de la liste
 * (comme la migration et livresDesSorts) ; le NM du sort ne change pas. Décisions R152 et R153
 * (migration 0076) : l'arme choisie d'un choix d'acquis (`personnage_acquis_choix.arme_famille_id`) se perd, notée sur la ligne des anciennes maîtrises
 * (noterLesMaitrisesDAvant, une seule fois avec la conversion de personnage_maitrise_arme) ; la compétence du choix reste. Décision R167 (migration
 * 0081) : l'amélioration de l'élément d'une arme (`personnage_arme.amelioration_elementaire_id`) devient le niveau de l'arme élémentaire, ou part, notée
 * (convertirLesArmesDAvant, qui écrit aussi les armes écartées de la copie : LIGNES_ECARTEES).
 */
export const COLONNES_CONVERTIES = Object.freeze({
  personnage: Object.freeze({
    entrainement: (db) => {
      const ecrire = db.prepare('INSERT INTO main.personnage_entrainement (personnage_id, rang, competence_id, valeur, texte) VALUES (?, ?, NULL, NULL, ?)');
      for (const p of db.prepare('SELECT id, entrainement FROM ancienne.personnage WHERE entrainement IS NOT NULL').all()) {
        for (const l of entrainementEnLignes(p.entrainement)) ecrire.run(p.id, l.rang, l.texte);
      }
    },
  }),
  personnage_competence: Object.freeze({
    acquis: (db, { retraits }) => {
      const nom = db.prepare('SELECT nom FROM main.competence WHERE id = ?');
      const noms = { competence: (id) => nom.get(id)?.nom ?? null };
      const parFiche = new Map();
      for (const l of db.prepare('SELECT personnage_id, competence_id, acquis FROM ancienne.personnage_competence WHERE acquis > 0 ORDER BY personnage_id, competence_id').all()) {
        if (!parFiche.has(l.personnage_id)) parFiche.set(l.personnage_id, []);
        parFiche.get(l.personnage_id).push({ ...l });
      }
      ajouterLesRetraits(db, retraits, [...parFiche].map(([id, lignes]) => [id, acquisRetires(lignes, noms)]));
    },
  }),
  personnage_sort: Object.freeze({
    nm_cadeau: (db) => {
      const ecrire = db.prepare('UPDATE main.personnage SET nm_mj = ? WHERE id = ?');
      for (const l of db.prepare('SELECT personnage_id, SUM(nm_cadeau) AS nm FROM ancienne.personnage_sort WHERE nm_cadeau > 0 GROUP BY personnage_id').all()) {
        ecrire.run(l.nm, l.personnage_id);
      }
    },
    // décision R169 (migration 0082) : un livre par sort à nm_livre = 1, rangé dans l'ordre de la liste (comme la migration et livresDesSorts)
    nm_livre: (db) => {
      db.exec(`INSERT INTO main.personnage_livre_sort (personnage_id, sort_id, rang)
        SELECT ps.personnage_id, ps.sort_id,
               (SELECT count(*) FROM ancienne.personnage_sort q WHERE q.personnage_id = ps.personnage_id AND q.nm_livre = 1 AND q.rang <= ps.rang)
        FROM ancienne.personnage_sort ps
        WHERE ps.nm_livre = 1`);
    },
  }),
  personnage_acquis_choix: Object.freeze({
    arme_famille_id: (db, { retraits }) => noterLesMaitrisesDAvant(db, retraits),
  }),
  personnage_arme: Object.freeze({
    amelioration_elementaire_id: (db, { retraits }) => convertirLesArmesDAvant(db, retraits),
  }),
});

/** Les conversions des colonnes retirées (COLONNES_CONVERTIES) que l'ancienne base a encore : rend les problèmes. */
function convertirLesColonnesRetirees(db, retraits) {
  const problemes = [];
  for (const [t, parColonne] of Object.entries(COLONNES_CONVERTIES)) {
    const avant = colonnes(db, 'ancienne', t);
    for (const [c, convertir] of Object.entries(parColonne)) {
      if (!avant.includes(c) || colonnes(db, 'main', t).includes(c)) continue;
      try {
        convertir(db, { retraits });
      } catch (e) {
        problemes.push(`${t}.${c} : ${e.message}`);
      }
    }
  }
  return problemes;
}

/**
 * Les lignes que la migration 0183 a rangées ailleurs (COLONNES_DEPLACEES, TABLES_DEPLACEES ; relecture du 2026-12-14, F5, F11, F12), d'une ancienne base qui
 * a encore l'ancienne forme, reprises dans la nouvelle comme la migration : le sort préparé (les colonnes `prepare*` de personnage_sort, une ligne par sort
 * préparé), le portrait (les quatre colonnes de personnage, une ligne par fiche qui a une image), le dieu choisi (migration 0196), le sac et la ceinture (personnage_inventaire et
 * personnage_ceinture, dans personnage_objet : `nom` copié tel quel). Rien ne change dans le JSON d'une fiche. Une
 * ancienne base déjà à la nouvelle forme n'a rien à convertir. Rend les problèmes.
 */
function convertirLesFormesDAvant(db) {
  const problemes = [];
  const faire = (nom, convertir) => {
    try {
      convertir();
    } catch (e) {
      problemes.push(`${nom} : ${e.message}`);
    }
  };
  const sort = colonnes(db, 'ancienne', 'personnage_sort');
  if (sort.includes('prepare') && colonnes(db, 'main', 'personnage_sort_prepare').length) {
    // les colonnes d'une base d'avant les migrations 0086 (Mode Hyper) et 0089 (critique) : leur valeur de départ
    const c = (nom, defaut) => (sort.includes(nom) ? nom : defaut);
    faire('personnage_sort.prepare', () => db.exec(`INSERT INTO main.personnage_sort_prepare (personnage_id, sort_id, jet, posture_id, hyper, cent, critique)
      SELECT personnage_id, sort_id, ${c('prepare_jet', 'NULL')}, ${c('prepare_posture_id', 'NULL')}, ${c('prepare_hyper', '0')}, ${c('prepare_cent', '0')}, ${c('prepare_critique', 'NULL')}
      FROM ancienne.personnage_sort WHERE prepare = 1`));
  }
  if (colonnes(db, 'ancienne', 'personnage').includes('portrait') && colonnes(db, 'main', 'personnage_portrait').length) {
    faire('personnage.portrait', () => db.exec(`INSERT INTO main.personnage_portrait (personnage_id, image, x, y, zoom)
      SELECT id, portrait, portrait_x, portrait_y, portrait_zoom FROM ancienne.personnage WHERE portrait IS NOT NULL`));
  }
  // le dieu choisi seul (migration 0196, R478) : une ligne de rang 1 ; un dieu absent des règles reste une référence rompue, qui bloque comme avant
  if (colonnes(db, 'ancienne', 'personnage').includes('dieu_choisi_id') && colonnes(db, 'main', 'personnage_dieu').length) {
    faire('personnage.dieu_choisi_id', () => db.exec(`INSERT INTO main.personnage_dieu (personnage_id, dieu_id, rang)
      SELECT id, dieu_choisi_id, 1 FROM ancienne.personnage WHERE dieu_choisi_id IS NOT NULL`));
  }
  for (const [ancienne, lieu] of [['personnage_inventaire', 'sac'], ['personnage_ceinture', 'ceinture']]) {
    if (!colonnes(db, 'ancienne', ancienne).length || !colonnes(db, 'main', 'personnage_objet').length) continue;
    faire(ancienne, () => db.exec(`INSERT INTO main.personnage_objet (personnage_id, lieu, rang, ressource_id, nom, quantite)
      SELECT x.personnage_id, '${lieu}', x.rang, x.ressource_id, x.nom, x.quantite
      FROM ancienne.${ancienne} x`));
  }
  return problemes;
}

/**
 * Convertit les lignes des tables retirées de la base `ancienne` (attachée) dans `db` : rend les problèmes (une conversion qui échoue, ou une table
 * retirée que les nouvelles règles ont encore, ou qui n'a pas de conversion) ; rien n'est perdu sans être dit. Une conversion range ce qu'elle retire
 * d'une fiche dans `retraits` (nouveauxRetraitsDeFiches de serveur/fiches-retraits.mjs).
 */
function convertirLesTablesRetirees(db, retraits) {
  const problemes = [];
  for (const t of Object.keys(TABLES_RETIREES)) {
    if (!colonnes(db, 'ancienne', t).length || !compter(db, 'ancienne', t)) continue; // rien à convertir
    if (colonnes(db, 'main', t).length) {
      // les règles l'ont encore (service et règles qui ne vont pas ensemble : base des règles pas reconstruite) : ses lignes seraient perdues
      problemes.push(`${t} : table retirée par les nouvelles règles (TABLES_RETIREES), mais encore dans la base des règles : ses lignes ne seraient pas reprises`);
      continue;
    }
    if (!CONVERSIONS[t]) {
      problemes.push(`${t} : table retirée sans conversion, ses lignes seraient perdues`);
      continue;
    }
    try {
      if (typeof CONVERSIONS[t] === 'function') CONVERSIONS[t](db, { retraits });
      else db.exec(CONVERSIONS[t]);
    } catch (e) {
      problemes.push(`${t} : ${e.message}`);
    }
  }
  return problemes;
}

/**
 * La version de la LOGIQUE de reconstruction : à augmenter de 1 chaque fois que ce que `preparerBaseVivante` fait d'une base d'avant change, sans que le
 * fichier des règles change — une conversion (CONVERSIONS, COLONNES_CONVERTIES), un retrait (R42 : serveur/fiches-retraits.mjs ; R165 : l'armure), une ligne
 * écartée (LIGNES_ECARTEES), une table ou une colonne retirée (TABLES_RETIREES, COLONNES_RETIREES), le rejeu du journal, un contrôle des fiches. Le service ne
 * refait la base que si l'empreinte logique des règles (serveur/empreintes.mjs#empreinteLogique) ou cette version a changé depuis la dernière reconstruction
 * (vivante.json : `logique`, `reconstruction`) : sans l'augmenter, un changement de cette logique ne s'appliquerait qu'à la prochaine livraison des règles.
 * Une base d'avant ce réglage (vivante.json sans `reconstruction`) garde l'ancienne règle : refaite quand le fichier des règles change.
 */
export const VERSION_DE_LA_RECONSTRUCTION = 3;
// (Pas augmentée pour `migration_recue` : la production porte les fiches des joueurs, on ne refait pas la base pour noter une table. Elle se remplit à la prochaine
// reconstruction naturelle, quand les règles ou le contenu changent ; d'ici là, une table vide veut dire « migrations <= user_version présumées reçues ».)

export const FICHIER_BASE = 'vivante.db';
/** À côté de la base : l'empreinte des règles dont elle est faite (refaite quand elle diffère de celle de la base publiée). */
export const FICHIER_ETAT = 'vivante.json';
export const DOSSIER_ARCHIVES = 'archives';
export const ARCHIVES_GARDEES = 5;

export class ErreurBaseVivante extends Error {
  /** @param {string} message @param {string[]} problemes */
  constructor(message, problemes = []) {
    super(message);
    this.name = 'ErreurBaseVivante';
    this.problemes = problemes;
  }
}

/** Empreinte SHA-256 d'un fichier. */
export function empreinteFichier(chemin) {
  return sha256(readFileSync(chemin));
}

/** Signature d'un fichier sans le lire (change quand il est remplacé ou réécrit) ; null s'il n'existe pas. */
export function signature(chemin) {
  try {
    const s = statSync(chemin);
    return `${s.ino}:${s.size}:${s.mtimeMs}`;
  } catch {
    return null;
  }
}

/**
 * Contenu de vivante.json ({ regles, logique?, reconstruction?, version?, schema, refaite_le, retraits? }), null s'il est absent ou illisible. `regles` :
 * l'empreinte SHA-256 du fichier des règles dont la base est faite ; `logique` : leur empreinte logique (serveur/empreintes.mjs#empreinteLogique) ;
 * `reconstruction` : la VERSION_DE_LA_RECONSTRUCTION de la dernière reconstruction ; `version` : celle du service qui fait tourner la base (« inconnue » si on ne la
 * sait pas) — les trois absentes d'un état écrit avant ce réglage. `retraits` : { le, fiches } de la dernière
 * reconstruction qui a retiré quelque chose des fiches (R42), gardé par les suivantes qui ne retirent rien ; absent s'il n'y en a jamais eu.
 * `tables_regles` (site de dev seulement, option `ombre` de `preparerBaseVivante`) : { table de contenu → 16 premiers caractères de son empreinte } dans les
 * règles dont la base est faite, avant le rejeu du journal : ce que l'essai dans l'ombre compare à celles de la livraison suivante (serveur/essai-dans-l-ombre.mjs).
 */
export function lireEtat(dossier) {
  try {
    return JSON.parse(readFileSync(join(dossier, FICHIER_ETAT), 'utf8'));
  } catch {
    return null;
  }
}

/** Écrit vivante.json d'un coup (fichier provisoire, puis renommé). Exportée pour la base source (serveur/base-source.mjs), qui n'est jamais refaite. */
export function ecrireEtat(dossier, etat) {
  const provisoire = join(dossier, `.${FICHIER_ETAT}.${process.pid}`);
  writeFileSync(provisoire, `${JSON.stringify(etat, null, 2)}\n`);
  renameSync(provisoire, join(dossier, FICHIER_ETAT));
}

const colonnes = (db, schema, table) => db.prepare(`PRAGMA "${schema}".table_info("${table}")`).all().map((c) => c.name);
const compter = (db, schema, table) => db.prepare(`SELECT count(*) AS n FROM "${schema}"."${table}"`).get().n;

/**
 * Clés étrangères rompues d'une table : une entrée par (colonnes, valeur citée absente de la table visée), avec le nombre de lignes.
 * `ou` restreint les lignes contrôlées (« personnage_id = ? », avec `valeurs`).
 */
export function clesRompues(db, table, { schema = 'main', ou = null, valeurs = [] } = {}) {
  const liaisons = new Map();
  for (const f of db.prepare(`PRAGMA "${schema}".foreign_key_list("${table}")`).all()) {
    if (!liaisons.has(f.id)) liaisons.set(f.id, []);
    liaisons.get(f.id).push(f);
  }
  const rompues = [];
  for (const liaison of liaisons.values()) {
    liaison.sort((a, b) => a.seq - b.seq);
    const parent = liaison[0].table;
    const clePrimaire = db.prepare(`PRAGMA "${schema}".table_info("${parent}")`).all().filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name);
    const de = liaison.map((f) => f.from);
    const vers = liaison.map((f, i) => f.to ?? clePrimaire[i]);
    const conditions = [...de.map((c) => `t."${c}" IS NOT NULL`), ...(ou ? [`(${ou})`] : [])].join(' AND ');
    const egalites = de.map((c, i) => `p."${vers[i]}" = t."${c}"`).join(' AND ');
    const valeur = de.map((c) => `t."${c}"`).join(` || ' / ' || `);
    const lignes = db.prepare(`SELECT ${valeur} AS valeur, count(*) AS n FROM "${schema}"."${table}" t
      WHERE ${conditions} AND NOT EXISTS (SELECT 1 FROM "${schema}"."${parent}" p WHERE ${egalites})
      GROUP BY valeur ORDER BY valeur`).all(...valeurs);
    for (const l of lignes) rompues.push({ table, colonnes: de, parent, valeur: l.valeur, lignes: l.n });
  }
  return rompues;
}

/** Les tables des sections 13 et 14 existent dans la copie des règles, et elles y sont vides (le dépôt ne porte aucune fiche ni aucun journal). */
function verifierRegles(db) {
  const problemes = [];
  for (const t of TABLES_VIVANTES) {
    if (!colonnes(db, 'main', t).length) problemes.push(`table ${t} absente`);
    else if (compter(db, 'main', t)) problemes.push(`table ${t} non vide`);
  }
  if (problemes.length) throw new ErreurBaseVivante(`base des règles inattendue : ${problemes.join(', ')}`, problemes);
  const controle = db.prepare('PRAGMA quick_check').all().map((r) => Object.values(r)[0]);
  if (controle.join() !== 'ok') throw new ErreurBaseVivante(`base des règles abîmée : ${controle.slice(0, 3).join(' ; ')}`);
}

/**
 * Recopie dans `db` (la copie neuve des règles) les lignes des sections 13 et 14 de la base `ancienne`, convertit celles d'une table que les règles ont
 * retirée (TABLES_RETIREES, CONVERSIONS : les gains de niveau, R73), puis rejoue les modifications en attente du
 * journal sur les nouvelles règles, avant le contrôle des fiches : une fiche peut citer une ligne créée par l'édition (une classe, une spécialité, un
 * don), y compris par un lot qui suit un autre lot touchant la même table. Le rejeu ne contrôle donc pas les clés étrangères des fiches lot par lot
 * (`horsControleParLot`) : elles le sont toutes ici, après le rejeu complet. Un don, une spécialité, un sort ou un métier que les nouvelles règles n'ont
 * plus est alors retiré des fiches, avec une note datée de `instant` (R42 ; jamais avant le rejeu : un lot suivant peut créer ce qu'une fiche cite) ; toute
 * autre référence rompue est relevée avec son détail, et rien n'est écrit (ni retrait, ni note). Une modification que les nouvelles règles contredisent
 * n'empêche rien : elle passe « conflit ». Rend { rejeu (bilan du rejeu), fiches (les fiches adaptées : noterLesRetraits) }.
 * @param {string} instant ISO 8601 UTC à la seconde
 * @param {(type: string, o: { duree_ms?: number, detail?: object }) => void} [evenement] métriques : durée du rejeu et des retraits
 */
function transferer(db, ancienne, instant, evenement = null, poidsPortable = undefined) {
  let rejeu = null;
  let fiches = [];
  const problemes = [];
  db.prepare('ATTACH DATABASE ? AS ancienne').run(ancienne);
  try {
    db.exec('PRAGMA foreign_keys = OFF'); // contrôle explicite après la copie, avec le détail de chaque référence rompue
    db.exec('BEGIN');
    let ouverte = true;
    try {
      const retraits = nouveauxRetraitsDeFiches();
      for (const t of TABLES_VIVANTES) {
        const avant = colonnes(db, 'ancienne', t);
        if (!avant.length) continue; // table que l'ancienne base n'avait pas encore
        const lignes = compter(db, 'ancienne', t);
        if (!lignes) continue;
        const apres = colonnes(db, 'main', t);
        // les choix de maîtrise d'une base d'avant la 0167 : `source` (texte) devient capacite_id ou classe_id + classe_rang, comme la migration
        if (t === 'personnage_maitrise_choix' && avant.includes('source') && !apres.includes('source')) {
          try {
            copierLesChoixDeMaitriseDAvant(db);
          } catch (e) {
            problemes.push(`${t} : ${e.message}`);
          }
          continue;
        }
        // une colonne que les règles ont retirée exprès (COLONNES_RETIREES : le statut des fiches, migration 0038) se perd sans bloquer
        // ni une colonne que la migration 0183 a rangée dans une autre table (COLONNES_DEPLACEES : le portrait, le sort préparé), reprise plus bas
        const perdues = avant.filter((c) => !apres.includes(c) && !(COLONNES_RETIREES[t] ?? []).includes(c) && !(COLONNES_DEPLACEES[t] ?? []).includes(c))
          .filter((c) => db.prepare(`SELECT count(*) AS n FROM ancienne."${t}" WHERE "${c}" IS NOT NULL`).get().n > 0);
        if (perdues.length) {
          problemes.push(`${t} : ${perdues.join(', ')} rempli(e)s mais absente(s) des nouvelles règles`);
          continue;
        }
        const communes = avant.filter((c) => apres.includes(c)).map((c) => `"${c}"`).join(', ');
        // des lignes que les nouvelles règles refusent (LIGNES_ECARTEES) : notées, puis laissées de côté par la copie
        const ecartees = LIGNES_ECARTEES[t];
        try {
          ecartees?.noter(db, retraits);
          db.exec(`INSERT INTO main."${t}" (${communes}) SELECT ${communes} FROM ancienne."${t}"${ecartees ? ` WHERE NOT (${ecartees.ou})` : ''}`);
        } catch (e) {
          problemes.push(`${t} : ${e.message}`);
        }
      }
      // les lignes d'une table que les règles ont retirée (TABLES_RETIREES) sont converties, après la copie des fiches qu'elles complètent
      // (une conversion qui retire quelque chose d'une fiche le range dans `retraits`, noté avec les retraits de la décision R42, plus bas)
      if (!problemes.length) problemes.push(...convertirLesTablesRetirees(db, retraits));
      if (!problemes.length) problemes.push(...convertirLesColonnesRetirees(db, retraits));
      if (!problemes.length) problemes.push(...convertirLesFormesDAvant(db));
      // les modifications déjà livrées (leur lot est dans historique_modification des nouvelles règles : mise à jour) sont
      // « intégrées » AVANT le rejeu : rejouées d'après leurs valeurs, un aller-retour (A → B → A) se réappliquerait et deux saisies du même
      // champ passeraient « conflit » — et une valeur annulée par l'admin reviendrait sur le site, puis en production
      if (!problemes.length) integrerLivrees(db);
      // le corps des pages typées que le journal touche est refait depuis les tables rejouées (serveur/edition.mjs#rejouerLeJournal)
      if (!problemes.length) {
        const t0 = performance.now();
        // la valeur du site prime : une fusion ambiguë avec les nouvelles règles la garde, son lot à résoudre (serveur/edition-journal.mjs#rejouer)
        rejeu = rejouerLeJournal(db, {}, { horsControleParLot: TABLES_FICHES });
        evenement?.('rejeu', { duree_ms: performance.now() - t0, detail: { lots: rejeu?.lots ?? 0, appliquees: rejeu?.appliquees ?? 0, integrees: rejeu?.integrees ?? 0, conflits: rejeu?.conflits ?? 0 } });
      }
      // le brouillon de la note de version d'un lot que les nouvelles règles ont livré est vidé (son texte est dans note_version)
      if (!problemes.length) viderBrouillonLivre(db);
      // R42 : un don, une spécialité, un sort ou un métier disparu est retiré des fiches (noms lus dans l'ancienne base, encore attachée), une note
      // datée dans chacune ; ce qui reste rompu ensuite (race, classe, magie…) bloque, et l'annulation emporte aussi ces retraits
      if (!problemes.length) {
        const t0 = performance.now();
        retirerLesManquants(db, retraits);
        // R424 (M2) : une race, une ethnie, une classe, une magie, un accessoire, un matériau, une amélioration, une armure ou une arme élémentaire disparus sont retirés de même
        retirerLesElementsManquants(db, retraits);
        // R165 : l'armure d'une fiche d'avant (armure + élément) devient l'armure élémentaire, puis une armure « Familier », une armure élémentaire d'une
        // magie absente et une armure trop lourde (le poids portable de chaque fiche, joueurs compris, selon les règles rejouées : un seul lecteur
        // pour toutes les fiches, lib/poids-portable-db.mjs) sont retirées, à chaque reconstruction (idempotent)
        const portable = poidsPortable === undefined ? poidsPortableDeLaBase(db) : poidsPortable;
        retirerLesArmuresHorsRegle(db, retraits, { poidsPortable: portable });
        // par nature (ORDRE_DES_NATURES) : les fiches touchées et les éléments retirés, des comptes seulement (la répétition de la mise à jour de la production les dit)
        const natures = {};
        for (const { retraits: liste } of retraits.values()) {
          for (const nature of new Set(liste.map((d) => d.nature))) {
            natures[nature] ??= { fiches: 0, elements: 0 };
            natures[nature].fiches += 1;
            natures[nature].elements += liste.filter((d) => d.nature === nature).length;
          }
        }
        fiches = noterLesRetraits(db, retraits, instant);
        // un compte, jamais les noms des fiches
        evenement?.('retraits_fiches', { duree_ms: performance.now() - t0, detail: { fiches: fiches.length, natures } });
      }
      if (!problemes.length) {
        for (const t of TABLES_VIVANTES) {
          for (const r of clesRompues(db, t)) problemes.push(`${t}.${r.colonnes.join('+')} = « ${r.valeur} » absent de ${r.parent} (${r.lignes} ligne(s))`);
        }
      }
      if (problemes.length) {
        throw new ErreurBaseVivante(`les fiches ne passent pas dans les nouvelles règles, la base vivante est gardée telle quelle : ${problemes.join(' ; ')}`, problemes);
      }
      db.exec('COMMIT');
      ouverte = false;
    } finally {
      if (ouverte) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // déjà annulée par SQLite
        }
      }
    }
  } finally {
    db.exec('DETACH DATABASE ancienne');
    db.exec('PRAGMA foreign_keys = ON');
  }
  return { rejeu, fiches };
}

/**
 * Retire du journal toute modification (en attente, en conflit ou déjà « integree ») que les règles ont déjà reçue : son (lot, rang) est dans
 * historique_modification, où elle vit désormais seule (migration 0182 ; l'en-tête du lot reste dans modification_lot). Rend le nombre de modifications retirées.
 */
export function integrerLivrees(db) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'historique_modification'").get()) return 0;
  return Number(db.prepare(`DELETE FROM modification
    WHERE EXISTS (SELECT 1 FROM historique_modification h WHERE h.lot_id = modification.lot_id AND h.rang = modification.rang)`).run().changes);
}

/** Vide le brouillon de la note de version si les règles contiennent la note de version réelle de son lot (livré par « Effectuer la mise à jour ») ; une note
 * d'exemple ne compte pas, comme dans serveur/paquet.mjs (lecture servie par l'index partiel note_version_livraison, chantier 13). */
export function viderBrouillonLivre(db) {
  const b = db.prepare('SELECT livraison_id FROM note_version_brouillon WHERE id = 1').get();
  if (b?.livraison_id && db.prepare('SELECT 1 FROM note_version WHERE livraison_id = ? AND exemple = 0').get(b.livraison_id)) db.exec('DELETE FROM note_version_brouillon');
}

/** Les empreintes des tables de CONTENU d'une base de règles (lib/tables-de-la-base.mjs), tronquées à 16 caractères : { table → empreinte } (vivante.json, `tables_regles`). */
function empreintesDesTablesDeContenu(parTable) {
  const sortie = {};
  for (const nom of Object.keys(parTable).sort()) if (classeDeLaTable(nom) === CLASSES_DE_TABLES.CONTENU) sortie[nom] = String(parTable[nom]).slice(0, 16);
  return sortie;
}

/** Nom d'archive horodaté (l'ordre alphabétique est l'ordre chronologique). */
const horodatage = (instant) => instant.toISOString().replace(/[:.]/g, '-');

/** Le nom d'archive d'une version : sans caractère hors [A-Za-z0-9._+-] (elle entre dans un nom de fichier), « inconnue » quand on ne la sait pas. */
const versionDansUnNom = (version) => String(version ?? '').replace(/[^A-Za-z0-9._+-]/g, '_').slice(0, 40) || 'inconnue';

/**
 * Archive la base vivante si elle a des lignes de la section 13 ; garde les ARCHIVES_GARDEES dernières. L'archive porte, après son horodatage (qui reste en
 * tête : l'ordre alphabétique est l'ordre chronologique), la version du service qui faisait tourner la base : `vivante-<horodatage>-v<version>.db`
 * (`vivante-<horodatage>-inconnue.db` si on ne la sait pas) ; les archives d'avant (`vivante-<horodatage>.db`) restent comptées et purgées avec elles.
 */
function archiver(dossier, chemin, instant, version = null) {
  const db = new DatabaseSync(chemin, { readOnly: true });
  let lignes = 0;
  try {
    for (const t of TABLES_VIVANTES) if (t !== 'migration_recue' && colonnes(db, 'main', t).length) lignes += compter(db, 'main', t); // les migrations reçues ne sont pas des données à garder
  } finally {
    db.close();
  }
  if (!lignes) return null;
  const archives = join(dossier, DOSSIER_ARCHIVES);
  mkdirSync(archives, { recursive: true });
  const connue = version !== null && version !== undefined && String(version) !== '' && String(version) !== 'inconnue';
  const fichier = join(archives, `vivante-${horodatage(instant)}-${connue ? 'v' : ''}${versionDansUnNom(connue ? version : null)}.db`);
  copyFileSync(chemin, fichier);
  const toutes = readdirSync(archives).filter((f) => /^vivante-.+\.db$/.test(f)).sort();
  for (const f of toutes.slice(0, -ARCHIVES_GARDEES)) rmSync(join(archives, f), { force: true });
  return fichier;
}

/**
 * Prépare la base vivante du dossier `dossier` pour la base des règles `regles` (celle que publie le site) : la crée au premier lancement, la
 * refait quand ce que les règles apportent a changé (leur empreinte LOGIQUE : schéma et lignes, serveur/empreintes.mjs#empreinteLogique — un fichier aux octets
 * différents mais au même contenu ne la fait pas refaire ; ni la version de reconstruction, VERSION_DE_LA_RECONSTRUCTION, qui la fait refaire quand elle change),
 * ne touche à rien sinon. `journal` (facultatif) reçoit une note quand l'état de la base ne peut pas être écrit sans que cela change rien (disque plein). `calculerLogique` (facultatif) remplace le calcul de l'empreinte logique (tests : un calcul en échec). `version` : celle du service qui l'appelle (vivante.json la garde ; l'archive d'avant une reconstruction porte celle de la base qu'elle garde). Rend { chemin, refaite, archive, empreinte, schema, rejeu, fiches } (rejeu : bilan des
 * modifications du journal rejouées, null sans base précédente ; fiches : celles dont un élément disparu a été retiré, R42, [] sinon). En cas d'échec,
 * lève une erreur (ErreurBaseVivante quand les fiches ne passent pas) et la base en place reste intacte. `evenement` (facultatif) : les métriques du
 * service (durées du rejeu, des retraits des fiches et de l'archivage). Une armure trop lourde pour le poids portable d'une fiche (décision R165 (6),
 * (7) : serveur/fiches-retraits.mjs#retirerLesArmuresHorsRegle, étape 4) est retirée et notée : le calcul du moteur de la fiche, lu dans la base
 * refaite (lib/poids-portable-db.mjs#poidsPortableDeLaBase). `poidsPortable` (facultatif, (db, id) => 0 à 3 ou null) remplace ce calcul (tests) ;
 * null : pas d'étape du poids.
 * La base refaite note les migrations qu'elle porte (serveur/structure-sur-place.mjs#noterLesMigrationsRecues : une ligne « reconstruction » par migration livrée
 * de numéro <= sa version, jamais réécrite ; les lignes d'une version plus récente que la sienne sont retirées) : `migrations` (facultatif) est le dossier des
 * migrations livrées (undefined : celui de la livraison ; null : aucune), `version` la version du site, notée si elle est de la forme X.Y.Z (sinon NULL) ; le
 * résultat porte `migrations` ({ notees, retirees, ecarts, livrees, erreur? } : une note qui échoue est consignée au journal, sans arrêter la reconstruction), null quand la base n'a pas été refaite.
 * `ombre` (site de dev seulement : serveur/essai-dans-l-ombre.mjs#creerOmbre) : l'essai dans l'ombre. Sur une reconstruction, la base d'avant existant, `ombre.preparer`
 * reçoit { ancienne, neuve, etat, version, schema, reglesApres } JUSTE AVANT que la base refaite remplace l'ancienne (tout est synchrone : aucune écriture ne passe entre
 * les deux) et garde les deux copies s'il s'agit d'une installation ; son compte rendu est rendu dans `ombre` du résultat, une erreur n'arrête jamais la reconstruction.
 * Avec `ombre`, vivante.json garde aussi `tables_regles` (l'empreinte de chaque table de contenu des règles dont la base est faite : le point de comparaison de la livraison suivante).
 */
export function preparerBaseVivante({ regles, dossier, instant = new Date(), evenement = null, poidsPortable = undefined, version = null, calculerLogique = empreinteLogique, journal = null, migrations = undefined, ombre = null }) {
  if (!existsSync(regles)) throw new ErreurBaseVivante(`base des règles introuvable : ${regles} (le site est-il installé ?)`);
  mkdirSync(dossier, { recursive: true });
  const chemin = join(dossier, FICHIER_BASE);
  const etat = lireEtat(dossier);
  const connue = existsSync(chemin) && Boolean(etat?.regles);
  /** Écrit vivante.json quand la base est gardée telle quelle : un disque plein n'y fait jamais échouer la préparation (la base en place sert, l'état se réécrira). */
  const noterEtat = (nouvel) => {
    try {
      ecrireEtat(dossier, nouvel);
    } catch (e) {
      journal?.(`base vivante gardée, mais son état n'a pas pu être écrit (${dossier}) : ${e.message}`);
    }
  };
  // la logique de reconstruction a changé depuis la dernière : refaite, même si le fichier des règles est le même (une base d'avant ce réglage n'a pas
  // `reconstruction` : l'ancienne règle, ci-dessous)
  const logiqueChangee = connue && etat.reconstruction !== undefined && etat.reconstruction !== VERSION_DE_LA_RECONSTRUCTION;
  if (connue && !logiqueChangee && etat.regles === empreinteFichier(regles)) {
    // rien de changé : aucun calcul de plus ; seule la version du service qui la fait tourner est tenue à jour (le nom de la prochaine archive)
    if (version && etat.version !== version) noterEtat({ ...etat, version });
    return { chemin, refaite: false, archive: null, empreinte: etat.regles, schema: etat.schema ?? null, fiches: [] };
  }

  const neuve = join(dossier, `.${FICHIER_BASE}.${process.pid}.neuve`);
  rmSync(neuve, { force: true });
  copyFileSync(regles, neuve);
  let archive = null;
  let schema;
  let rejeu = null;
  let fiches = [];
  let recues = null;
  let reglesApres = null; // { table de contenu → empreinte (16 caractères) } des règles, pour l'essai dans l'ombre
  let compteRenduDeLOmbre = null;
  const iso = ecrireInstant(instant); // format des colonnes `*_le` : date des notes de retrait et de refaite_le
  try {
    const empreinte = empreinteFichier(neuve); // celle de la copie : les règles peuvent être remplacées pendant qu'on les copie
    const db = new DatabaseSync(neuve);
    let logique = null;
    let identique = false;
    try {
      // Le fichier a changé, pas forcément ce qu'il apporte : si l'empreinte logique (schéma, lignes de toutes les tables hors fiches et journal, calculées
      // comprises) est celle de la dernière reconstruction, la base vivante en est déjà faite : rien n'est refait (docs/serveur.md, « La base vivante »). Dans
      // le doute — pas d'empreinte gardée, logique de reconstruction changée, calcul en échec — la base est refaite, comme avant.
      // la copie est contrôlée AVANT de décider de garder la base : un fichier des règles qui porte une fiche ou un compte, ou abîmé, est une erreur dans tous
      // les chemins (leurs lignes ne comptent pas dans l'empreinte logique)
      verifierRegles(db);
      const t0 = performance.now();
      try {
        const calcul = calculerLogique(db, { exclues: TABLES_VIVANTES });
        logique = calcul.empreinte;
        if (ombre && calcul.parTable) reglesApres = empreintesDesTablesDeContenu(calcul.parTable);
        identique = connue && !logiqueChangee && etat.reconstruction === VERSION_DE_LA_RECONSTRUCTION && Boolean(etat.logique) && etat.logique === logique;
      } catch {
        logique = null;
      }
      evenement?.('empreinte_logique', { duree_ms: performance.now() - t0, detail: { identique, calculee: logique !== null, connue: Boolean(etat?.logique) } });
      if (!identique) {
        if (existsSync(chemin)) ({ rejeu, fiches } = transferer(db, chemin, iso, evenement, poidsPortable));
        schema = db.prepare('PRAGMA user_version').get().user_version;
        // une note qui échoue n'arrête ni la reconstruction ni le site : la base refaite est gardée, l'erreur va au journal et dans le résultat (`migrations.erreur`) ; son affichage sur la page Debug viendra avec les PR suivantes du lot 7
        try {
          recues = noterLesMigrationsRecues(db, { migrations, version, instant: iso });
        } catch (e) {
          recues = { table: true, livrees: false, notees: 0, retirees: 0, ecarts: [], erreur: String(e?.message ?? e) };
        }
      }
    } finally {
      db.close();
    }
    if (identique) {
      rmSync(neuve, { force: true });
      noterEtat({ ...etat, regles: empreinte, ...(version ? { version } : {}) });
      return { chemin, refaite: false, archive: null, empreinte, schema: etat.schema ?? null, fiches: [], identique: true };
    }
    if (existsSync(chemin)) {
      const t0 = performance.now();
      archive = archiver(dossier, chemin, instant, etat?.version);
      if (archive) evenement?.('archive_base_vivante', { duree_ms: performance.now() - t0, detail: { octets: statSync(archive).size } });
    }
    if (ombre && existsSync(chemin)) {
      try {
        compteRenduDeLOmbre = ombre.preparer({ ancienne: chemin, neuve, etat, version, schema, reglesApres }) ?? null;
      } catch (e) {
        compteRenduDeLOmbre = { programme: false, erreur: String(e?.message ?? e).slice(0, 300) };
      }
    }
    renameSync(neuve, chemin);
    // la dernière liste non vide des fiches adaptées (R42), datée, survit aux reconstructions qui ne retirent rien et au redémarrage du service
    const retraits = fiches.length ? { le: iso, fiches } : etat?.retraits;
    ecrireEtat(dossier, {
      regles: empreinte, ...(logique ? { logique } : {}), reconstruction: VERSION_DE_LA_RECONSTRUCTION, schema, refaite_le: iso, version: version || 'inconnue', ...(retraits ? { retraits } : {}),
      ...(ombre && reglesApres ? { tables_regles: reglesApres } : {}),
    });
    if (recues?.erreur) journal?.(`ERREUR base vivante : la base refaite est gardée, mais ses migrations reçues ne sont pas notées : ${recues.erreur}`);
    else if (recues && !recues.livrees) journal?.('base vivante : migrations non livrées avec le service, aucune n’est notée comme reçue par la base refaite');
    if (recues?.ecarts.length) journal?.(`base vivante : migrations notées dont le fichier livré a changé (une migration fusionnée ne se modifie plus) : ${recues.ecarts.join(', ')}`);
    return { chemin, refaite: true, archive, empreinte, schema, rejeu, fiches, migrations: recues, ...(compteRenduDeLOmbre ? { ombre: compteRenduDeLOmbre } : {}) };
  } catch (e) {
    rmSync(neuve, { force: true });
    ombre?.annuler?.();
    throw e;
  }
}

/** Ouvre la base vivante pour le service : clés étrangères contrôlées, attente courte si une copie (sqlite3 .backup) la verrouille. */
export function ouvrirBaseVivante(chemin) {
  const db = new DatabaseSync(chemin);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}
