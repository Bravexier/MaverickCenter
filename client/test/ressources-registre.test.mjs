// Registre des ressources de l'API REST (lib/ressources.mjs, docs/api.md) : chaque table de data/schema.sql est rangée une fois et une seule (dans
// une ressource ou hors ressource, avec sa raison ; une dérivée d'une table partagée, dans chacune de ses ressources), chaque colonne citée existe,
// chaque ligne d'une table partagée appartient à une seule ressource, chaque ligne d'un enfant, d'une dérivée ou d'une extension a son parent dans une
// ressource (condition comprise), et tout ce que le site de dev sait déjà écrire (TABLES, ENTITES, opérations du lot de serveur/edition.mjs#OPERATIONS)
// est joignable par l'API. Option RESSOURCES_MODULE=<module> : ne regarde que les tables et les ressources de ce module (pour le construire module par
// module).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TABLES_LOGIQUES } from '../src/lib/ressources/wiki.mjs';
import { lireSchema } from '../src/lib/schema-doc.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { valeursDAvant } from '../src/lib/historique-site.mjs';
import { ENTITES, TABLES } from '../src/lib/edition-modele.mjs';
import { capacitesDe, COLONNES_CALCULEES, defautsDuRegistre, HORS_RESSOURCE, MODULES, OPERATIONS_DU_LOT, ENTITES_SANS_RESSOURCE, RESSOURCES, TABLES_SANS_ECRITURE_DIRECTE, tablesDe, tablesModifiables } from '../src/lib/ressources.mjs';
import { CHAMPS_DE_L_ELEMENT, ecrireSurLElement, outilsDesMotsCles } from '../serveur/edition-mots-cles.mjs';
import { domainesDeLaChronologie } from '../serveur/edition-chronologie.mjs';
import { operationsDuBestiaire } from '../serveur/edition-bestiaire.mjs';
import { LECTURES_PAR_VUE } from '../serveur/ressources.mjs';

const schema = lireSchema(readFileSync(new URL('../../data/schema.sql', import.meta.url), 'utf8'));
const TABLES_DU_SCHEMA = schema.flatMap((s) => s.objets.filter((o) => o.genre === 'table').map((o) => o.nom));
// une ressource peut lire une vue du schéma déclarée dans LECTURES_PAR_VUE (0159 : entites-des-pages lit v_page_entite)
const VUES_LUES = schema.flatMap((s) => s.objets.filter((o) => o.genre !== 'table' && Object.hasOwn(LECTURES_PAR_VUE, o.nom)).map((o) => o.nom));
const db = ouvrirBase({ sansExemples: false });
const colonnesDe = (t) => db.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
const seulModule = process.env.RESSOURCES_MODULE || null;
const ressourcesVues = seulModule ? RESSOURCES.filter((r) => r.module === seulModule) : RESSOURCES;

test('registre : clés, libellés, modules et entités d’écriture cohérents', () => {
  assert.deepEqual(defautsDuRegistre(), []);
  assert.deepEqual(MODULES.map((m) => m.cle), ['creation', 'regles', 'magie', 'equipement', 'artisanat', 'univers', 'bestiaire', 'wiki']);
});

test('registre : `ecriture.exemple` ne parle que de champs de l’entité, par une valeur ou par la table où prendre une ligne', () => {
  const avec = (exemple) => defautsDuRegistre([{ cle: 'creation', ressources: [{ cle: 'essai', nom: 'Essai', noms: 'Essais', description: 'Essai.', table: 'don_bonus', ecriture: { creer: 'don_bonus', exemple } }] }]);
  assert.deepEqual(avec({ valeur: 1, capacite_id: { ligneDe: 'capacite' } }), []);
  assert.deepEqual(avec({ inconnu: 1 }), ['creation/essai : champ d’exemple « inconnu » inconnu de l’entité don_bonus']);
  assert.deepEqual(avec({ capacite_id: { table: 'capacite' } }), ['creation/essai : exemple de « capacite_id » mal formé']);
  assert.deepEqual(avec({ valeur: null }), ['creation/essai : exemple de « valeur » mal formé']);
});

