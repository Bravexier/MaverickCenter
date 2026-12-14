// Relevé d'architecture de la base (lecture seule) pour l'audit du 2026-12-14 : rangement REST, chaînes de clés étrangères,
// valeurs portées deux fois. Des PISTES à confirmer à la relecture, pas des verdicts.
//   node --no-warnings .claude/skills/relecture-db/architecture.mjs [--base var/extrait/maverick-dev.db] [--lot A..F] [--json] [--sortie <fichier>]   (depuis la racine du dépôt)
// Sans --sortie : sur la sortie standard. --json : le relevé de la base entière en JSON.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const arreter = (m) => { console.error(m); process.exit(2); };
const arg = (nom, defaut) => { const i = process.argv.indexOf(nom); if (i < 0) return defaut; const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) arreter(`${nom} attend une valeur`); return v; };
const cheminBase = path.resolve(arg('--base', path.join(racine, 'var', 'extrait', 'maverick-dev.db')));
const LOT = arg('--lot', null);
const SORTIE = arg('--sortie', null);
const EN_JSON = process.argv.includes('--json');
const db = new DatabaseSync(cheminBase, { readOnly: true });
const q = (sql, ...p) => db.prepare(sql).all(...p);
const un = (sql, ...p) => db.prepare(sql).get(...p);
const g = (nom) => `"${nom.replaceAll('"', '""')}"`;

// ---------- Tables, colonnes, clés ----------
const tables = q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((r) => r.name);
const vues = q("SELECT name, sql FROM sqlite_schema WHERE type='view' ORDER BY name");
const T = new Map();
for (const nom of tables) {
  const colonnes = q(`PRAGMA table_info(${g(nom)})`);
  const fkBrut = q(`PRAGMA foreign_key_list(${g(nom)})`);
  const fks = new Map();
  for (const f of fkBrut) {
    if (!fks.has(f.id)) fks.set(f.id, { vers: f.table, de: [], a: [], onDelete: f.on_delete });
    fks.get(f.id).de.push(f.from);
    fks.get(f.id).a.push(f.to);
  }
  const uniques = q(`PRAGMA index_list(${g(nom)})`).filter((i) => i.unique).map((i) => q(`PRAGMA index_info(${g(i.name)})`).map((c) => c.name));
  T.set(nom, {
    nom, colonnes, pk: colonnes.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name), fks: [...fks.values()], uniques,
    lignes: un(`SELECT count(*) n FROM ${g(nom)}`).n,
  });
}

// ---------- Section du schéma de chaque table ----------
const schema = readFileSync(path.join(racine, 'data/schema.sql'), 'utf8').split('\n');
const sectionDe = new Map();
let section = '?';
for (let i = 0; i < schema.length; i += 1) {
  const m = /^-- (\d+(?: bis)?)\. ([A-ZÉÈÀÊ].*)$/.exec(schema[i]);
  if (m && /^-- =+/.test(schema[i - 1] || '')) section = m[1];
  const t = /^CREATE TABLE (?:IF NOT EXISTS )?(\w+)/.exec(schema[i]);
  if (t) sectionDe.set(t[1], section);
}
const sec = (t) => sectionDe.get(t) ?? '—';
const SAISIE = new Set(['13', '14']); // fiches et journal : vides dans l'extrait
const aDesDonnees = (t) => !SAISIE.has(sec(t)) && T.get(t).lignes > 0;
const PROVENANCE = new Set(['famille_id', 'famille', 'source_ref', 'origine']); // retirée à la 1.0 (CLAUDE.md) : hors relevé
const LOTS = { A: ['0', '1', '10', '11'], B: ['2', '3', '4', '5', '5 bis'], C: ['6', '7'], D: ['8', '8 bis'], E: ['9'], F: ['13', '14', '15'] };
const lotDe = (t) => Object.keys(LOTS).find((l) => LOTS[l].includes(sec(t))) ?? '—';

