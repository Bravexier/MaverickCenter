// Migration de données 0005-orthographe-base : passe complète d'orthographe sur toute la base (décision R10), après 0003 (sorts et magies).
// Le registre `data/migrations/0005-orthographe-base.json` (table, clé, colonne, avant, après, nature, raison, source) est la trace de chaque correction ;
// ces tests vérifient qu'elle n'a changé qu'une graphie : ni chiffre, ni signe, ni dé, ni identifiant, ni clé de nom, ni adresse, ni lien, ni citation de la fiche,
// que chaque correction est bien dans la base et que les fautes relevées ne sont pas revenues. Le site de dev est la source des données qu'il modifie
// (décision du propriétaire) : une correction se lit dans la cellule telle que les migrations l'ont laissée (historique_modification,
// lib/historique-site.mjs) ; les fautes relevées, elles, ne doivent revenir nulle part, état courant compris.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ouvrirBase, trouverRacine } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { TABLES_DES_NOTES } from '../src/lib/notes-de-version.mjs';
import { normalize } from '../src/lib/text.mjs';
import { mixtesSorties } from '../src/lib/sortie-du-contenu.mjs';
import { baseDImport } from './aide-base-d-import.mjs';
import { PAGES_REFAITES_PAR_LE_CLASSEUR_V10 } from './aide-classeur-v10.mjs';
import { textesReecrits } from './aide-textes-reecrits.mjs';
import { ecrituresDuTexte } from './aide-ecritures-du-lien.mjs';
import { ouLitLa0124 } from './aide-migration-0124.mjs';
import { testRetireAvecLeContenu } from './aide-sortie-du-contenu.mjs';

const racine = trouverRacine();
const dossier = join(racine, 'data', 'migrations');
// Le registre et le SQL de la 0005 sortent du dépôt le jour J du lot 12 (R296), et les tests qui les éprouvent avec eux
// (src/lib/sortie-du-contenu.mjs#RETIRES_AVEC_LE_CONTENU) : lus à la demande ; les tests de la base (fautes revenues, identifiants…) restent.
const testDeLaMigration = testRetireAvecLeContenu(import.meta.url);
let lue;
const laMigration = () => (lue ??= (() => {
  const registre = JSON.parse(readFileSync(join(dossier, '0005-orthographe-base.json'), 'utf8'));
  return { registre, sql: readFileSync(join(dossier, '0005-orthographe-base.sql'), 'utf8'), corrections: registre.corrections };
})());
const db = ouvrirBase({ sansExemples: false });
const historique = historiqueSite(db);
// 0006 (noms à trancher) a corrigé ensuite des noms dans certaines de ces cellules : on y lit le texte de 0005 en défaisant ces renommages
// (lus par les seuls tests du registre de la 0005, retirés avec le contenu ; la 0006, la 0111 et la 0121 sortent avec les migrations mixtes : sorties,
// ils ne sont pas lus)
const noms0006 = mixtesSorties() ? null : JSON.parse(readFileSync(join(dossier, '0006-orthographe-noms.json'), 'utf8')).corrections;
// Une migration postérieure qui réécrit par fragments une phrase que 0005 a corrigée (registre `textes` de la 0111, R224 (1) : les copies corrigées là où
// elles contredisent une décision ; de la 0121, R254 (3) : la fin « et est imposée quand… » de l'Archimage retirée) : la correction est admise retirée
// quand le fragment réécrit la contenait et que la réécriture est en place
const REECRITURES_POSTERIEURES = mixtesSorties() ? null : textesReecrits('0111-relecture-des-regles-contre-les-decisions', '0121-maj-decembre-suites');
const reecriteApres = (c, v) => REECRITURES_POSTERIEURES.some((t) => t.table === c.table && t.col === c.col && JSON.stringify(t.cle) === JSON.stringify(c.cle)
  && t.avant.includes(c.apres) && !t.apres.includes(c.apres) && v.includes(t.apres));
const avant0006 = (c, texte) => noms0006.filter((n) => n.table === c.table && n.col === c.col && JSON.stringify(n.cle) === JSON.stringify(c.cle))
  .reduceRight((t, n) => t.replaceAll(n.apres, n.avant), texte);