test('registre : chaque table du schéma est rangée une fois et une seule (ressource ou hors ressource)', () => {
  const places = new Map();
  const liees = new Map(); // table → [{ r, parent }] : ses places d'extension, d'enfant ou de dérivée
  const noter = (t, ou) => (places.get(t) ?? places.set(t, []).get(t)).push(ou);
  const lier = (t, r, parent, condition = null) => (liees.get(t) ?? liees.set(t, []).get(t)).push({ r, parent, condition });
  for (const r of RESSOURCES) {
    noter(r.table, `${r.module}/${r.cle} (principale)`);
    for (const e of r.extensions ?? []) { noter(e.table, `${r.module}/${r.cle} (extension)`); lier(e.table, r, e.parent); }
    for (const e of r.enfants ?? []) { noter(e.table, `${r.module}/${r.cle}/${e.cle} (enfant)`); lier(e.table, r, e.parent); }
    for (const d of r.derivees ?? []) { noter(d.table, `${r.module}/${r.cle} (dérivée)`); lier(d.table, r, d.parent, d.condition ?? null); }
  }
  // une table liée répétée n'est permise que dans les ressources qui se partagent une même table principale par condition, au même lien, ou par un lien
  // qui a sa propre condition : chacune n'en voit que les lignes de ses éléments (une dérivée d'une table partagée)
  const partageeParCondition = (t) => {
    const l = liees.get(t) ?? [];
    return l.length > 1 && l.every((x) => x.r.table === l[0].r.table && x.r.condition)
      && new Set(l.filter((x) => !x.condition).map((x) => JSON.stringify(x.parent))).size <= 1;
  };
  for (const m of MODULES) for (const t of Object.keys(m.horsRessource)) noter(t, `${m.cle} (hors ressource)`);
  const defauts = [];
  for (const t of TABLES_DU_SCHEMA) {
    const ou = places.get(t) ?? [];
    if (!ou.length) { defauts.push(`${t} : rangée nulle part`); continue; }
    // une table partagée n'est la table principale de plusieurs ressources que si chacune la restreint (condition) ; rien d'autre ne se répète
    const principales = RESSOURCES.filter((r) => r.table === t);
    const autres = ou.filter((o) => !o.endsWith('(principale)'));
    if (principales.length > 1 && principales.some((r) => !r.condition)) defauts.push(`${t} : table principale de ${principales.length} ressources, dont une sans condition`);
    if ((autres.length > 1 && !partageeParCondition(t)) || (autres.length && principales.length)) defauts.push(`${t} : rangée plusieurs fois (${ou.join(' ; ')})`);
  }
  for (const t of places.keys()) if (!TABLES_DU_SCHEMA.includes(t) && !TABLES_LOGIQUES.includes(t) && !VUES_LUES.includes(t)) defauts.push(`${t} : n'est pas une table du schéma (${places.get(t).join(' ; ')})`);
  for (const [t, raison] of Object.entries(HORS_RESSOURCE)) if (typeof raison !== 'string' || raison.length < 10) defauts.push(`${t} : raison hors ressource manquante`);
  const vus = seulModule ? defauts.filter((d) => [...MODULES.find((m) => m.cle === seulModule).ressources.flatMap(tablesDe), ...Object.keys(MODULES.find((m) => m.cle === seulModule).horsRessource)].some((t) => d.startsWith(`${t} :`))) : defauts;
  assert.deepEqual(vus, []);
});

test('registre : chaque colonne citée existe dans la base (clé, libellé, liste, recherche, tri, condition, liens parent)', () => {
  const defauts = [];
  // les champs qu'une ressource lit sur l'élément de sa ligne (migration 0136 : le nom, l'adresse… d'un mot-clé, `champsDeLElement`) comptent comme ses colonnes
  const surLElement = new Map(RESSOURCES.filter((r) => r.champsDeLElement).map((r) => [r.table, r.champsDeLElement.champs]));
  const verifier = (table, colonnes, quoi) => {
    if (TABLES_LOGIQUES.includes(table)) return; // un enfant lu sur autre chose que sa table (migration 0137) : la structure qu'il garde est celle de serveur/ressources.mjs
    // les colonnes que la base ne stocke plus et que l'API calcule (migrations 0150 et 0151) comptent aussi
    const connues = [...colonnesDe(table), ...(surLElement.get(table) ?? []), ...Object.keys(COLONNES_CALCULEES[table] ?? {})];
    if (!connues.length) { defauts.push(`${quoi} : table ${table} absente de la base`); return; }
    for (const c of colonnes) if (c && !connues.includes(c)) defauts.push(`${quoi} : colonne ${table}.${c} inconnue`);
  };
  for (const r of ressourcesVues) {
    const ou = `${r.module}/${r.cle}`;
    verifier(r.table, [r.libelle, ...(r.liste ?? []), ...(r.recherche ?? []), r.tri?.replace(/^-/, ''), ...Object.keys(r.condition ?? {})], ou);
    for (const e of r.extensions ?? []) { verifier(e.table, Object.keys(e.parent), `${ou} extension ${e.table}`); verifier(r.table, Object.values(e.parent), `${ou} extension ${e.table}`); }
    for (const e of [...(r.enfants ?? []), ...(r.derivees ?? [])]) {
      verifier(e.table, [...Object.keys(e.parent), e.tri?.replace(/^-/, ''), ...Object.keys(e.condition ?? {})], `${ou} enfant ${e.table}`);
      verifier(r.table, Object.values(e.parent), `${ou} enfant ${e.table}`);
    }
  }
  assert.deepEqual(defauts, []);
});