// ---------- Registre REST ----------
const registre = await import(pathToFileURL(path.join(racine, 'client/src/lib/ressources.mjs')).href);
const roles = new Map(); // table -> [{ role, ressource, module, detail }]
const ajoute = (table, role) => { if (!roles.has(table)) roles.set(table, []); roles.get(table).push(role); };
for (const r of registre.RESSOURCES) {
  let capacites = null;
  try { capacites = registre.capacitesDe(r); } catch { capacites = null; }
  ajoute(r.table, { role: 'ressource', ressource: r.cle, module: r.module, condition: r.condition ? JSON.stringify(r.condition) : '', lectureSeule: Boolean(r.lectureSeule), capacites });
  for (const e of r.extensions || []) ajoute(e.table, { role: 'extension', ressource: r.cle, module: r.module, parent: e.parent });
  for (const e of r.enfants || []) ajoute(e.table, { role: 'enfant', ressource: r.cle, module: r.module, cle: e.cle, parent: e.parent, lectureSeule: Boolean(e.lectureSeule) });
  for (const e of r.derivees || []) ajoute(e.table, { role: 'derivee', ressource: r.cle, module: r.module, parent: e.parent });
}
for (const [table, raison] of Object.entries(registre.HORS_RESSOURCE)) ajoute(table, { role: 'hors', raison: String(raison) });

// ---------- Graphe des clés étrangères ----------
const parents = new Map(tables.map((t) => [t, new Set(T.get(t).fks.map((f) => f.vers).filter((v) => v !== t && v !== 'famille' && T.has(v)))]));
// Appartenance : la clé étrangère fait partie de la clé primaire (sans la couvrir), ou supprime en cascade. Héritage : elle EST la clé primaire (1:1).
const genreDe = (t, f) => {
  const { pk, uniques, colonnes } = T.get(t);
  if (f.vers === t || f.vers === 'famille' || !T.has(f.vers)) return null;
  const dans = (liste) => f.de.every((c) => liste.includes(c));
  // Héritage : la clé étrangère est la clé primaire, ou une clé unique à elle seule (ligne 1:1 du parent).
  if (dans(pk) && pk.length === f.de.length) return 'heritage';
  if (uniques.some((u) => u.length === f.de.length && dans(u))) return 'heritage';
  // Appartenance : elle fait partie de la clé primaire ou d'une clé unique (la ligne se nomme dans son parent), supprime en cascade,
  // ou la table porte le nom de son parent en préfixe (convention du schéma : creature_attaque → creature).
  const obligatoire = f.de.every((c) => colonnes.find((x) => x.name === c)?.notnull || pk.includes(c));
  if (dans(pk) || f.onDelete === 'CASCADE') return 'appartenance';
  if (obligatoire && (uniques.some((u) => dans(u)) || t.startsWith(`${f.vers}_`))) return 'appartenance';
  return 'reference';
};
const proprietaires = new Map(tables.map((t) => [t, T.get(t).fks.filter((f) => genreDe(t, f) === 'appartenance').map((f) => f.vers)]));
const heritages = new Map(tables.map((t) => [t, T.get(t).fks.filter((f) => genreDe(t, f) === 'heritage').map((f) => f.vers)]));
const memoApp = new Map();
const appartenance = (t, pile = new Set()) => {
  if (memoApp.has(t)) return memoApp.get(t);
  if (pile.has(t)) return { n: 0, chaine: [t] };
  pile.add(t);
  let meilleur = { n: 0, chaine: [t] };
  for (const p of new Set(proprietaires.get(t))) {
    const d = appartenance(p, pile);
    if (d.n + 1 > meilleur.n) meilleur = { n: d.n + 1, chaine: [t, ...d.chaine] };
  }
  pile.delete(t);
  memoApp.set(t, meilleur);
  return meilleur;
};
for (const t of tables) appartenance(t);
const onDelete = {};
for (const t of tables) for (const f of T.get(t).fks) onDelete[f.onDelete] = (onDelete[f.onDelete] || 0) + 1;
const enfantsDe = new Map(tables.map((t) => [t, new Set()]));
for (const [t, ps] of parents) for (const p of ps) enfantsDe.get(p).add(t);
const memoProf = new Map();
const profondeur = (t, pile = new Set()) => {
  if (memoProf.has(t)) return memoProf.get(t);
  if (pile.has(t)) return { n: 0, chaine: [t], cycle: true };
  pile.add(t);
  let meilleur = { n: 0, chaine: [t] };
  for (const p of parents.get(t)) {
    const d = profondeur(p, pile);
    if (d.n + 1 > meilleur.n) meilleur = { n: d.n + 1, chaine: [t, ...d.chaine] };
  }
  pile.delete(t);
  memoProf.set(t, meilleur);
  return meilleur;
};
for (const t of tables) profondeur(t);
// Cycles (hors auto-référence)
const cycles = [];
{
  const etat = new Map();
  const visite = (t, chemin) => {
    etat.set(t, 1);
    for (const p of parents.get(t)) {
      if (etat.get(p) === 1) cycles.push([...chemin.slice(chemin.indexOf(p)), p].join(' → '));
      else if (!etat.has(p)) visite(p, [...chemin, p]);
    }
    etat.set(t, 2);
  };
  for (const t of tables) if (!etat.has(t)) visite(t, [t]);
}
const autoRef = tables.filter((t) => T.get(t).fks.some((f) => f.vers === t));