const NATURES = ['accent', 'casse', 'espace', 'frappe', 'grammaire', 'orthographe', 'ponctuation'];
// tables de trace ou de clés : jamais réécrites (sources citées, écarts entre sources, alias, étiquettes, commentaires orphelins identifiés par l'empreinte de leur texte)
const INTOUCHABLES = ['source', 'ecart_source', 'alias', 'page_tag', 'page_source', 'page_entite', 'famille', 'type_page', 'correction', 'commentaire_orphelin'];
// colonnes de noms : un nom est un identifiant, il ne change que si sa clé normalisée reste la même
const NOMS = ['nom', 'titre', 'nom_brut', 'capacite_nom', 'don_base_nom', 'sort_nom_brut', 'nom_source', 'libelle_fiche', 'ethnie_brut', 'donnees.specialite'];
// ce qu'une correction d'orthographe ne doit jamais toucher : chiffres, signes d'opération, dés (même règle que pour 0003)
const REGLE = /[0-9+−×÷/%=<>]|(?<![\p{L}])-|-(?![\p{L}])|\bd\d/giu;
const regle = (s) => (s.match(REGLE) ?? []).join('');
const mots = (s) => s.split(/[\s’'«»"“”,;:.!?()-]+/).filter(Boolean).length;
const lettres = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').length;

/**
 * Valeur d'une cellule du registre (`donnees.<clé>` : une valeur du JSON de frontmatter de la page), telle que les migrations l'ont laissée : avant les
 * modifications du site de dev (une ligne qu'il a supprimée se lit dans l'historique).
 */
function valeur(c) {
  const col = c.col.startsWith('donnees.') ? 'donnees' : c.col;
  const v = historique.valeurDImport(c.table, c.cle, col);
  if (v === undefined || v === null) return undefined;
  return c.col.startsWith('donnees.') ? JSON.parse(v)[c.col.slice(8)] : v;
}

testDeLaMigration('registre : corrections décrites, de nature connue, qui changent bien le texte, hors des tables de trace et de clés', () => {
  const { registre, corrections } = laMigration();
  assert.equal(registre.migration, '0005-orthographe-base');
  assert.ok(corrections.length > 4000, `entrées du registre : ${corrections.length}`);
  for (const c of corrections) {
    const nom = `${c.table} ${JSON.stringify(c.cle)} ${c.col}`;
    assert.ok(NATURES.includes(c.nature), `${nom} : nature « ${c.nature} »`);
    assert.ok(c.avant && c.apres && c.raison && c.source, `${nom} : avant, après, raison et source sont obligatoires`);
    assert.notEqual(c.avant, c.apres, `${nom} : « ${c.avant} » inchangé`);
    assert.ok(!INTOUCHABLES.includes(c.table), `${nom} : table intouchable`);
    assert.ok(!/(^|_)(id|cle)$|^slug$|^source_ref$|^origine$/.test(c.col), `${nom} : colonne de clé`);
  }
});

testDeLaMigration('registre : aucune correction ne touche un chiffre, un signe, un dé, n’ajoute ni ne retire de mot (au plus une soudure ou une séparation : « plus part » -> « plupart », « quelque » -> « quel que »)', () => {
  const { corrections } = laMigration();
  for (const c of corrections) {
    const ecart = `${c.table} ${c.col} : « ${c.avant} » -> « ${c.apres} »`;
    assert.equal(regle(c.apres), regle(c.avant), `${ecart} change un chiffre, un signe ou un dé`);
    if (c.nature === 'espace' || c.nature === 'ponctuation') continue;
    const separation = mots(c.apres) === mots(c.avant) + 1 && Math.abs(lettres(c.apres) - lettres(c.avant)) <= 3;
    assert.ok(mots(c.apres) <= mots(c.avant) || separation, `${ecart} ajoute un mot`);
    assert.ok(mots(c.avant) - mots(c.apres) <= 1, `${ecart} retire un mot`);
    assert.ok(lettres(c.apres) >= lettres(c.avant) - 4, `${ecart} supprime des lettres au-delà d'une coquille`);
  }
});

testDeLaMigration('registre : ni adresse ni lien [[…]] touchés ; un nom ne change que d’accents, de casse ou de traits d’union (sa clé reste la même)', () => {
  const { corrections } = laMigration();
  for (const c of corrections) {
    assert.ok(!/https?:|\[\[|\]\]/.test(c.avant + c.apres), `${c.table} ${c.col} : « ${c.avant} » touche une adresse ou un lien`);
    if (NOMS.includes(c.col)) assert.equal(normalize(c.apres), normalize(c.avant), `${c.table} ${JSON.stringify(c.cle)} : le nom « ${c.avant} » changerait de clé`);
  }
  for (const p of db.prepare('SELECT id, titre, titre_cle FROM page').all()) assert.equal(normalize(p.titre), p.titre_cle, `${p.id} : titre et clé désaccordés`);
});

// Corrections dont le texte a été retiré depuis par une migration de données, sur décision du propriétaire : décision R95 (« Suppression de la création
// par pièces »), migration 0055, qui retire de la page « Armures » les paragraphes sur la création par pièces. Le texte corrigé est dans ce que la
// migration retire, et plus dans la base.
const RETIREES = [
  { migration: '0055-armure-une-armure-six-parties.sql', table: 'page', cle: { id: 'ressources/armures' }, col: 'corps_md', apres: 'armure en' },
  { migration: '0055-armure-une-armure-six-parties.sql', table: 'page', cle: { id: 'ressources/armures' }, col: 'corps_md', apres: '2 lingots de fer fassent l' },
  // décision R231 (« J'aimerai ré écrire les deux pages »), migration 0112 : le corps de « Se défendre » (guide/attaque-et-defense) est réécrit en entier
  ...['deux conditions doivent', 'être réunies pour', 'Esquive a un', 'case parcourue pour'].map((apres) => (
    { migration: '0112-r231-attaquer-et-se-defendre.sql', table: 'page', cle: { id: 'guide/attaque-et-defense' }, col: 'corps_md', apres })),
  // décision R237 (7) (MAJ-X3 : « Améliorations cadavériques » supprimées du site), migration 0117 : le corps de « Animation des morts » est réécrit en
  // entier (UPDATE page SET corps_md = '…' WHERE id = '…'), sans le tableau des améliorations cadavériques : son titre et ses lignes, où étaient toutes
  // les corrections de la page (chacune est vérifiée absente du corps réécrit)
  { migration: '0117-magies-v10-specialisations.sql', table: 'page', cle: { id: 'bestiaire/animation-des-morts' }, col: 'corps_md', celluleReecrite: true },
  // décision R237 (1) (MAJ-X1 : « tous ses changements s'appliquent », dont les stades 3 de la Paralysie et de la Surdité), migration 0117 : l'effet du
  // stade 3 de la Paralysie est réécrit en entier par le classeur de Décembre, sans la phrase corrigée
  { migration: '0117-magies-v10-specialisations.sql', table: 'etat_stade', cle: { etat_id: 'guide/liste-des-alterations-d-etat#etat:paralysie', rang: 3 }, col: 'effet',
    apres: 'Le résultat d', celluleReecrite: true },
];
/** La migration réécrit la cellule entière : « UPDATE <table> SET <col> = '…' WHERE <clé> = … [AND …]; » (les ids n'ont aucun caractère spécial d'expression). */
const celluleReecritePar = (migration, { table, col, cle }) => new RegExp(`^UPDATE ${table} SET ${col} = '(?:[^']|'')*' WHERE ${Object.entries(cle)
  .map(([k, v]) => `${k} = ${typeof v === 'number' ? v : `'${v}'`}`).join(' AND ')};$`, 'm')
  .test(readFileSync(join(dossier, migration), 'utf8'));
// Corrections d'une cellule vidée depuis par une migration, sur décision du propriétaire : R237 (7) (« Améliorations cadavériques » supprimées du site),
// migration 0117, qui met à NULL le titre du tableau de l'invocation « Animation des morts » (UPDATE invocation SET … tableau_titre = NULL … WHERE id = '…')
const VIDEES = [{ migration: '0117-magies-v10-specialisations.sql', table: 'invocation', cle: { id: 'bestiaire/animation-des-morts' }, col: 'tableau_titre' }];
const videe = (c) => VIDEES.find((r) => r.table === c.table && r.col === c.col && JSON.stringify(r.cle) === JSON.stringify(c.cle));
const videePar = ({ migration, table, col, cle }) => new RegExp(`^UPDATE ${table} SET (?:[^\n]*?, )?${col} = NULL(?:, [^\n]*?)? WHERE id = '${cle.id}';$`, 'm')
  .test(readFileSync(join(dossier, migration), 'utf8'));
// Corrections d'une ligne supprimée depuis par une migration, sur décision du propriétaire : R237 (7) (« les météos Saccage temporel et Zone vide »
// supprimées du site), migration 0117 (« DELETE FROM <table> WHERE <colonne> IN ('…', …); ») : la ligne n'est plus dans la base
const SUPPRESSIONS = [
  { migration: '0117-magies-v10-specialisations.sql', table: 'meteo', colonne: 'id' },
  { migration: '0117-magies-v10-specialisations.sql', table: 'meteo_effet', colonne: 'meteo_id' },
];
/** Les valeurs de `colonne` des lignes que la migration supprime de `table`. */
const supprimeesDe = ({ migration, table, colonne }) => {
  const m = new RegExp(`^DELETE FROM ${table} WHERE ${colonne} (?:= ('[^']*')|IN \\(([^)]*)\\));$`, 'm').exec(readFileSync(join(dossier, migration), 'utf8'));
  return new Set([...(m?.[1] ?? m?.[2] ?? '').matchAll(/'([^']*)'/g)].map((x) => x[1]));
};
const supprimee = (c) => SUPPRESSIONS.find((r) => r.table === c.table && supprimeesDe(r).has(c.cle[r.colonne]));
const retiree = (c) => RETIREES.find((r) => r.table === c.table && r.col === c.col && JSON.stringify(r.cle) === JSON.stringify(c.cle) && ((r.celluleReecrite && !r.apres) || r.apres === c.apres));
// Corrections dont la valeur a changé depuis par une migration de données, sur décision du propriétaire : décision R155 (« Grande faiblesse :
// multiplier par 3 (pas 4) Sensibilité : multiplier par 4 (pas 8) »), migration 0074. La graphie corrigée (« subis ») reste : la migration part du
// texte corrigé (la garde de son UPDATE) et écrit la nouvelle valeur.
const CHANGEES = [
  { migration: '0074-r155-multiplicateurs-des-paliers-de-resistance.sql', table: 'resistance_palier', cle: { id: 'grande_vulnerabilite' }, col: 'effet_brut',
    apres: 'dégâts subis x4', maintenant: 'dégâts subis x3' },
  { migration: '0074-r155-multiplicateurs-des-paliers-de-resistance.sql', table: 'resistance_palier', cle: { id: 'sensibilite' }, col: 'effet_brut',
    apres: 'dégâts subis x8', maintenant: 'dégâts subis x4' },
];
const changee = (c) => CHANGEES.find((r) => r.table === c.table && r.col === c.col && JSON.stringify(r.cle) === JSON.stringify(c.cle) && r.apres === c.apres);
// Corrections d'une ligne fondue depuis dans une autre par une migration, sur décision du propriétaire : décision R167 (« il faudrai mélanger les deux
// tableaux d'amélioration (dans la DB uniquement) »), migration 0081, qui fond chaque amélioration d'arme élémentaire dans l'amélioration d'arme du même
// niveau, au même effet (garde de la migration). Le texte corrigé est dans la ligne qui reste.
const FONDUES = [
  { migration: '0081-r167-armes-elementaires.sql', table: 'amelioration_equipement', cle: { id: 'ressources/pieces-elementaires#amelioration:arme-elementaire:10' },
    dans: { id: 'ressources/armes#amelioration:arme:10' } },
];
const fondue = (c) => FONDUES.find((r) => r.table === c.table && JSON.stringify(r.cle) === JSON.stringify(c.cle));
// Corrections dans lesquelles une décision du propriétaire a inséré des mots depuis : décision R180 (« [Mode Hyper] Lumière Toutes les amplification
// deviennent des IC en plus de tout le reste »), migration 0087 : « une protection est » devient « une protection ou une amplification est ». La
// graphie corrigée reste : les mots corrigés sont dans la nouvelle phrase, dans le même ordre. (La page « Liste des effets mode hyper », que le site
// de dev avait modifiée, gardait « une protection est » ; elle est retirée depuis : migration 0095, ci-dessous.)
const INSEREES = ['classeur_modes', 'fiche'].map((v) => ({
  table: 'mode_hyper_effet', cle: { id: `${v}:magies/magie-de-la-lumiere:bi` }, col: 'effet',
  decision: 'R180', apres: 'une protection est', maintenant: 'une protection ou une amplification est',
}));
const inseree = (c) => INSEREES.find((r) => r.table === c.table && r.col === c.col && JSON.stringify(r.cle) === JSON.stringify(c.cle) && r.apres === c.apres);
// Corrections d'une page retirée depuis par une migration, sur décision du propriétaire : R184 (9) (« Mode Hyper (Magie) », « En résumé » supprimées)
// et R184 (7), R185 (3) (« Résistance/Faiblesse Magie » et « Les situations avancées » absorbées : leur texte, déplacé tel quel par db:sync-pages,
// est dans d'autres pages, sauf les doublons retirés), migration 0091 (nouveau plan des pages de règles). La page n'est plus dans la base ; la
// migration la nomme dans son « DELETE FROM page ». De même, à la demande du propriétaire (2026-11-06) : « Postures » (doublon de « Les postures »),
// migration 0094 ; « Liste des effets mode hyper » (doublon de « Le Mode Hyper », R187), migration 0095. Les corrections des autres lignes restent
// contrôlées, dont celles des textes du Mode Hyper (mode_texte, ids figés « guide/liste-des-effets-mode-hyper#texte:… »).
const PAGES_RETIREES = [
  { migration: '0091-r184-plan-des-regles.sql',
    pages: ['guide/en-resume-deroulement-d-un-tour', 'guide/mode-hyper-magie', 'guide/resistance-faiblesse-magie', 'guide/situations-avancees'] },
  { migration: '0094-retrait-pages-doublons-des-combats.sql', pages: ['guide/postures'] },
  { migration: '0095-retrait-liste-des-effets-mode-hyper.sql', pages: ['guide/liste-des-effets-mode-hyper'] },
];
const pageRetiree = (c) => c.table === 'page' && PAGES_RETIREES.some((r) => r.pages.includes(c.cle.id));
/** Les ids que le « DELETE FROM page » d'une migration retire : « WHERE id IN ('…', …) » ou « WHERE id = '…' ». */
const supprimeesPar = (migration) => {
  const sql = readFileSync(join(dossier, migration), 'utf8');
  const m = sql.match(/^DELETE FROM page WHERE id IN \(([^)]*)\);$/m)?.[1] ?? sql.match(/^DELETE FROM page WHERE id = ('[^']*');$/m)?.[1] ?? '';
  return [...m.matchAll(/'([^']*)'/g)].map((x) => x[1]);
};
// Corrections d'une phrase retirée depuis d'une page restée, sur décision du propriétaire : R184 (7) (« Supprime tous les doublons. Là où il y avais la
// liste des résistances et faiblesses renvoie désormais à cette nouvelle page »), retouche E12 de la spécification de game-design (db:sync-pages, même
// lot que la migration 0091) : la phrase sur les crans de « Fiche de personnage : Tableau Résistances/Faiblesses » est retirée, son lien « ici » vise
// la page « Résistances et faiblesses ». Le renvoi se lit tel que la 0091 l'a écrit, ou avec la balise que la migration 0098 a faite de son lien
// (test/aide-ecritures-du-lien.mjs ; mots-clés de la base d'import, comme la cellule lue par valeurDImport).
const DOUBLONS_R184 = [{ table: 'page', cle: { id: 'guide/fiche-tableau-resistances-faiblesses' }, col: 'corps_md',
  renvoi: 'tout est indiqué [[guide/resistances-et-faiblesses|ici]].', phrase: 'Ce que vous devez savoir c’est que les résistances et faiblesses communiquent' }];
const doublonR184 = (c) => DOUBLONS_R184.find((r) => r.table === c.table && r.col === c.col && JSON.stringify(r.cle) === JSON.stringify(c.cle));
const dansLOrdre = (mots, phrase) => { let i = 0; for (const m of phrase.split(' ')) if (m === mots[i]) i++; return i === mots.length; };

testDeLaMigration('base : chaque correction est faite (le texte corrigé est dans sa cellule, aux noms corrigés par 0006 près)', () => {
  const { corrections } = laMigration();
  for (const r of SUPPRESSIONS) assert.ok(corrections.some((c) => supprimee(c) === r), `${r.table} : une correction du registre sur une ligne supprimée`);
  for (const r of VIDEES) assert.ok(corrections.some((c) => videe(c) === r), `${r.table} ${r.col} : une correction du registre`);
  for (const r of RETIREES) assert.ok(corrections.some((c) => retiree(c) === r), `${r.apres ?? r.cle.id} : une correction du registre`);
  for (const r of CHANGEES) assert.ok(corrections.some((c) => changee(c) === r), `${r.apres} : une correction du registre`);
  for (const f of FONDUES) assert.match(readFileSync(join(dossier, f.migration), 'utf8'), /WHERE a\.cible <> 'arme_elementaire';/, `${f.migration} : fond la ligne`);
  for (const r of INSEREES) {
    assert.ok(corrections.some((c) => inseree(c) === r), `${r.table} ${JSON.stringify(r.cle)} « ${r.apres} » : une correction du registre`);
    assert.ok(dansLOrdre(r.apres.split(' '), r.maintenant), `${r.maintenant} : garde les mots corrigés, dans l'ordre`);
  }
  for (const { migration, pages } of PAGES_RETIREES) {
    const supprimees = supprimeesPar(migration);
    for (const id of pages) {
      assert.ok(supprimees.includes(id), `${id} : supprimée par ${migration}`);
      assert.equal(db.prepare('SELECT count(*) AS n FROM page WHERE id = ?').get(id).n, 0, `${id} : absente de la base`);
      assert.ok(corrections.some((c) => pageRetiree(c) && c.cle.id === id), `${id} : une correction du registre`);
    }
  }
  for (const c0 of corrections) {
    if (pageRetiree(c0)) continue;
    const f = fondue(c0);
    // le texte de « Accessoires et Ceinture », passé tel quel dans « Inventaire/Sac à dos » par la migration 0124 (R272) : lu dans cette page
    const c = f ? { ...c0, cle: f.dans } : ouLitLa0124(c0);
    const sp = supprimee(c);
    if (sp) {
      assert.equal(valeur(c), undefined, `${c.table} ${JSON.stringify(c.cle)} : supprimée par ${sp.migration}`);
      continue;
    }
    const vd = videe(c);
    if (vd) {
      assert.ok(videePar(vd), `${c.table} ${JSON.stringify(c.cle)} ${c.col} : vidée par ${vd.migration}`);
      assert.equal(valeur(c), undefined, `${c.table} ${JSON.stringify(c.cle)} ${c.col} : vide à l'import`);
      continue;
    }
    if (c.table === 'page' && PAGES_REFAITES_PAR_LE_CLASSEUR_V10.has(c.cle.id)) continue; // Markdown refait par le lot source du classeur V10
    const v = valeur(c);
    assert.ok(typeof v === 'string', `${c.table} ${JSON.stringify(c.cle)} : ligne absente de la base`);
    const r = retiree(c);
    if (r) {
      if (r.celluleReecrite) assert.ok(celluleReecritePar(r.migration, c), `${c.table} ${JSON.stringify(c.cle)} : cellule réécrite en entier par ${r.migration}`);
      else assert.ok(readFileSync(join(dossier, r.migration), 'utf8').includes(c.apres), `${c.apres} : dans le texte que ${r.migration} retire`);
      assert.ok(!v.includes(c.apres), `${c.apres} : retiré de la base`);
      continue;
    }
    const d = doublonR184(c);
    if (d && !v.includes(c.apres)) {
      assert.ok(ecrituresDuTexte(baseDImport(), d.renvoi).some((f) => v.includes(f)) && !v.includes(d.phrase), `${c.table} ${JSON.stringify(c.cle)} : la phrase en double retirée, le renvoi en place (R184 (7))`);
      continue;
    }
    const n = changee(c);
    if (n) {
      assert.ok(readFileSync(join(dossier, n.migration), 'utf8').includes(`${c.col} = '${c.apres}'`), `${c.apres} : la valeur d'avant que ${n.migration} garde`);
      assert.equal(v, n.maintenant, `${c.table} ${JSON.stringify(c.cle)} : la valeur de ${n.migration}`);
      continue;
    }
    const i = inseree(c);
    if (i) {
      assert.ok(v.includes(i.maintenant) && !v.includes(c.avant), `${c.table} ${JSON.stringify(c.cle)} : « ${i.maintenant} » (décision ${i.decision}), sans « ${c.avant} »`);
      continue;
    }
    assert.ok(v.includes(c.apres) || avant0006(c, v).includes(c.apres) || reecriteApres(c, v), `${c.table} ${JSON.stringify(c.cle)} ${c.col} : « ${c.apres} » absent (corrigé à partir de « ${c.avant} »)`);
  }
});

testDeLaMigration('migration SQL : une ligne de commentaire par entrée du registre, et seule la version du schéma change (aucune table créée ni supprimée)', () => {
  const { sql, corrections } = laMigration();
  const lignes = sql.split('\n').filter((l) => /^-- [a-z_]+ .+ \[[a-zé]+\] : « /.test(l));
  assert.equal(lignes.length, corrections.length, 'une ligne de commentaire par entrée du registre');
  assert.doesNotMatch(sql, /^\s*(CREATE|DROP|ALTER)\b/im, 'migration de données : pas de changement de structure');
  assert.doesNotMatch(sql, /\b(BEGIN|COMMIT|PRAGMA)\b/i, 'le migrateur gère la transaction');
});

test('citations de la fiche « telles quelles » : les tableaux d’écarts des races gardent le texte de la fiche, fautes comprises', () => {
  const elfeNoir = historique.valeurDImport('page', { id: 'races/elfe-noir' }, 'corps_md'); // tel que l'import et les migrations l'ont écrit
  const ligne = elfeNoir.split('\n').find((l) => l.startsWith('| Don de l\'ethnie « Elfe Salé »'));
  const [, , onglet, fiche] = ligne.split(/(?<!\\)\|/).map((s) => s.trim());
  assert.match(onglet, /à tous les tests d'artisanat/, 'colonne de l’onglet (retenue) corrigée');
  assert.match(fiche, /à tout les tests d'artisanat/, 'colonne de la fiche citée telle quelle');
});

test('fautes relevées disparues des textes (rien n’est revenu)', () => {
  const fautes = [/\bdégats?\b/i, /Caractéritiques/, /\brésisantante/, /\bacc?eu?illir\b/, /\bparmis\b/, /\bpermision/, /\battauqe/, /\bArbalètrier/,
    /\bNécomancie\b/, /\bintermédaire/, /\bsuplementaire/, /\bnécéssaire/, /\bmagestueux/, /\btrébuchetavec/, /\bEchelle\b/, /\bect\b/, /\bAMELIORATION\b/];
  // section 15 (notes de version, historique des modifications du site) sautée : des traces, qui citent la production d'avant la livraison (master
  // peut précéder cette migration) et les valeurs au moment de chaque modification (lib/notes-de-version.mjs#TABLES_DES_NOTES) ; le texte des
  // règles qu'elles citent est contrôlé ici dans sa propre table
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts%' AND name NOT LIKE 'sqlite_%'").all()
    .map((t) => t.name).filter((t) => !INTOUCHABLES.includes(t) && !TABLES_DES_NOTES.includes(t));
  assert.ok(tables.includes('page') && tables.includes('sort') && tables.length > 100, `${tables.length} tables balayées`);
  for (const t of tables) {
    // un portrait (migration 0033) est une image en base64, pas un texte
    const cols = db.prepare(`PRAGMA table_info("${t}")`).all().filter((c) => c.type === 'TEXT' && !/(_id|^id|_cle|^cle|^slug|^source_ref|^origine|^portrait)$/.test(c.name));
    for (const col of cols) {
      for (const { v } of db.prepare(`SELECT "${col.name}" AS v FROM "${t}" WHERE "${col.name}" IS NOT NULL`).all()) {
        // les tableaux d'écarts des races citent la fiche telle quelle : on retire ces colonnes avant de chercher
        const texte = t === 'page' && col.name === 'corps_md' ? v.split('\n').filter((l) => !/^\| .*\| .*\| .*\|$/.test(l) || !/V15\.2\.2|fiche :/.test(l)).join('\n') : v;
        for (const f of fautes) assert.doesNotMatch(texte, f, `${t}.${col.name} : ${f} est revenu`);
      }
    }
  }
});