test('registre : chaque ligne d’une table partagée appartient à une ressource et une seule (conditions disjointes et complètes)', () => {
  const defauts = [];
  const partagees = new Map();
  for (const r of RESSOURCES) if (r.condition) (partagees.get(r.table) ?? partagees.set(r.table, []).get(r.table)).push(r);
  for (const [table, rs] of partagees) {
    if (seulModule && !rs.some((r) => r.module === seulModule)) continue;
    const cle = db.prepare(`PRAGMA table_info("${table}")`).all().filter((c) => c.pk).map((c) => c.name);
    const lignes = db.prepare(`SELECT * FROM "${table}"`).all();
    for (const l of lignes) {
      const a = rs.filter((r) => Object.entries(r.condition).every(([c, v]) => (Array.isArray(v) ? v.includes(l[c]) : !v.sauf.includes(l[c]))));
      if (a.length !== 1) defauts.push(`${table} ${cle.map((c) => l[c]).join(',')} : ${a.length ? a.map((r) => r.cle).join(', ') : 'aucune ressource'}`);
    }
  }
  assert.deepEqual(defauts.slice(0, 30), []);
});

test('registre : chaque ligne d’un enfant, d’une dérivée ou d’une extension a son parent dans une ressource, condition comprise (rien n’est hors d’atteinte)', () => {
  const satisfaite = (condition, l) => Object.entries(condition ?? {}).every(([c, v]) => (Array.isArray(v) ? v.includes(l[c]) : !v.sauf.includes(l[c])));
  const satisfait = (r, l) => satisfaite(r.condition, l);
  const liens = new Map();
  for (const r of ressourcesVues) {
    for (const x of [...(r.extensions ?? []), ...(r.enfants ?? []), ...(r.derivees ?? [])]) (liens.get(x.table) ?? liens.set(x.table, []).get(x.table)).push({ r, parent: x.parent, condition: x.condition });
  }
  // toutes les ressources d'une table liée (un module seul : celles des autres modules comptent aussi)
  for (const r of RESSOURCES) {
    for (const x of [...(r.extensions ?? []), ...(r.enfants ?? []), ...(r.derivees ?? [])]) {
      const l = liens.get(x.table);
      if (l && !l.some((y) => y.r === r && y.parent === x.parent)) l.push({ r, parent: x.parent, condition: x.condition });
    }
  }
  const orphelines = [];
  // les lignes d'une table comme l'API les sert : les colonnes que la base ne stocke plus (COLONNES_CALCULEES) s'y ajoutent
  const servies = (table) => {
    const stockees = db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
    const calculees = Object.entries(COLONNES_CALCULEES[table] ?? {}).filter(([c]) => !stockees.includes(c));
    return db.prepare(`SELECT t.*${calculees.map(([c, d]) => `, ${d.sql} AS "${c}"`).join('')} FROM "${table}" t`).all();
  };
  for (const [table, l] of liens) {
    if (TABLES_LOGIQUES.includes(table)) continue; // une table logique (migration 0137) : ses lignes sont celles de `mot_cle` et de ses éléments, jamais sans parent
    // une ligne liée est servie par un lien quand son parent est une ligne de la ressource (condition de la ressource comprise) et qu'elle satisfait la
    // condition du lien (une dérivée restreinte : lib/ressources.mjs)
    const parents = l.map(({ r, parent, condition }) => {
      const cles = new Set(servies(r.table).filter((p) => satisfait(r, p)).map((p) => JSON.stringify(Object.values(parent).map((c) => p[c]))));
      return { parent, cles, condition };
    });
    const sans = servies(table)
      .filter((ligne) => !parents.some(({ parent, cles, condition }) => satisfaite(condition, ligne) && cles.has(JSON.stringify(Object.keys(parent).map((c) => ligne[c])))));
    if (sans.length) orphelines.push(`${table} : ${sans.length} ligne(s) sans parent servi (${sans.slice(0, 4).map((x) => JSON.stringify(Object.values(x).slice(0, 2))).join(', ')})`);
  }
  assert.deepEqual(orphelines, []);
});