// Clé étrangère directe doublée par un chemin indirect : T.a → A et T.b → B (→ C) → A
const fkSimples = (t) => T.get(t).fks.filter((f) => f.de.length === 1 && f.vers !== t && f.vers !== 'famille' && T.has(f.vers));
const redondances = [];
for (const t of tables) {
  const simples = fkSimples(t);
  for (const fa of simples) {
    for (const fb of simples) {
      if (fa === fb || fb.vers === fa.vers) continue;
      const chemins = [];
      for (const f1 of fkSimples(fb.vers)) {
        if (f1.vers === fa.vers) chemins.push([f1]);
        else for (const f2 of fkSimples(f1.vers)) if (f2.vers === fa.vers && f1.vers !== t) chemins.push([f1, f2]);
      }
      for (const chemin of chemins) {
        let ligne = { table: t, directe: `${fa.de[0]} → ${fa.vers}`, indirecte: `${fb.de[0]} → ${fb.vers}` + chemin.map((f) => `.${f.de[0]} → ${f.vers}`).join(''), sec: sec(t) };
        if (aDesDonnees(t)) {
          try {
            let sql; const B = g(fb.vers);
            if (chemin.length === 1) sql = `SELECT count(*) n, sum(x.${g(fa.de[0])} IS b.${g(chemin[0].de[0])}) egal, sum(x.${g(fa.de[0])} IS NULL) direct_nul FROM ${g(t)} x JOIN ${B} b ON b.${g(fb.a[0])} = x.${g(fb.de[0])}`;
            else sql = `SELECT count(*) n, sum(x.${g(fa.de[0])} IS c.${g(chemin[1].de[0])}) egal, sum(x.${g(fa.de[0])} IS NULL) direct_nul FROM ${g(t)} x JOIN ${B} b ON b.${g(fb.a[0])} = x.${g(fb.de[0])} JOIN ${g(chemin[0].vers)} c ON c.${g(chemin[0].a[0])} = b.${g(chemin[0].de[0])}`;
            ligne = { ...ligne, ...un(sql) };
          } catch (e) { ligne.erreur = e.message; }
        }
        redondances.push(ligne);
      }
    }
  }
}

