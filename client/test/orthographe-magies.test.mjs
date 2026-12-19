// Migration de données 0003-orthographe-magies : corrections de frappe des sorts, des magies et de leurs tables dérivées (décision R10).
// Le registre `data/migrations/0003-orthographe-magies.json` (table, id, colonne, avant, après, nature, raison) est la trace de chaque correction ;
// ces tests vérifient qu'elle n'a rien changé d'autre qu'une graphie : ni chiffre, ni signe, ni dé, ni identifiant, ni mot ajouté ou retiré,
// que chaque correction est bien dans la base, et que les tables dérivées du sort restent d'accord avec son texte. Le site de dev est la source des
// sorts qu'il modifie (décision du propriétaire) : une correction se lit dans la cellule telle que les migrations l'ont laissée (historique_modification,
// lib/historique-site.mjs) ; les invariants (clés, tables dérivées, fautes relevées) portent sur l'état courant.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { texteSansBalises } from '../src/lib/mots-cles-balises.mjs';
import { analyserType } from '../src/lib/sort-analyse.mjs';
import { normalize } from '../src/lib/text.mjs';
import { registreDeMigration } from './aide-registres-sortis.mjs';

const db = ouvrirBase({ sansExemples: false });
const historique = historiqueSite(db);

 // un trait d'union entre deux lettres (« Soi-même ») n'est pas un signe
// les sorts que la 0117 réécrit (colonnes de texte) ou crée : liste figée tirée de son SQL et de son registre (ids seulement), qui reste quand la migration
// mixte sort ; son égalité au SQL est éprouvée tant qu'il est là (test retiré avec les mixtes)
const SORTS_ECRITS_PAR_LA_0117 = JSON.parse(readFileSync(new URL('./fixtures/sorts-ecrits-par-la-0117.json', import.meta.url), 'utf8'));
const sortsDe0117 = () => new Set(SORTS_ECRITS_PAR_LA_0117.sorts);

// « Zone abyssal » devient « Zone abyssale » par le classeur V10 (R237 (1), lot de source du 2026-12-04) : l'identifiant ne change jamais.
const RENOMMES_PAR_LE_CLASSEUR_V10 = new Set(['magies/magie-de-leau#sort:zone-abyssal']);

test('identifiants stables : chaque sort a toujours pour clé normalize(nom), tous les sorts sont là et aucun nom n’a été changé sauf deux corrections déclarées (puis les noms de 0006 et les renommages de 0117, qui gardent leur identifiant)', () => {
  // 0006 (noms à trancher) a renommé des sorts sans changer leur identifiant : l'id garde la clé du nom d'origine
  // (registres de la 0006 et de la 0117, ou ce qu'en garde test/fixtures/registres-sortis.json une fois ces migrations mixtes sorties : ids et clés)
  const clesAvant0006 = new Map(registreDeMigration('0006-orthographe-noms').cles
    .filter((c) => c.table === 'sort' && c.col === 'nom_cle').map((c) => [c.cle.id, c.avant]));
  assert.equal(clesAvant0006.size, 9);
  // aujourd'hui : la clé suit le nom (le site de dev peut renommer un sort), l'identifiant ne change jamais
  for (const s of db.prepare('SELECT id, magie_id, nom, nom_cle FROM sort').all()) {
    assert.equal(normalize(s.nom), s.nom_cle, `${s.id} : le nom « ${s.nom} » ne donne plus la clé « ${s.nom_cle} »`);
  }
  // à l'import : chaque sort est identifié par la clé de son nom d'origine ; la 0117 renomme 24 sorts en gardant leur identifiant (R237 (4) et (11)) et en
  // crée 119 dont l'identifiant est tiré de leur nom (sauf « Torrent colérique » : le classeur écrit « Torrant colérique », l'identifiant est la correction)
  const registre0117 = registreDeMigration('0117-magies-v10-specialisations').sorts;
  const renommes = new Set([...registre0117.renommes_r237_4, ...registre0117.renommes_r237_11].map((r) => r.id));
  const sortsImport = historique.lignesDImport('sort');
  assert.ok(sortsImport.length > 0);
  for (const s of sortsImport) {
    if (renommes.has(s.id) || s.id === registre0117.torrent.id || RENOMMES_PAR_LE_CLASSEUR_V10.has(s.id)) continue;
    assert.equal(s.id, `${s.magie_id}#sort:${clesAvant0006.get(s.id) ?? s.nom_cle}`);
  }
  // un effet de créature qui cite un sort porte son nom
  for (const e of db.prepare('SELECT e.creature_id, e.rang, e.nom, s.nom AS sort FROM creature_effet e JOIN sort s ON s.id = e.sort_id').all()) {
    assert.equal(e.nom, e.sort, `${e.creature_id} #${e.rang} : l’effet ne porte plus le nom du sort`);
  }
});