test('registre : `champsDeLElement` d’un mot-clé suit le service (ses champs, et chaque table où ecrireSurLElement les écrit : repère, page et sort)', () => {
  const { champs, ecritSur } = RESSOURCES.find((r) => r.table === 'mot_cle' && r.champsDeLElement).champsDeLElement;
  assert.deepEqual(champs, [...CHAMPS_DE_L_ELEMENT]);
  const refuser = (message) => { throw new Error(message); };
  const ecrites = Object.keys(TABLES).filter((table) => {
    const vues = [];
    try {
      ecrireSurLElement({ modifier: (t) => vues.push(t) }, { id: 1, libelle: 'Essai', couleur: null, element: { table, id: 1 } }, { couleur: '#112233' }, refuser);
    } catch {
      return false;
    }
    return vues.includes(table);
  });
  assert.deepEqual([...ecritSur].sort(), ecrites.sort());
});

test('registre : tout ce que le site de dev sait déjà écrire est joignable par l’API (TABLES modifiables, ENTITES créées et supprimées, opérations du lot)', { skip: Boolean(seulModule) }, () => {
  // une table où le service écrit les champs qu'une ressource lit sur l'élément de sa ligne (le repère d'un mot-clé, `champsDeLElement.ecritSur`) est joignable par elle
  const modifiables = new Set(RESSOURCES.flatMap((r) => [...tablesModifiables(r), ...(r.enfants ?? []).flatMap(tablesModifiables),
    ...(tablesModifiables(r).length ? r.champsDeLElement?.ecritSur ?? [] : [])]));
  assert.deepEqual(Object.keys(TABLES).filter((t) => !modifiables.has(t) && !Object.hasOwn(TABLES_SANS_ECRITURE_DIRECTE, t)), [], 'tables de TABLES sans ressource qui les modifie');
  // les exceptions : des tables de TABLES, rangées dans une ressource en lecture seule (le menu d'un onglet des Règles), jamais modifiables par l'API
  for (const t of Object.keys(TABLES_SANS_ECRITURE_DIRECTE)) {
    assert.ok(TABLES[t], `${t} : une table de TABLES`);
    assert.ok(!modifiables.has(t), `${t} : aucune ressource ne la modifie`);
    const objets = RESSOURCES.flatMap((r) => [r, ...(r.enfants ?? [])]).filter((o) => o.table === t);
    assert.ok(objets.length && objets.every((o) => o.lectureSeule && !capacitesDe(o).modifier && !capacitesDe(o).creer && !capacitesDe(o).supprimer), `${t} : en lecture seule`);
  }
  const ecritures = RESSOURCES.flatMap((r) => [r, ...(r.enfants ?? [])]).map((r) => r.ecriture ?? {});
  const creees = new Set(ecritures.map((e) => e.creer).filter(Boolean));
  const supprimees = new Set(ecritures.map((e) => e.supprimer).filter(Boolean));
  assert.deepEqual(Object.keys(ENTITES).filter((e) => !creees.has(e) && !Object.hasOwn(ENTITES_SANS_RESSOURCE, e)), [], 'entités créables sans ressource');
  assert.deepEqual(Object.keys(ENTITES).filter((e) => ENTITES[e].suppression && !supprimees.has(e) && !Object.hasOwn(ENTITES_SANS_RESSOURCE, e)), [], 'entités supprimables sans ressource');
  for (const r of RESSOURCES) {
    const c = capacitesDe(r);
    if (c.creer && r.ecriture?.creer) assert.ok(tablesDe(r).includes(ENTITES[r.ecriture.creer].table), `${r.cle} : l'entité ${r.ecriture.creer} écrit ${ENTITES[r.ecriture.creer].table}, hors de la ressource`);
  }
  // les opérations du lot du service d'édition (serveur/edition.mjs#OPERATIONS), lues dans sa source : modifier, creer et supprimer passent par
  // TABLES et ENTITES (plus haut) ; chacune des autres est nommée par une ressource (`operations`) ou une action
  const source = readFileSync(new URL('../serveur/edition.mjs', import.meta.url), 'utf8');
  const declaration = /^const OPERATIONS = \{(.*)\};$/m.exec(source)?.[1];
  assert.ok(declaration, 'const OPERATIONS = { … }; sur une ligne de serveur/edition.mjs');
  const morceaux = declaration.split(/,(?![^(]*\))/).map((m) => m.trim()).filter(Boolean);
  const etalees = morceaux.filter((m) => m.startsWith('...'));
  assert.deepEqual(etalees, ['...CHRONOLOGIE.operations', '...MOTS_CLES.operations', '...operationsDuBestiaire({ refus, ErreurEdition, provenance })'], 'une autre source d’opérations : à lire ici');
  const outils = { refus: () => {}, ErreurEdition: Error, provenance: () => '', idDejaEmploye: () => false, motCleDe: () => null };
  const operations = [
    ...morceaux.filter((m) => !m.startsWith('...')).map((m) => m.split(':')[0].trim()),
    ...Object.keys(domainesDeLaChronologie(outils).operations),
    ...Object.keys(outilsDesMotsCles(outils).operations),
    ...Object.keys(operationsDuBestiaire(outils)),
  ];
  assert.deepEqual(operations.filter((o) => !['modifier', 'creer', 'supprimer'].includes(o)).sort(), [...OPERATIONS_DU_LOT].sort(), 'OPERATIONS_DU_LOT = les opérations du service hors TABLES et ENTITES');
  const nommees = new Set(RESSOURCES.flatMap((r) => [r, ...(r.enfants ?? [])])
    .filter((o) => !o.lectureSeule).flatMap((o) => [...Object.values(o.operations ?? {}), ...(o.actions ?? []).map((a) => a.op)]));
  assert.deepEqual(OPERATIONS_DU_LOT.filter((o) => !nommees.has(o)), [], 'opérations du lot qu’aucune ressource ne sert');
});