// ---------- Valeurs portées deux fois ----------
// (a) Colonne de même nom chez l'enfant et chez son parent, de valeur égale.
const copies = [];
for (const t of tables) {
  if (!aDesDonnees(t)) continue;
  const colsT = new Set(T.get(t).colonnes.map((c) => c.name));
  for (const f of fkSimples(t)) {
    const P = T.get(f.vers);
    for (const c of P.colonnes) {
      if (!colsT.has(c.name) || c.name === f.de[0] || c.name === f.a[0] || PROVENANCE.has(c.name)) continue;
      if (T.get(t).pk.length === 1 && T.get(t).pk[0] === c.name) continue;
      const r = un(`SELECT count(*) n, sum(x.${g(c.name)} = p.${g(c.name)}) egal FROM ${g(t)} x JOIN ${g(f.vers)} p ON p.${g(f.a[0])} = x.${g(f.de[0])} WHERE x.${g(c.name)} IS NOT NULL AND p.${g(c.name)} IS NOT NULL`);
      const distincts = un(`SELECT count(DISTINCT ${g(c.name)}) d FROM ${g(t)}`).d;
      if (r.n >= 5 && r.egal / r.n >= 0.9 && distincts >= 2) copies.push({ table: t, sec: sec(t), parent: f.vers, par: f.de[0], colonne: c.name, lignes: r.n, egales: r.egal, distincts });
    }
  }
}
// (b) Deux colonnes d'une même table toujours égales.
const jumelles = [];
for (const t of tables) {
  if (!aDesDonnees(t) || T.get(t).lignes < 5) continue;
  const cols = T.get(t).colonnes;
  for (let i = 0; i < cols.length; i += 1) for (let j = i + 1; j < cols.length; j += 1) {
    if (cols[i].type !== cols[j].type || PROVENANCE.has(cols[i].name) || PROVENANCE.has(cols[j].name)) continue;
    const r = un(`SELECT sum(${g(cols[i].name)} IS NOT ${g(cols[j].name)}) diff, count(DISTINCT ${g(cols[i].name)}) d, sum(${g(cols[i].name)} IS NOT NULL) nn FROM ${g(t)}`);
    if (r.diff === 0 && r.d >= 2 && r.nn >= 5) jumelles.push({ table: t, sec: sec(t), a: cols[i].name, b: cols[j].name, lignes: T.get(t).lignes, distincts: r.d });
  }
}
// (c) Dépendances fonctionnelles : A (non unique) détermine B → B est répété à chaque ligne de même A.
const dependances = [];
for (const t of tables) {
  const info = T.get(t);
  if (!aDesDonnees(t) || info.lignes < 10) continue;
  const stat = new Map(info.colonnes.map((c) => [c.name, un(`SELECT count(DISTINCT ${g(c.name)}) d, sum(${g(c.name)} IS NOT NULL) nn FROM ${g(t)}`)]));
  for (const a of info.colonnes) {
    const sa = stat.get(a.name);
    if (PROVENANCE.has(a.name) || sa.d < 3 || sa.nn - sa.d < 8) continue;
    const groupes = un(`SELECT count(*) n FROM (SELECT 1 FROM ${g(t)} WHERE ${g(a.name)} IS NOT NULL GROUP BY ${g(a.name)} HAVING count(*) >= 2)`).n;
    if (groupes < 3) continue;
    for (const b of info.colonnes) {
      if (b.name === a.name || PROVENANCE.has(b.name)) continue;
      const sb = stat.get(b.name);
      if (sb.d < 2 || sb.nn < sa.nn * 0.5) continue;
      const viol = un(`SELECT count(*) n FROM (SELECT 1 FROM ${g(t)} WHERE ${g(a.name)} IS NOT NULL GROUP BY ${g(a.name)} HAVING count(DISTINCT coalesce(CAST(${g(b.name)} AS TEXT), char(0))) > 1)`).n;
      if (viol === 0) dependances.push({ table: t, sec: sec(t), de: a.name, vers: b.name, lignes: info.lignes, valeurs_de: sa.d, valeurs_vers: sb.d, repetees: sa.nn - sa.d, pk: info.pk.join('+'), reciproque: false });
    }
  }
}
for (const d of dependances) d.reciproque = dependances.some((e) => e.table === d.table && e.de === d.vers && e.vers === d.de);
// (d) Lignes entièrement en double hors clé primaire à une colonne.
const doublons = [];
for (const t of tables) {
  const info = T.get(t);
  if (!aDesDonnees(t) || info.pk.length !== 1) continue;
  const autres = info.colonnes.filter((c) => c.name !== info.pk[0]).map((c) => g(c.name));
  if (autres.length === 0) continue;
  const r = un(`SELECT count(*) groupes, coalesce(sum(n), 0) lignes FROM (SELECT count(*) n FROM ${g(t)} GROUP BY ${autres.join(', ')} HAVING count(*) > 1)`);
  if (r.groupes > 0) doublons.push({ table: t, sec: sec(t), groupes: r.groupes, lignes: r.lignes });
}
// (e) Mêmes libellés dans deux tables.
const libelleDe = (t) => ['nom', 'titre', 'libelle'].find((n) => T.get(t).colonnes.some((c) => c.name === n));
const ensembles = new Map();
for (const t of tables) {
  const l = libelleDe(t);
  if (!l || !aDesDonnees(t) || T.get(t).lignes < 3) continue;
  ensembles.set(t, new Set(q(`SELECT DISTINCT lower(trim(${g(l)})) v FROM ${g(t)} WHERE ${g(l)} IS NOT NULL AND trim(${g(l)}) <> ''`).map((r) => r.v)));
}
const memesLibelles = [];
{
  const noms = [...ensembles.keys()];
  for (let i = 0; i < noms.length; i += 1) for (let j = i + 1; j < noms.length; j += 1) {
    const [a, b] = [ensembles.get(noms[i]), ensembles.get(noms[j])];
    const [petit, grand] = a.size <= b.size ? [a, b] : [b, a];
    let communs = 0; const exemples = [];
    for (const v of petit) if (grand.has(v)) { communs += 1; if (exemples.length < 3) exemples.push(v); }
    if (communs >= 5 && communs / petit.size >= 0.5) {
      const lies = parents.get(noms[i]).has(noms[j]) || parents.get(noms[j]).has(noms[i]);
      memesLibelles.push({ a: noms[i], b: noms[j], sec_a: sec(noms[i]), sec_b: sec(noms[j]), valeurs_a: a.size, valeurs_b: b.size, communs, lies_par_cle: lies ? 'oui' : 'non', exemples: exemples.join(' ; ').slice(0, 80) });
    }
  }
}
// (f) Tables de même forme (mêmes noms de colonnes).
const formes = [];
{
  const sig = new Map(tables.map((t) => [t, new Set(T.get(t).colonnes.map((c) => c.name).filter((n) => !/_id$/.test(n) && n !== 'id'))]));
  for (let i = 0; i < tables.length; i += 1) for (let j = i + 1; j < tables.length; j += 1) {
    const [a, b] = [sig.get(tables[i]), sig.get(tables[j])];
    if (a.size < 4 || b.size < 4) continue;
    let inter = 0; for (const n of a) if (b.has(n)) inter += 1;
    const jac = inter / (a.size + b.size - inter);
    if (jac >= 0.75) formes.push({ a: tables[i], b: tables[j], sec_a: sec(tables[i]), sec_b: sec(tables[j]), colonnes_a: a.size, colonnes_b: b.size, communes: inter, ressemblance: jac.toFixed(2) });
  }
}
// (g) Colonnes *_brut et colonnes JSON.
const bruts = [];
const json = [];
const polymorphes = [];
const nomsDeTables = new Set(tables);
for (const t of tables) {
  if (!aDesDonnees(t)) {
    for (const c of T.get(t).colonnes) if (/_brut$/.test(c.name)) bruts.push({ table: t, sec: sec(t), colonne: c.name, remplies: '—', lignes: 0 });
    continue;
  }
  for (const c of T.get(t).colonnes) {
    if (/_brut$/.test(c.name)) bruts.push({ table: t, sec: sec(t), colonne: c.name, remplies: un(`SELECT sum(${g(c.name)} IS NOT NULL) n FROM ${g(t)}`).n, lignes: T.get(t).lignes });
    if (c.type !== 'TEXT') continue;
    const r = un(`SELECT sum(${g(c.name)} IS NOT NULL) nn, sum(substr(ltrim(${g(c.name)}), 1, 1) IN ('{', '[') AND json_valid(${g(c.name)})) j FROM ${g(t)}`);
    if (r.nn >= 3 && r.j / r.nn >= 0.8) json.push({ table: t, sec: sec(t), colonne: c.name, remplies: r.nn, json: r.j });
    const valeurs = q(`SELECT DISTINCT ${g(c.name)} v FROM ${g(t)} WHERE ${g(c.name)} IS NOT NULL LIMIT 80`).map((x) => x.v);
    if (valeurs.length >= 2 && valeurs.length < 80 && valeurs.every((v) => nomsDeTables.has(v))) {
      const voisines = T.get(t).colonnes.filter((x) => x.name !== c.name && /(_id|_cle|^id|^cle)$/.test(x.name) && !T.get(t).fks.some((f) => f.de.includes(x.name))).map((x) => x.name);
      polymorphes.push({ table: t, sec: sec(t), colonne: c.name, tables_visees: valeurs.length, exemples: valeurs.slice(0, 5).join(', '), colonnes_sans_cle: voisines.join(', ') });
    }
  }
}