test('fautes connues disparues des textes des magies et des sorts (rien n’est revenu), hors les sorts que la 0117 écrit depuis le classeur de Décembre', () => {
  const ecritsPar0117 = sortsDe0117();
  const textes = [
    ...db.prepare('SELECT id, effets, remarque, texte_niveau5, portee_brut, dsb_brut, type_brut, zone_brut, cout_brut, cout_secondaire FROM sort').all()
      .filter((r) => !ecritsPar0117.has(r.id)).flatMap(({ id: _id, ...r }) => Object.values(r)),
    ...db.prepare('SELECT description, description_physique, explication, banniere, incompatibilite_note FROM magie').all().flatMap((r) => Object.values(r)),
  ].filter(Boolean);
  const fautes = [/Soi même/, /\bEntave\b(?! de)/, /tout les\b/, /dégats/i, /excepetion/i];
  for (const f of fautes) {
    const trouve = textes.find((t) => f.test(t));
    assert.equal(trouve, undefined, `${f} est revenu : ${trouve?.slice(0, 120)}`);
  }
});

test('tables dérivées du sort : extraits d’état, bonus de maîtrise et types sont toujours des morceaux du texte du sort, hors les deux écarts déjà présents avant la migration', () => {
  const connus = new Set(['etat.extrait|magies/magie-du-vide#sort:bisou-du-vide', 'etat.extrait|magies/magie-de-lombre#sort:rayon-negatif']);
  const col = { type: 'type_brut', cout: 'cout_brut', portee: 'portee_brut', zone: 'zone_brut', dsb: 'dsb_brut', effets: 'effets', remarque: 'remarque' };
  const ecarts = [];
  const sort = 's.type_brut, s.cout_brut, s.portee_brut, s.zone_brut, s.dsb_brut, s.effets, s.remarque';
  // la case telle que les découpages la lisent : sans les balises du glossaire (lib/mots-cles-balises.mjs#texteSansBalises)
  const caseDe = (r) => texteSansBalises(r[col[r.champ]] ?? '');
  for (const r of db.prepare(`SELECT e.sort_id, e.champ, e.extrait, e.forme_trouvee, ${sort} FROM sort_etat e JOIN sort s ON s.id = e.sort_id`).all()) {
    if (!caseDe(r).includes(r.extrait)) ecarts.push(`etat.extrait|${r.sort_id}`);
    else if (!r.extrait.toLowerCase().includes(r.forme_trouvee.toLowerCase())) ecarts.push(`etat.forme|${r.sort_id}`);
  }
  for (const r of db.prepare(`SELECT p.sort_id, p.champ, p.texte_brut, p.contexte, ${sort} FROM sort_bonus_maitrise p JOIN sort s ON s.id = p.sort_id`).all()) {
    if (!caseDe(r).includes(r.texte_brut) || !caseDe(r).includes(r.contexte)) ecarts.push(`bonus.texte|${r.sort_id}`);
  }
  // le type (sort_type.libelle n'existe plus : migration 0178, le libellé est celui du mot-clé du type) est l'un de ceux que la case « Type » écrit
  for (const r of db.prepare('SELECT t.sort_id, t.type, s.type_brut FROM sort_type t JOIN sort s ON s.id = t.sort_id').all()) {
    if (!analyserType(r.type_brut).types.some((x) => x.type === r.type)) ecarts.push(`type.type|${r.sort_id}`);
  }
  assert.deepEqual([...new Set(ecarts)].filter((e) => !connus.has(e)), [], 'nouvel écart entre une table dérivée et le texte du sort');
});

test('notes de cellule : la trace (note_cellule) et la remarque du sort se disent la même chose après correction', () => {
  for (const n of db.prepare("SELECT entite_id, cellule, texte FROM note_cellule WHERE entite_table = 'sort'").all()) {
    // la remarque telle que les migrations l'ont laissée (le site de dev peut la réécrire depuis)
    const remarque = historique.valeurDImport('sort', { id: n.entite_id }, 'remarque');
    assert.ok(remarque?.includes(n.texte.trim()), `${n.entite_id} (${n.cellule}) : la note n'est plus dans la remarque`);
  }
});