test('registre : jamais une table des fiches, du journal ni des notes de version en écriture', () => {
  const interdites = schema.filter((s) => /^1[345]\./.test(s.titre)).flatMap((s) => s.objets.map((o) => o.nom));
  for (const r of RESSOURCES) {
    for (const o of [r, ...(r.enfants ?? [])]) {
      const ecrit = tablesModifiables(o).length || o.ecriture?.creer || o.ecriture?.supprimer;
      if (ecrit) assert.ok(!tablesDe(o).some((t) => interdites.includes(t)), `${r.cle} écrirait une table des sections 13 à 15`);
    }
  }
  assert.ok(!RESSOURCES.some((r) => [r.table, ...(r.extensions ?? []).map((e) => e.table), ...(r.enfants ?? []).map((e) => e.table)].some((t) => t.startsWith('personnage') || ['utilisateur', 'utilisateur_role', 'groupe', 'groupe_membre', 'modification', 'modification_lot', 'note_version_brouillon'].includes(t))),
    'fiches, comptes, groupes et journal : jamais exposés par /api/v1/ (fiches : /api/personnages/ ; journal : /api/edition/journal/)');
});

test('registre : les descriptions citent la base telle qu’écrite (noms, décisions), sans rien ajouter', () => {
  const r = (cle) => RESSOURCES.find((x) => x.cle === cle);
  // les descriptions sont des textes du code, écrits d'après l'import : leurs noms se comparent à la base d'import (le site de dev peut renommer un
  // emplacement ou un sort dans la base courante ; test/aide-base-d-import.mjs)
  const dImport = baseDImport();
  // les emplacements d'armure, tels qu'écrits par la source : chacun cité sous son nom d'import, son nom courant ou un nom qu'il a porté avant (un lot
  // déposé de nature « source » fait partie de l'import, R275, et réétiqueté « decision » il en sort ; data/rows peut ne pas encore porter ce lot) ;
  // jamais un nom figé ici
  const emplacements = dImport.prepare('SELECT id, nom FROM armure_emplacement ORDER BY ordre').all().map((x) => ({ ...x }));
  assert.ok(emplacements.length >= 8);
  const courant = new Map(db.prepare('SELECT id, nom FROM armure_emplacement').all().map((x) => [x.id, x.nom]));
  const avant = valeursDAvant(db, 'armure_emplacement', 'nom');
  for (const { id, nom } of emplacements) {
    const noms = [nom, courant.get(id), ...(avant.get(JSON.stringify({ id })) ?? [])].filter(Boolean);
    assert.ok(noms.some((n) => r('emplacements-d-armure').description.includes(`« ${n} »`)), noms.join(' / '));
  }
  // R236 (1) : la description des spécialisations dit leur nombre, celui de la base d'import (28 par la 0117 ; ni création ni suppression sur le site)
  const nSpecialisations = dImport.prepare('SELECT COUNT(*) AS n FROM magie_specialisation').get().n;
  assert.ok(nSpecialisations > 0);
  assert.ok(r('specialisations-de-magie').description.includes(`Les ${nSpecialisations} spécialisations`));
  assert.match(r('specialisations-de-magie').description, /R236 \(1\)/);
  // R237 (7) : le tableau cadavérique est retiré avec sa table
  assert.equal(r('ameliorations-cadaveriques'), undefined);
  // R67 : les capacités des créatures invoquées et les bonus du Mage Bleu restent à part ; elle ne parle pas des dons de classe
  const r67 = readFileSync(new URL('../../docs/decisions-regles.md', import.meta.url), 'utf8').split('\n').find((l) => l.startsWith('| R67 |'));
  assert.match(r67, /Mage Bleu/);
  assert.doesNotMatch(r67, /dons? de classe/);
  assert.doesNotMatch(r('capacites-de-creatures-invoquees').description, /dons de classe/);
  assert.match(r('capacites-de-creatures-invoquees').description, /Mage Bleu \(décision R67\)/);
  // une race créée reçoit son peuple et sa case « Même peuple » (serveur/edition.mjs#creerPeuple) : la description le dit
  assert.match(r('races').description, /son peuple du même nom/);
  assert.match(r('races').description, /« Même peuple »/);
  assert.match(readFileSync(new URL('../serveur/edition.mjs', import.meta.url), 'utf8'), /creerPeuple\(ctx, \{ nom[^}]*race_id/);
  // la page d'exemple du guide est dans pages-du-guide (modifiable), pas dans « pages »
  assert.match(r('pages').description, /pages d’exemple hors du guide/);
  // la remarque d'un don racial : seulement sur un don dont l'onglet porte une note de cellule (le service refuse ailleurs)
  assert.match(r('races').enfants.find((e) => e.cle === 'dons').description, /la remarque ne se modifie que sur un don dont l’onglet porte une note de cellule/);
});

test('en-tête du registre : il ne nomme que ceux qui le lisent (le service, ses métriques, la description OpenAPI par le catalogue), et non plus la page Debug (son testeur est retiré)', () => {
  const ici = (chemin) => fileURLToPath(new URL(chemin, import.meta.url));
  const source = readFileSync(ici('../src/lib/ressources.mjs'), 'utf8');
  const entete = source.slice(0, source.indexOf('\nimport '));
  assert.doesNotMatch(entete, /page Debug|testeur/, 'aucune page du site ne lit le registre depuis le retrait du testeur (demande du 2026-10-15)');
  // qui l'importe, dans le site et le service (ses modules lib/ressources/ mis à part)
  const registre = ici('../src/lib/ressources.mjs');
  const lecteurs = [];
  for (const dossier of ['src', 'serveur']) {
    for (const nom of readdirSync(ici(`../${dossier}/`), { recursive: true })) {
      const chemin = `${dossier}/${nom}`;
      if (!/\.(mjs|ts|astro)$/.test(nom) || chemin.startsWith('src/lib/ressources')) continue;
      const fichier = ici(`../${chemin}`);
      const imports = [...readFileSync(fichier, 'utf8').matchAll(/^\s*import\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
      if (imports.some((i) => i.startsWith('.') && resolve(dirname(fichier), i) === registre)) lecteurs.push(chemin);
    }
  }
  assert.deepEqual(lecteurs.sort(), ['serveur/metriques.mjs', 'serveur/ressources.mjs'], 'ni page, ni script, ni composant');
  for (const l of [...lecteurs, 'serveur/openapi.mjs']) assert.ok(entete.includes(l), `${l} nommé dans l’en-tête`);
  assert.match(readFileSync(ici('../serveur/openapi.mjs'), 'utf8'), /serveur\/ressources\.mjs#catalogue : registre lib\/ressources\.mjs/, 'la description OpenAPI le lit par le catalogue');
});