// ---------- Vues : nombre de tables lues ----------
const vuesLues = vues.map((v) => {
  const cites = new Set();
  for (const m of v.sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_0-9]+)/gi)) if (T.has(m[1]) || vues.some((x) => x.name === m[1])) cites.add(m[1]);
  return { vue: v.name, jointures: (v.sql.match(/\bJOIN\b/gi) || []).length, tables: cites.size, lit: [...cites].join(', ').slice(0, 140) };
}).sort((a, b) => b.jointures - a.jointures);

// ---------- Sorties ----------
const tableau = (lignes, colonnes) => lignes.length === 0 ? '_Rien._\n' : `| ${colonnes.join(' | ')} |\n| ${colonnes.map(() => '---').join(' | ')} |\n${lignes.map((l) => `| ${colonnes.map((c) => String(l[c] ?? '').replaceAll('|', '\\|')).join(' | ')} |`).join('\n')}\n`;
const roleCourt = (t) => (roles.get(t) || []).map((r) => r.role === 'ressource' ? `ressource ${r.ressource}${r.condition ? ' (condition)' : ''}` : r.role === 'hors' ? 'hors ressource' : `${r.role} de ${r.ressource}`).join(' ; ') || 'NON RANGÉE';
const parRole = {};
for (const t of tables) for (const r of roles.get(t) || [{ role: 'non rangée' }]) parRole[r.role] = (parRole[r.role] || new Set()).add(t);
const repartition = Object.entries(parRole).map(([role, s]) => ({ role, tables: s.size }));

const rest = tables.map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), lignes: T.get(t).lignes, role: roleCourt(t).slice(0, 110), herite_de: heritages.get(t).join(', '), appartient_a: [...new Set(proprietaires.get(t))].join(', '), reference: [...parents.get(t)].filter((p) => !proprietaires.get(t).includes(p) && !heritages.get(t).includes(p)).join(', '), niveaux: memoApp.get(t).n }));
const horsAvecContenu = tables.filter((t) => (roles.get(t) || []).some((r) => r.role === 'hors') && !SAISIE.has(sec(t)))
  .map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), lignes: T.get(t).lignes, raison: roles.get(t).find((r) => r.role === 'hors').raison.slice(0, 220) }));
const partagees = tables.filter((t) => (roles.get(t) || []).filter((r) => r.role === 'ressource').length > 1)
  .map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), ressources: roles.get(t).filter((r) => r.role === 'ressource').map((r) => `${r.ressource} ${r.condition}`).join(' ; ').slice(0, 400) }));
const plusieursRoles = tables.filter((t) => new Set((roles.get(t) || []).map((r) => `${r.role}:${r.ressource}`)).size > 1 && !partagees.some((p) => p.table === t))
  .map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), roles: roleCourt(t).slice(0, 300) }));
const capacites = registre.RESSOURCES.map((r) => ({ ressource: r.cle, module: r.module, table: r.table, lot: T.has(r.table) ? lotDe(r.table) : '—', enfants: (r.enfants || []).length, extensions: (r.extensions || []).length, derivees: (r.derivees || []).length, capacites: (() => { try { const c = registre.capacitesDe(r); return Object.entries(c).filter(([, v]) => v === true).map(([k]) => k).join(', ') || JSON.stringify(c).slice(0, 80); } catch { return '?'; } })() }));
const parentSansCle = [];
for (const r of registre.RESSOURCES) for (const [genre, liste] of [['extension', r.extensions], ['enfant', r.enfants], ['derivee', r.derivees]]) for (const e of liste || []) {
  if (!T.has(e.table) || !T.has(r.table)) { parentSansCle.push({ genre, table: e.table, lot: T.has(r.table) ? lotDe(r.table) : '—', ressource: r.cle, table_parent: r.table, constat: 'table absente de la base (table logique des lots ?)' }); continue; }
  const cols = Object.keys(e.parent || {});
  if (cols.length === 0) continue;
  const couvert = T.get(e.table).fks.some((f) => f.vers === r.table && cols.every((c) => f.de.includes(c)));
  if (!couvert) parentSansCle.push({ genre, table: e.table, lot: lotDe(e.table), ressource: r.cle, table_parent: r.table, constat: `lien ${JSON.stringify(e.parent)} sans clé étrangère vers ${r.table} ; clés étrangères de la table : ${T.get(e.table).fks.filter((f) => f.vers !== 'famille').map((f) => `(${f.de.join(',')}) → ${f.vers}`).join(' ; ') || 'aucune'}` });
}
const chaines = tables.filter((t) => memoApp.get(t).n >= 2).map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), role: roleCourt(t).slice(0, 70), niveaux: memoApp.get(t).n, chaine: memoApp.get(t).chaine.join(' → ') })).sort((a, b) => b.niveaux - a.niveaux || a.table.localeCompare(b.table));
const plusieursProprietaires = tables.filter((t) => new Set(proprietaires.get(t)).size >= 2).map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), role: roleCourt(t).slice(0, 70), appartient_a: [...new Set(proprietaires.get(t))].join(', '), cle_primaire: T.get(t).pk.join('+') }));
const multiParents = tables.filter((t) => parents.get(t).size >= 4).map((t) => ({ table: t, lot: lotDe(t), sec: sec(t), parents: parents.get(t).size, vers: [...parents.get(t)].join(', ') })).sort((a, b) => b.parents - a.parents);
for (const r of redondances) r.lot = lotDe(r.table);
const deduites = redondances.filter((r) => r.n > 0 && r.egal === r.n);
const parfois = redondances.filter((r) => r.n > 0 && r.egal > 0 && r.egal < r.n);
const jamais = redondances.filter((r) => r.n > 0 && !r.egal);
const sansDonnees = redondances.filter((r) => !r.n);
for (const l of [copies, jumelles, dependances, doublons, bruts, polymorphes, json]) for (const x of l) x.lot = lotDe(x.table);
for (const x of memesLibelles) x.lots = [...new Set([lotDe(x.a), lotDe(x.b)])].join('');
for (const x of formes) x.lots = [...new Set([lotDe(x.a), lotDe(x.b)])].join('');
dependances.sort((a, b) => b.repetees - a.repetees);
memesLibelles.sort((a, b) => b.communs - a.communs);
formes.sort((a, b) => b.ressemblance - a.ressemblance);
const histo = {}; for (const t of tables) histo[memoApp.get(t).n] = (histo[memoApp.get(t).n] || 0) + 1;

const document = (lot) => {
  const du = (l) => lot ? l.filter((x) => (x.lot ?? x.lots ?? '').includes(lot)) : l;
  const dep = du(dependances);
  return `# Relevé d'architecture de la base${lot ? ` — lot ${lot} (sections ${LOTS[lot].join(', ')})` : ''}

Produit par \`architecture.mjs\` sur l'extrait \`${path.relative(racine, cheminBase)}\` : des **pistes à confirmer ou à écarter**, pas des verdicts. Base entière : ${tables.length} tables, ${vues.length} vues, ${registre.RESSOURCES.length} ressources REST. Hors relevé : la provenance (\`famille\`, \`famille_id\`, \`source_ref\`, \`origine\`), retirée à la 1.0.

## 1. Rangement REST (registre \`client/src/lib/ressources.mjs\`)

Base entière : ${repartition.map((r) => `${r.role} ${r.tables}`).join(', ')}.

### 1.1 Table partagée par plusieurs ressources (par condition)
${tableau(du(partagees), ['table', 'sec', 'ressources'])}
### 1.2 Table qui a plusieurs parents dans le registre
${tableau(du(plusieursRoles), ['table', 'sec', 'roles'])}
### 1.3 Tables de contenu hors ressource
${tableau(du(horsAvecContenu), ['table', 'sec', 'lignes', 'raison'])}
### 1.4 Enfant, extension ou dérivée dont le lien du registre n'est pas une clé étrangère vers la table du parent
${tableau(du(parentSansCle), ['genre', 'table', 'ressource', 'table_parent', 'constat'])}
### 1.5 Ressources et capacités
${tableau(du(capacites), ['ressource', 'module', 'table', 'enfants', 'extensions', 'derivees', 'capacites'])}
## 2. Chaînes d'appartenance et liens indirects

Trois genres de clé étrangère, déduits de la structure (à corriger à la relecture) : **héritage** (elle est la clé primaire ou une clé unique à elle seule : ligne 1:1 du parent), **appartenance** (obligatoire, elle fait partie de la clé primaire ou d'une clé unique, ou supprime en cascade, ou la table porte le nom du parent en préfixe : la ligne n'existe qu'avec son parent), **référence** (le reste). \`niveaux\` = plus longue chaîne d'appartenance. Base entière : ${Object.entries(histo).map(([n, c]) => `${n} niveau(x) → ${c} tables`).join(', ')} ; ON DELETE : ${JSON.stringify(onDelete)}.

### 2.1 Tables à deux niveaux d'appartenance ou plus (sous-ressource d'une sous-ressource)
${tableau(du(chaines), ['table', 'sec', 'role', 'niveaux', 'chaine'])}
### 2.2 Tables qui appartiennent à deux parents ou plus
${tableau(du(plusieursProprietaires), ['table', 'sec', 'role', 'appartient_a', 'cle_primaire'])}
### 2.3 Tables à quatre parents ou plus (tous genres)
${tableau(du(multiParents), ['table', 'sec', 'parents', 'vers'])}
### 2.4 Cycles et auto-références (base entière)
Cycles : ${cycles.length ? cycles.join(' ; ') : 'aucun'}. Auto-références : ${autoRef.join(', ') || 'aucune'}.

### 2.5 Clé directe qui double un chemin indirect (T → A, et T → B → … → A)
\`n\` lignes jointes, \`egal\` celles où la clé directe vaut celle du chemin, \`direct_nul\` celles où la clé directe est vide.

**La clé directe se déduit toujours du chemin (\`egal = n\`)** : valeur portée deux fois, ou garde-fou voulu ?
${tableau(du(deduites), ['table', 'sec', 'directe', 'indirecte', 'n', 'egal'])}
**Elle en diffère parfois** : deux sens différents, ou incohérence ?
${tableau(du(parfois), ['table', 'sec', 'directe', 'indirecte', 'n', 'egal', 'direct_nul'])}
Jamais égales (deux rôles différents, à ne pas relire) : ${du(jamais).length}. Sans donnée dans l'extrait : ${du(sansDonnees).length}${du(sansDonnees).length ? ` (${[...new Set(du(sansDonnees).map((r) => r.table))].join(', ')})` : ''}.

### 2.6 Colonne qui nomme une table (lien polymorphe : aucune clé étrangère possible)
${tableau(du(polymorphes), ['table', 'sec', 'colonne', 'tables_visees', 'exemples', 'colonnes_sans_cle'])}
### 2.7 Colonnes de texte qui portent du JSON
${tableau(du(json), ['table', 'sec', 'colonne', 'remplies', 'json'])}
### 2.8 Vues, par nombre de jointures (base entière)
${tableau(vuesLues, ['vue', 'jointures', 'tables', 'lit'])}
## 3. Valeurs portées deux fois

### 3.1 Colonne de même nom chez l'enfant et chez son parent, égale dans au moins 90 % des lignes
${tableau(du(copies), ['table', 'sec', 'parent', 'par', 'colonne', 'lignes', 'egales', 'distincts'])}
### 3.2 Deux colonnes d'une même table toujours égales
${tableau(du(jumelles), ['table', 'sec', 'a', 'b', 'lignes', 'distincts'])}
### 3.3 Une colonne non unique en détermine une autre (la valeur se répète à chaque ligne)
${dep.length} dépendances relevées${dep.length > 60 ? ', les 60 plus répétées ci-dessous (le reste : `architecture.json`, clé `dependances`)' : ''}. \`repetees\` = lignes où la valeur est répétée ; \`reciproque\` : les deux colonnes se déterminent l'une l'autre (deux codages d'une même chose). Beaucoup sont fortuites sur de petites tables : ne garder que celles qui ont un sens.
${tableau(dep.slice(0, 60), ['table', 'sec', 'de', 'vers', 'lignes', 'valeurs_de', 'valeurs_vers', 'repetees', 'pk', 'reciproque'])}
### 3.4 Lignes entièrement en double (hors identifiant)
${tableau(du(doublons), ['table', 'sec', 'groupes', 'lignes'])}
### 3.5 Mêmes libellés dans deux tables (au moins 5, et la moitié de la plus petite)
${tableau(du(memesLibelles), ['a', 'sec_a', 'b', 'sec_b', 'valeurs_a', 'valeurs_b', 'communs', 'lies_par_cle', 'exemples'])}
### 3.6 Tables de même forme (noms de colonnes communs à 75 % ou plus)
${tableau(du(formes), ['a', 'sec_a', 'b', 'sec_b', 'colonnes_a', 'colonnes_b', 'communes', 'ressemblance'])}
### 3.7 Colonnes \`*_brut\`
${tableau(du(bruts), ['table', 'sec', 'colonne', 'remplies', 'lignes'])}
## 4. Les tables${lot ? ' du lot' : ''}

${tableau(du(rest), ['table', 'sec', 'lignes', 'role', 'herite_de', 'appartient_a', 'reference', 'niveaux'])}`;
};
if (LOT && !LOTS[LOT]) arreter(`--lot attend ${Object.keys(LOTS).join(', ')}`);
const sortie = EN_JSON ? JSON.stringify({ rest, repartition, partagees, plusieursRoles, horsAvecContenu, parentSansCle, capacites, chaines, plusieursProprietaires, multiParents, cycles, autoRef, redondances, copies, jumelles, dependances, doublons, memesLibelles, formes, bruts, polymorphes, json, vuesLues, onDelete, histo }, null, 1) : document(LOT);
if (SORTIE) writeFileSync(path.resolve(SORTIE), sortie); else console.log(sortie);
